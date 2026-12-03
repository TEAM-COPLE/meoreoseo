/**
 * 메모 리치 텍스트 변환 · 정제 · 평문 추출 유틸리티.
 *
 * 기존 평문 메모와 100% 호환되도록, 서식이 들어 있는 메모 본문은
 * 앞에 RICH_MARKER('<!--mr-rich-->') 를 붙여 저장한다.
 * 목록 미리보기, 검색, 글자 수, 위젯 등에서는 notePlainText() 로 태그를 걷어내 보여준다.
 */

const RICH_MARKER = '<!--mr-rich-->';

export const NOTE_FONT_SIZES = [
  { key: 'sm', label: '작게', px: 13 },
  { key: 'md', label: '보통', px: 16 },
  { key: 'lg', label: '크게', px: 20 },
  { key: 'xl', label: '제목', px: 26 },
] as const;

export type NoteFontSizePx = (typeof NOTE_FONT_SIZES)[number]['px'];

export function isRichNoteBody(body: string): boolean {
  return body.startsWith(RICH_MARKER);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'");
}

const ALLOWED_TAGS = new Set([
  'a',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'strike',
  'del',
  'br',
  'div',
  'p',
  'span',
  'ul',
  'ol',
  'li',
  'font',
]);

const URL_IN_TEXT_RE = /((?:https?:\/\/|www\.)[^\s<>"'`]+[^\s<>"'`.,!?;:)\]}])/gi;

/** http(s) 링크만 허용하고 정규화한다. 안전하지 않거나 잘못된 주소면 null. */
export function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  if (!/^https?:\/\/[^\s<>"'`]+$/i.test(candidate)) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

function linkifyEscapedText(escaped: string): string {
  return escaped.replace(URL_IN_TEXT_RE, (raw) => {
    const decoded = decodeHtmlEntities(raw);
    const safe = normalizeSafeUrl(decoded);
    if (!safe) return raw;
    return `<a href="${escapeHtml(safe)}">${raw}</a>`;
  });
}

/** 허용된 안전한 style 속성(font-size, font-weight, font-style, text-decoration)만 남긴다. */
function sanitizeStyle(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!val || /url\s*\(|expression\s*\(|javascript:/i.test(val)) continue;

    if (prop === 'font-size' && /^\d{1,2}(\.\d+)?px$/i.test(val)) {
      const num = parseFloat(val);
      if (num >= 10 && num <= 40) safeParts.push(`font-size:${Math.round(num)}px`);
    } else if (prop === 'font-weight' && /^(bold|normal|[1-9]00)$/i.test(val)) {
      safeParts.push(`font-weight:${val}`);
    } else if (prop === 'font-style' && /^(italic|normal)$/i.test(val)) {
      safeParts.push(`font-style:${val}`);
    } else if (
      prop === 'text-decoration' ||
      prop === 'text-decoration-line'
    ) {
      if (/^(none|underline|line-through)(\s+(underline|line-through))*$/i.test(val)) {
        safeParts.push(`text-decoration:${val}`);
      }
    }
  }
  return safeParts.join(';');
}

/** 위험한 태그·이벤트 핸들러를 제거하고 허용된 서식 태그만 남긴다. */
export function sanitizeNoteHtml(html: string): string {
  // script / style / iframe 등 위험한 블록 통째로 제거
  const withoutDangerous = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, '');

  return withoutDangerous.replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g, (_match, slash, rawTag, attrs) => {
    const tag = String(rawTag).toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (slash === '/') {
      return tag === 'br' ? '' : `</${tag}>`;
    }
    if (tag === 'br') return '<br>';

    let safeAttr = '';
    if (attrs) {
      if (tag === 'a') {
        const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
        const rawHref = hrefMatch?.[1] ?? hrefMatch?.[2] ?? '';
        const safeHref = normalizeSafeUrl(decodeHtmlEntities(rawHref));
        if (!safeHref) return '';
        safeAttr += ` href="${escapeHtml(safeHref)}"`;
      }
      const styleMatch = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
      const rawStyle = styleMatch?.[1] ?? styleMatch?.[2] ?? '';
      const cleanedStyle = rawStyle ? sanitizeStyle(rawStyle) : '';
      if (cleanedStyle) {
        safeAttr += ` style="${cleanedStyle}"`;
      }
    }
    return `<${tag}${safeAttr}>`;
  });
}

/** 저장된 메모 본문(평문 또는 리치 HTML)을 에디터 초기 HTML 로 바꾼다. */
export function toEditorHtml(body: string): string {
  if (!body) return '';
  if (isRichNoteBody(body)) {
    return sanitizeNoteHtml(body.slice(RICH_MARKER.length));
  }
  return linkifyEscapedText(escapeHtml(body)).replace(/\r\n|\r|\n/g, '<br>');
}

/** 에디터 HTML 을 DB 저장용 문자열로 정규화한다. 내용이 비어 있으면 '' 를 돌려준다. */
export function fromEditorHtml(html: string): string {
  const cleaned = sanitizeNoteHtml(html).trim();
  const plain = notePlainText(`${RICH_MARKER}${cleaned}`).trim();
  if (!plain) return '';
  return `${RICH_MARKER}${cleaned}`;
}

/**
 * 메모 본문에서 서식 태그를 제거한 순수 텍스트를 뽑는다.
 * 검색, 목록 미리보기, 글자 수 계산, 위젯 미리보기에 사용한다.
 */
export function notePlainText(body: string): string {
  if (!body) return '';
  if (!isRichNoteBody(body)) return body;

  const raw = body.slice(RICH_MARKER.length);
  const withNewlines = raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(withNewlines)
    .replace(/\u200B/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n$/, '');
}
