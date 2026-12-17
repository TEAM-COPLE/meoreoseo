/**
 * 메모 리치 텍스트 변환 · 정제 · 평문 추출 유틸리티.
 *
 * 기존 평문 메모와 100% 호환되도록, 서식이 들어 있는 메모 본문은
 * 앞에 RICH_MARKER('<!--mr-rich-->') 를 붙여 저장한다.
 * 목록 미리보기, 검색, 글자 수, 위젯 등에서는 notePlainText() 로 태그를 걷어내 보여준다.
 */

const RICH_MARKER = '<!--mr-rich-->';

export const NOTE_FONT_SIZES = [
  { key: 'xs', label: '13', px: 13 },
  { key: 'sm', label: '15', px: 15 },
  { key: 'md', label: '16', px: 16 },
  { key: 'lg', label: '18', px: 18 },
  { key: 'xl', label: '22', px: 22 },
  { key: 'xxl', label: '28', px: 28 },
] as const;

export type NoteFontSizePx = (typeof NOTE_FONT_SIZES)[number]['px'];

export const NOTE_TEXT_COLORS = [
  { key: 'red', label: '빨강', hex: '#EF4444' },
  { key: 'orange', label: '주황', hex: '#F97316' },
  { key: 'amber', label: '노랑', hex: '#EAB308' },
  { key: 'green', label: '초록', hex: '#22C55E' },
  { key: 'blue', label: '파랑', hex: '#3B82F6' },
  { key: 'purple', label: '보라', hex: '#A855F7' },
  { key: 'pink', label: '핑크', hex: '#EC4899' },
  { key: 'gray', label: '회색', hex: '#94A3B8' },
] as const;

export const NOTE_HIGHLIGHT_COLORS = [
  { key: 'yellow', label: '노랑', bg: 'rgba(250, 204, 21, 0.34)', swatch: '#FACC15' },
  { key: 'green', label: '초록', bg: 'rgba(74, 222, 128, 0.28)', swatch: '#4ADE80' },
  { key: 'blue', label: '하늘', bg: 'rgba(96, 165, 250, 0.28)', swatch: '#60A5FA' },
  { key: 'pink', label: '핑크', bg: 'rgba(244, 114, 182, 0.28)', swatch: '#F472B6' },
  { key: 'purple', label: '보라', bg: 'rgba(192, 132, 252, 0.28)', swatch: '#C084FC' },
  { key: 'orange', label: '주황', bg: 'rgba(251, 146, 60, 0.30)', swatch: '#FB923C' },
] as const;

export type NoteBlockStyle = 'p' | 'h1' | 'h2' | 'blockquote';
export type NoteTextAlign = 'left' | 'center' | 'right';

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
  'h1',
  'h2',
  'h3',
  'blockquote',
]);

const URL_IN_TEXT_RE = /((?:https?:\/\/|www\.)[^\s<>"'`]+[^\s<>"'`.,!?;:)\]}])/gi;
const SAFE_COLOR_RE =
  /^(?:#[0-9a-f]{3}|#[0-9a-f]{6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\)|transparent)$/i;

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

/** 허용된 안전한 style 속성만 남긴다. */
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
    } else if (prop === 'text-decoration' || prop === 'text-decoration-line') {
      if (/^(none|underline|line-through)(\s+(underline|line-through))*$/i.test(val)) {
        safeParts.push(`text-decoration:${val}`);
      }
    } else if (prop === 'color' && SAFE_COLOR_RE.test(val)) {
      safeParts.push(`color:${val}`);
    } else if (prop === 'background-color' && SAFE_COLOR_RE.test(val)) {
      safeParts.push(`background-color:${val}`);
    } else if (prop === 'text-align' && /^(left|center|right|justify)$/i.test(val)) {
      safeParts.push(`text-align:${val.toLowerCase()}`);
    } else if (
      (prop === 'margin-left' || prop === 'padding-left') &&
      /^\d{1,3}(\.\d+)?px$/i.test(val)
    ) {
      const num = parseFloat(val);
      if (num >= 0 && num <= 200) safeParts.push(`${prop}:${Math.round(num)}px`);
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
      if (tag === 'ul' && /\bdata-checklist\s*=\s*(?:"true"|'true')/i.test(attrs)) {
        safeAttr += ' data-checklist="true"';
      }
      if (tag === 'li') {
        const checkedMatch = /\bdata-checked\s*=\s*(?:"(true|false)"|'(true|false)')/i.exec(attrs);
        const checkedVal = (checkedMatch?.[1] ?? checkedMatch?.[2] ?? '').toLowerCase();
        if (checkedVal === 'true' || checkedVal === 'false') {
          safeAttr += ` data-checked="${checkedVal}"`;
        }
      }
      if (tag === 'div' && /\bdata-textbox\s*=\s*(?:"true"|'true')/i.test(attrs)) {
        safeAttr += ' data-textbox="true"';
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
    .replace(/<\/(div|p|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<li[^>]*data-checked="true"[^>]*>/gi, '☑ ')
    .replace(/<li[^>]*data-checked="false"[^>]*>/gi, '☐ ')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntities(withNewlines)
    .replace(/\u200B/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n$/, '');
}
