/**
 * 오늘의 이슈 뉴스 (Supabase Edge Function: news)
 *
 * 구글 뉴스 한국판 "주요 뉴스" RSS 를 받아 기사 제목·언론사·링크·시각만 골라 돌려준다.
 * - 키가 필요 없는 공개 RSS 라서 비밀값은 없다.
 * - 웹 브라우저는 다른 사이트(구글 뉴스)를 직접 읽지 못하므로(CORS) 이 함수가 대신 받아 준다.
 * - 받은 결과를 news_cache 표에 저장해서, 사용자가 많아도 구글 뉴스에는 10분에 한 번쯤만 묻는다.
 *   (함수는 잠깐 쓰고 꺼지므로 변수에만 담아 두면 금방 사라진다.)
 * - 구글 뉴스가 요청을 거절하면(503, 429) 저장해 둔 뉴스를 주고, 10분 뒤에 다시 물어본다.
 *
 * 부르는 법: GET 또는 POST (본문 없음) → { items: NewsItem[], fetchedAt: string }
 * 날씨 함수(kma-weather)처럼 로그인 없이 apikey 헤더만으로 부른다(오프라인 모드에서도 쓰도록).
 */

import { createClient } from 'npm:@supabase/supabase-js@2';

const RSS_URL = 'https://news.google.com/rss?hl=ko&gl=KR&ceid=KR:ko';

/** 한 번 물어본 뒤 10분 동안은 저장해 둔 결과를 그대로 준다. */
const CACHE_MS = 10 * 60 * 1000;
/** 구글 뉴스가 10초 안에 답하지 않으면 실패로 본다. */
const TIMEOUT_MS = 10_000;
/** 저장해 둔 뉴스가 있으면 오래 기다리지 않는다. */
const TIMEOUT_WITH_CACHE_MS = 4_000;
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

/** 서버 함수에 자동으로 들어 있는 관리자 키 (앱에는 절대 넣지 않는다) */
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const first = Object.values(keys).find((key) => typeof key === 'string');
    if (typeof first === 'string') return first;
  } catch {
    // 아래에서 빈 값이면 저장해 둔 뉴스 없이 움직인다.
  }
  return '';
}

const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

type NewsBody = { items: NewsItem[]; fetchedAt: string };

/** 저장해 둔 뉴스를 읽는다. 없거나 읽지 못하면 null */
async function readCache(): Promise<{ body: NewsBody; checkedAt: number } | null> {
  const { data, error } = await db
    .from('news_cache')
    .select('body, checked_at')
    .eq('id', 1)
    .maybeSingle();
  if (error) console.error('news cache read failed', error.message);
  return data ? { body: data.body as NewsBody, checkedAt: Date.parse(data.checked_at) } : null;
}

/** 뉴스와 물어본 시각을 저장한다. 저장하지 못해도 뉴스는 그대로 돌려준다. */
async function writeCache(body: NewsBody): Promise<void> {
  const { error } = await db
    .from('news_cache')
    .upsert({ id: 1, body, checked_at: new Date().toISOString() });
  if (error) console.error('news cache write failed', error.message);
}

/** 실패했을 때 물어본 시각만 적는다. 그사이 다른 요청이 저장한 새 뉴스를 덮어쓰지 않는다. */
async function markChecked(): Promise<void> {
  const { error } = await db
    .from('news_cache')
    .update({ checked_at: new Date().toISOString() })
    .eq('id', 1);
  if (error) console.error('news cache mark failed', error.message);
}

function safeFromCodePoint(cp: number, fallback: string): string {
  if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff) return fallback;
  return String.fromCodePoint(cp);
}

/** RSS 안의 &amp; 같은 글자를 원래 글자로 되돌린다. */
function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (raw, code) => safeFromCodePoint(Number(code), raw))
    .replace(/&#x([0-9a-f]+);/gi, (raw, code) => safeFromCodePoint(parseInt(code, 16), raw))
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

/** 우리 앱(공개용 apikey)에서 온 요청인지 확인한다. (fail-closed) */
function isFromOurApp(request: Request): boolean {
  const sent = request.headers.get('apikey');
  const allowed: string[] = [];
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    allowed.push(...Object.values(keys).filter((key): key is string => typeof key === 'string'));
  } catch {
    // 무시
  }
  const legacy = Deno.env.get('SUPABASE_ANON_KEY');
  if (legacy) allowed.push(legacy);
  if (allowed.length === 0) return false;
  return sent !== null && allowed.includes(sent);
}

let inFlightRefresh: Promise<NewsBody> | null = null;

async function refreshNews(hasCache: boolean): Promise<NewsBody> {
  if (inFlightRefresh) return inFlightRefresh;
  const task = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      hasCache ? TIMEOUT_WITH_CACHE_MS : TIMEOUT_MS,
    );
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
    const body: NewsBody = { items, fetchedAt: new Date().toISOString() };
    await writeCache(body);
    return body;
  })();
  inFlightRefresh = task;
  try {
    return await task;
  } finally {
    if (inFlightRefresh === task) inFlightRefresh = null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (req.method !== 'GET' && req.method !== 'POST') {
    return json(JSON.stringify({ error: 'method_not_allowed' }), 405);
  }
  if (!isFromOurApp(req)) {
    return json(JSON.stringify({ error: 'forbidden' }), 403);
  }

  const cache = await readCache();
  if (cache && Date.now() - cache.checkedAt < CACHE_MS) return json(JSON.stringify(cache.body));

  try {
    const body = await refreshNews(Boolean(cache));
    return json(JSON.stringify(body));
  } catch (error) {
    console.error('news fetch failed', error);
    // 새로 못 받았어도 저장해 둔 뉴스가 있으면 그걸 준다. 시각도 적어서 10분 동안은 다시 묻지 않는다.
    if (cache) {
      await markChecked();
      return json(JSON.stringify(cache.body));
    }
    return json(JSON.stringify({ error: 'news_unavailable' }), 502);
  }
});
