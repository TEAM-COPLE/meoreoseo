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

const HTML_ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
};

function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:nbsp|amp|lt|gt|quot|#39|#x27);/gi,
    (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity,
  );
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

const DANGEROUS_BLOCK_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
]);

const NESTABLE_DANGEROUS_TAGS = new Set(['svg', 'math', 'template']);
const BLOCK_NEWLINE_TAGS = new Set(['div', 'p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote']);

type HtmlToken =
  | { type: 'text'; value: string }
  | { type: 'tag'; name: string; closing: boolean; attrs: Map<string, string> };

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isTagNameChar(code: number): boolean {
  return isAsciiLetter(code) || (code >= 48 && code <= 57) || code === 45 || code === 58;
}

function isHtmlSpace(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
}

/** 위험한 블록 태그(script/style/iframe 등)의 닫는 태그 끝 인덱스를 찾는다. 못 찾으면 끝까지 건너뛴다. */
function skipDangerousBlock(input: string, start: number, tagName: string): number {
  const len = input.length;
  const trackNesting = NESTABLE_DANGEROUS_TAGS.has(tagName);
  let depth = 1;
  let pos = start;

  while (pos < len) {
    const lt = input.indexOf('<', pos);
    if (lt === -1) return len;

    let cur = lt + 1;
    let isClose = false;
    if (cur < len && input[cur] === '/') {
      isClose = true;
      cur++;
    }

    const nameStart = cur;
    while (cur < len && isTagNameChar(input.charCodeAt(cur))) cur++;
    const foundName = input.slice(nameStart, cur).toLowerCase();

    if (foundName !== tagName) {
      pos = lt + 1;
      continue;
    }

    if (isClose) {
      while (cur < len && isHtmlSpace(input.charCodeAt(cur))) cur++;
      if (cur < len && input[cur] === '>') {
        depth--;
        if (depth <= 0) return cur + 1;
        pos = cur + 1;
        continue;
      }
    } else if (trackNesting && cur < len && (isHtmlSpace(input.charCodeAt(cur)) || input[cur] === '>' || input[cur] === '/')) {
      const gt = input.indexOf('>', cur);
      if (gt === -1) return len;
      if (input[gt - 1] !== '/') depth++;
      pos = gt + 1;
      continue;
    }

    pos = lt + 1;
  }

  return len;
}

