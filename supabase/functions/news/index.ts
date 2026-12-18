/**
 * 오늘의 이슈 뉴스 (Supabase Edge Function: news)
 *
 * 구글 뉴스 한국판 "주요 뉴스" RSS 를 받아 기사 제목·언론사·링크·시각만 골라 돌려준다.
 * - 키가 필요 없는 공개 RSS 라서 비밀값은 없다.
 * - 웹 브라우저는 다른 사이트(구글 뉴스)를 직접 읽지 못하므로(CORS) 이 함수가 대신 받아 준다.
 * - 같은 결과를 10분 동안 기억해서, 사용자가 많아도 구글 뉴스에 자주 묻지 않는다.
 *
 * 부르는 법: GET 또는 POST (본문 없음) → { items: NewsItem[], fetchedAt: string }
 * 날씨 함수(kma-weather)처럼 로그인 없이 apikey 헤더만으로 부른다(오프라인 모드에서도 쓰도록).
 */

const RSS_URL = 'https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko';

/** 10분 동안은 저장해 둔 결과를 그대로 준다. */
const CACHE_MS = 10 * 60 * 1000;
/** 구글 뉴스가 10초 안에 답하지 않으면 실패로 본다. */
const TIMEOUT_MS = 10_000;
/** 돌려줄 기사 수 */
const MAX_ITEMS = 15;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

type NewsItem = {
  /** 기사 제목 (끝의 " - 언론사" 는 뺀 것) */
  title: string;
  /** 언론사 이름. 예: "한겨레" */
  source: string;
  /** 기사 링크 (구글 뉴스를 거쳐 원래 기사로 이동) */
  link: string;
  /** 기사 시각 (ISO 문자열). 모르면 null */
  publishedAt: string | null;
};

let cache: { at: number; body: string } | null = null;

/** RSS 안의 &amp; 같은 글자를 원래 글자로 되돌린다. */
function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

/** <item> 하나에서 태그 하나의 글자를 꺼낸다. */
function tag(item: string, name: string): string | null {
  const match = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return match ? decodeEntities(match[1]) : null;
}

/** RSS 글을 기사 목록으로 바꾼다. */
function parseRss(xml: string): NewsItem[] {
  const items: NewsItem[] = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const raw = match[1];
    const fullTitle = tag(raw, 'title');
    const link = tag(raw, 'link');
    // 구글 뉴스 링크만 받는다(이상한 주소가 앱에 열리지 않게).
    if (!fullTitle || !link || !link.startsWith('https://news.google.com/')) continue;

    const source = tag(raw, 'source') ?? '';
    // 제목 끝의 " - 언론사" 를 뗀다.
    const suffix = source ? ` - ${source}` : '';
    const title = suffix && fullTitle.endsWith(suffix) ? fullTitle.slice(0, -suffix.length) : fullTitle;

    const pub = tag(raw, 'pubDate');
    const time = pub ? new Date(pub) : null;
    items.push({
      title,
      source,
      link,
      publishedAt: time && !Number.isNaN(time.getTime()) ? time.toISOString() : null,
    });
    if (items.length >= MAX_ITEMS) break;
  }
  return items;
}

function json(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return json(JSON.stringify({ error: 'method_not_allowed' }), 405);
  }

  if (cache && Date.now() - cache.at < CACHE_MS) return json(cache.body);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let xml: string;
    try {
      const res = await fetch(RSS_URL, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      xml = await res.text();
    } finally {
      clearTimeout(timer);
    }

    const items = parseRss(xml);
    if (items.length === 0) throw new Error('empty');

    const body = JSON.stringify({ items, fetchedAt: new Date().toISOString() });
    cache = { at: Date.now(), body };
    return json(body);
  } catch (error) {
    console.error('news fetch failed', error);
    // 새로 못 받았어도 예전에 받아 둔 게 있으면 그걸 준다.
    if (cache) return json(cache.body);
    return json(JSON.stringify({ error: 'news_unavailable' }), 502);
  }
});