/** 정규식 치환 대신 문자 단위 상태 머신으로 HTML 을 안전하게 토큰화한다. */
function tokenizeHtml(input: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  const len = input.length;
  let i = 0;

  const pushText = (chunk: string) => {
    if (chunk) tokens.push({ type: 'text', value: chunk });
  };

  while (i < len) {
    const lt = input.indexOf('<', i);
    if (lt === -1) {
      pushText(input.slice(i));
      break;
    }
    if (lt > i) {
      pushText(input.slice(i, lt));
      i = lt;
    }

    // HTML 주석 제거 (닫히지 않은 주석은 끝까지 버린다)
    if (input.startsWith('<!--', i)) {
      const end = input.indexOf('-->', i + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }

    // DOCTYPE / 처리 명령 등 제거
    if (i + 1 < len && (input[i + 1] === '!' || input[i + 1] === '?')) {
      const gt = input.indexOf('>', i + 2);
      if (gt === -1) break;
      i = gt + 1;
      continue;
    }

    let pos = i + 1;
    let closing = false;
    if (pos < len && input[pos] === '/') {
      closing = true;
      pos++;
    }

    if (pos >= len || !isAsciiLetter(input.charCodeAt(pos))) {
      pushText('<');
      i++;
      continue;
    }

    const nameStart = pos;
    while (pos < len && isTagNameChar(input.charCodeAt(pos))) pos++;
    const name = input.slice(nameStart, pos).toLowerCase();

    if (pos < len && !isHtmlSpace(input.charCodeAt(pos)) && input[pos] !== '>' && input[pos] !== '/') {
      pushText('<');
      i++;
      continue;
    }

    const attrs = new Map<string, string>();
    let selfClosing = false;
    let closed = false;

    while (pos < len) {
      while (pos < len && isHtmlSpace(input.charCodeAt(pos))) pos++;
      if (pos >= len) break;

      const ch = input[pos];
      if (ch === '>') {
        pos++;
        closed = true;
        break;
      }
      if (ch === '/') {
        if (pos + 1 < len && input[pos + 1] === '>') {
          selfClosing = true;
          pos += 2;
          closed = true;
          break;
        }
        pos++;
        continue;
      }
      if (ch === '<') {
        break;
      }

      const attrStart = pos;
      while (
        pos < len &&
        !isHtmlSpace(input.charCodeAt(pos)) &&
        input[pos] !== '=' &&
        input[pos] !== '>' &&
        input[pos] !== '/' &&
        input[pos] !== '<'
      ) {
        pos++;
      }

      if (pos === attrStart) {
        pos++;
        continue;
      }

      const attrName = input.slice(attrStart, pos).toLowerCase();
      while (pos < len && isHtmlSpace(input.charCodeAt(pos))) pos++;

      let attrVal = '';
      if (pos < len && input[pos] === '=') {
        pos++;
        while (pos < len && isHtmlSpace(input.charCodeAt(pos))) pos++;
        if (pos < len && (input[pos] === '"' || input[pos] === "'")) {
          const quote = input[pos++];
          const quoteEnd = input.indexOf(quote, pos);
          if (quoteEnd === -1) break;
          attrVal = input.slice(pos, quoteEnd);
          pos = quoteEnd + 1;
        } else {
          const valStart = pos;
          while (pos < len && !isHtmlSpace(input.charCodeAt(pos)) && input[pos] !== '>' && input[pos] !== '<') {
            pos++;
          }
          attrVal = input.slice(valStart, pos);
        }
      }

      if (!attrs.has(attrName)) {
        attrs.set(attrName, attrVal);
      }
    }

    if (!closed) {
      pushText('<');
      i++;
      continue;
    }

    i = pos;
    if (!closing && !selfClosing && DANGEROUS_BLOCK_TAGS.has(name)) {
      i = skipDangerousBlock(input, i, name);
      continue;
    }
    if (DANGEROUS_BLOCK_TAGS.has(name)) {
      continue;
    }

    tokens.push({ type: 'tag', name, closing, attrs });
  }

  return tokens;
}

/** 위험한 태그·이벤트 핸들러를 제거하고 허용된 서식 태그만 남긴다. */
export function sanitizeNoteHtml(html: string): string {
  const out: string[] = [];

  for (const token of tokenizeHtml(html)) {
    if (token.type === 'text') {
      out.push(token.value.replace(/</g, '&lt;').replace(/>/g, '&gt;'));
      continue;
    }

    const { name: tag, closing, attrs } = token;
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (closing) {
      if (tag !== 'br') out.push(`</${tag}>`);
      continue;
    }
    if (tag === 'br') {
      out.push('<br>');
      continue;
    }

    let safeAttr = '';
    if (tag === 'a') {
      const rawHref = attrs.get('href') ?? '';
      const safeHref = normalizeSafeUrl(decodeHtmlEntities(rawHref));
      if (!safeHref) continue;
      safeAttr += ` href="${escapeHtml(safeHref)}"`;
    }
    if (tag === 'ul' && attrs.get('data-checklist')?.toLowerCase() === 'true') {
      safeAttr += ' data-checklist="true"';
    }
    if (tag === 'li') {
      const checkedVal = attrs.get('data-checked')?.toLowerCase();
      if (checkedVal === 'true' || checkedVal === 'false') {
        safeAttr += ` data-checked="${checkedVal}"`;
      }
    }
    if (tag === 'div' && attrs.get('data-textbox')?.toLowerCase() === 'true') {
      safeAttr += ' data-textbox="true"';
    }
    const rawStyle = attrs.get('style');
    if (rawStyle) {
      const cleanedStyle = sanitizeStyle(rawStyle);
      if (cleanedStyle) {
        safeAttr += ` style="${cleanedStyle}"`;
      }
    }

    out.push(`<${tag}${safeAttr}>`);
  }

  return out.join('');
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
  const parts: string[] = [];

  for (const token of tokenizeHtml(raw)) {
    if (token.type === 'text') {
      parts.push(token.value);
      continue;
    }

    const { name, closing, attrs } = token;
    if (!closing && name === 'br') {
      parts.push('\n');
    } else if (closing && BLOCK_NEWLINE_TAGS.has(name)) {
      parts.push('\n');
    } else if (!closing && name === 'li') {
      const checked = attrs.get('data-checked')?.toLowerCase();
      if (checked === 'true') parts.push('☑ ');
      else if (checked === 'false') parts.push('☐ ');
      else parts.push('• ');
    }
  }

  return decodeHtmlEntities(parts.join(''))
    .replace(/\u200B/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/\n$/, '');
}
