import DOMPurify from 'dompurify';
import {
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  RemoveFormatting,
  Strikethrough,
  Underline,
} from 'lucide-react-native';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type Ref,
} from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type PressableProps,
} from 'react-native';
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from '@/components/ui/glass-surface';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import {
  fromEditorHtml,
  normalizeSafeUrl,
  NOTE_FONT_SIZES,
  sanitizeNoteHtml,
  toEditorHtml,
  type NoteFontSizePx,
} from '@/lib/note-rich-text';

type WebViewRef = {
  injectJavaScript: (script: string) => void;
};

const NativeWebView = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewRef> }>;
const WebDiv = 'div' as unknown as ComponentType<Record<string, unknown>>;

const WEB_STYLE_ID = 'meoreoseo-note-editor-styles';
const URL_IN_TEXT_RE = /((?:https?:\/\/|www\.)[^\s<>"'`]+[^\s<>"'`.,!?;:)\]}])/gi;
const WEB_DOMPURIFY_CONFIG = {
  ALLOWED_TAGS: [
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
  ],
  ALLOWED_ATTR: ['href', 'style'],
  ALLOWED_URI_REGEXP: /^https?:\/\//i,
};

function sanitizeWebEditorHtml(html: string): string {
  const preCleaned = sanitizeNoteHtml(html);
  if (typeof window === 'undefined') return preCleaned;
  return DOMPurify.sanitize(preCleaned, WEB_DOMPURIFY_CONFIG);
}

/** 인라인 <script> 안 문자열 리터럴에서 </script> 탈출을 막도록 안전하게 직렬화한다. */
function serializeForInlineScript(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

type FormatState = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  unorderedList: boolean;
  orderedList: boolean;
  fontSize: NoteFontSizePx;
};

const DEFAULT_FORMAT_STATE: FormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  unorderedList: false,
  orderedList: false,
  fontSize: 16,
};

type EditorCommand =
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'underline' }
  | { type: 'strike' }
  | { type: 'unorderedList' }
  | { type: 'orderedList' }
  | { type: 'fontSize'; px: NoteFontSizePx }
  | { type: 'insertLink'; url: string; label: string }
  | { type: 'clear' };

function nearestFontSize(px: number): NoteFontSizePx {
  let best: NoteFontSizePx = 16;
  let bestDiff = Infinity;
  for (const item of NOTE_FONT_SIZES) {
    const diff = Math.abs(item.px - px);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = item.px;
    }
  }
  return best;
}

function linkPalette(scheme: 'light' | 'dark') {
  return scheme === 'dark'
    ? {
        color: '#60A5FA',
        bg: 'rgba(96, 165, 250, 0.16)',
        border: 'rgba(96, 165, 250, 0.32)',
      }
    : {
        color: '#2563EB',
        bg: 'rgba(37, 99, 235, 0.10)',
        border: 'rgba(37, 99, 235, 0.24)',
      };
}

function openExternalLink(rawUrl: string) {
  const safe = normalizeSafeUrl(rawUrl);
  if (!safe) return;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(safe, '_blank', 'noopener,noreferrer');
    return;
  }
  Linking.openURL(safe).catch(() => {});
}

/** WebView 안에서 돌아갈 HTML + JS 문서를 만든다 (초기 마운트 시 1회 생성). */
function buildWebViewHtml({
  initialHtml,
  placeholder,
  bg,
  fg,
  muted,
  tint,
  linkColor,
  linkBg,
  linkBorder,
  autoFocus,
}: {
  initialHtml: string;
  placeholder: string;
  bg: string;
  fg: string;
  muted: string;
  tint: string;
  linkColor: string;
  linkBg: string;
  linkBorder: string;
  autoFocus: boolean;
}): string {
  const safePlaceholder = serializeForInlineScript(placeholder);
  const safeInitial = serializeForInlineScript(sanitizeNoteHtml(initialHtml));
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  :root {
    --bg: ${bg};
    --fg: ${fg};
    --muted: ${muted};
    --tint: ${tint};
    --link: ${linkColor};
    --link-bg: ${linkBg};
    --link-border: ${linkBorder};
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; scrollbar-width: none; }
  *::-webkit-scrollbar { display: none; width: 0; height: 0; }
  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    background: var(--bg);
    color: var(--fg);
    font-family: -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif;
    font-size: 16px;
    line-height: 1.55;
    -webkit-text-size-adjust: 100%;
  }
  #editor {
    min-height: 100%;
    padding: 4px 0 64px 0;
    outline: none;
    word-break: break-word;
    overflow-wrap: anywhere;
    caret-color: var(--tint);
  }
  #editor:empty::before,
  #editor.is-empty::before {
    content: attr(data-placeholder);
    color: var(--muted);
    pointer-events: none;
    display: block;
  }
  #editor ul, #editor ol {
    margin: 4px 0;
    padding-left: 22px;
  }
  #editor li {
    margin: 2px 0;
  }
  #editor a {
    color: var(--link);
    background: var(--link-bg);
    border: 1px solid var(--link-border);
    border-radius: 6px;
    padding: 1px 6px;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-thickness: 1.5px;
    font-weight: 500;
    cursor: pointer;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  #editor a::after {
    content: " \\2197";
    font-size: 0.78em;
    opacity: 0.85;
    display: inline-block;
    text-decoration: none;
  }
</style>
</head>
<body>
<div id="editor" contenteditable="true" spellcheck="false"></div>
<script>
(function() {
  var editor = document.getElementById('editor');
  editor.setAttribute('data-placeholder', ${safePlaceholder});

  var URL_RE = /((?:https?:\\/\\/|www\\.)[^\\s<>"'\`]+[^\\s<>"'\`.,!?;:)\\]}])/gi;
  var ALLOWED_TAGS = {
    A: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, DEL: 1,
    BR: 1, DIV: 1, P: 1, SPAN: 1, UL: 1, OL: 1, LI: 1, FONT: 1
  };

  function post(payload) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(payload));
    }
  }

  function toSafeUrl(raw) {
    var trimmed = (raw || '').trim();
    if (!trimmed) return null;
    var candidate = /^www\\./i.test(trimmed) ? 'https://' + trimmed : trimmed;
    if (!/^https?:\\/\\//i.test(candidate)) return null;
    return candidate;
  }

  function applySafeStyles(srcEl, dstEl) {
    var raw = srcEl.getAttribute('style');
    if (!raw) return;
    var parts = raw.split(';');
    for (var i = 0; i < parts.length; i++) {
      var idx = parts[i].indexOf(':');
      if (idx === -1) continue;
      var prop = parts[i].slice(0, idx).trim().toLowerCase();
      var val = parts[i].slice(idx + 1).trim();
      if (!val || /url\\s*\\(|expression\\s*\\(|javascript:/i.test(val)) continue;
      if (prop === 'font-size' && /^\\d{1,2}(\\.\\d+)?px$/i.test(val)) {
        var n = parseFloat(val);
        if (n >= 10 && n <= 40) dstEl.style.fontSize = Math.round(n) + 'px';
      } else if (prop === 'font-weight' && /^(bold|normal|[1-9]00)$/i.test(val)) {
        dstEl.style.fontWeight = val;
      } else if (prop === 'font-style' && /^(italic|normal)$/i.test(val)) {
        dstEl.style.fontStyle = val;
      } else if ((prop === 'text-decoration' || prop === 'text-decoration-line') && /^(none|underline|line-through)(\\s+(underline|line-through))*$/i.test(val)) {
        dstEl.style.textDecoration = val;
      }
    }
  }

  function cloneSafeNode(node) {
    if (node.nodeType === 3) {
      return document.createTextNode(node.nodeValue || '');
    }
    if (node.nodeType !== 1) return null;
    var tag = node.tagName.toUpperCase();
    if (!ALLOWED_TAGS[tag]) {
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED' || tag === 'SVG' || tag === 'MATH') {
        return null;
      }
      var unwrapFrag = document.createDocumentFragment();
      for (var j = 0; j < node.childNodes.length; j++) {
        var childCopy = cloneSafeNode(node.childNodes[j]);
        if (childCopy) unwrapFrag.appendChild(childCopy);
      }
      return unwrapFrag;
    }
    var el = document.createElement(tag.toLowerCase());
    if (tag === 'A') {
      var safeHref = toSafeUrl(node.getAttribute('href'));
      if (!safeHref) {
        var txt = document.createTextNode(node.textContent || '');
        return txt;
      }
      el.setAttribute('href', safeHref);
    }
    applySafeStyles(node, el);
    for (var k = 0; k < node.childNodes.length; k++) {
      var copied = cloneSafeNode(node.childNodes[k]);
      if (copied) el.appendChild(copied);
    }
    return el;
  }

  function renderSanitizedHtml(target, rawHtml) {
    target.replaceChildren();
    if (!rawHtml) return;
    var doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    var frag = document.createDocumentFragment();
    for (var i = 0; i < doc.body.childNodes.length; i++) {
      var safeNode = cloneSafeNode(doc.body.childNodes[i]);
      if (safeNode) frag.appendChild(safeNode);
    }
    target.appendChild(frag);
  }

  renderSanitizedHtml(editor, ${safeInitial});

  function updateEmptyClass() {
    var text = (editor.innerText || '').replace(/\\u200B/g, '').trim();
    if (!text) editor.classList.add('is-empty');
    else editor.classList.remove('is-empty');
  }

  function currentFontSizePx() {
    var sel = window.getSelection();
    var node = sel && sel.anchorNode ? sel.anchorNode : null;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (!node || !editor.contains(node)) return 16;
    var computed = window.getComputedStyle(node).fontSize;
    var parsed = parseFloat(computed);
    return Number.isFinite(parsed) ? Math.round(parsed) : 16;
  }

  function emitState() {
    var bold = false, italic = false, underline = false, strike = false, ul = false, ol = false;
    try {
      bold = document.queryCommandState('bold');
      italic = document.queryCommandState('italic');
      underline = document.queryCommandState('underline');
      strike = document.queryCommandState('strikeThrough');
      ul = document.queryCommandState('insertUnorderedList');
      ol = document.queryCommandState('insertOrderedList');
    } catch (e) {}
    post({
      type: 'state',
      bold: bold,
      italic: italic,
      underline: underline,
      strike: strike,
      unorderedList: ul,
      orderedList: ol,
      fontSize: currentFontSizePx()
    });
  }

  var changeTimer = null;
  function emitChange(immediate) {
    updateEmptyClass();
    if (changeTimer) clearTimeout(changeTimer);
    if (immediate) {
      post({ type: 'change', html: editor.innerHTML });
      return;
    }
    changeTimer = setTimeout(function() {
      post({ type: 'change', html: editor.innerHTML });
    }, 80);
  }

  function linkifyCurrentTextNode() {
    var sel = window.getSelection();
    if (!sel || !sel.isCollapsed || !sel.anchorNode) return;
    var node = sel.anchorNode;
    if (node.nodeType !== 3) return;
    if (node.parentElement && node.parentElement.closest('a')) return;
    var offset = sel.anchorOffset;
    var text = node.nodeValue || '';
    if (offset < 2) return;
    var ch = text.charAt(offset - 1);
    if (ch !== ' ' && ch !== '\\u00A0') return;
    var before = text.slice(0, offset - 1);
    var m = before.match(/(?:^|\\s)((?:https?:\\/\\/|www\\.)[^\\s<>"'\`]+[^\\s<>"'\`.,!?;:)\\]}])$/i);
    if (!m) return;
    var rawUrl = m[1];
    var safeUrl = toSafeUrl(rawUrl);
    if (!safeUrl) return;
    var urlStart = before.length - rawUrl.length;
    var prefix = text.slice(0, urlStart);
    var suffix = text.slice(offset - 1);
    var parent = node.parentNode;
    if (!parent) return;
    if (prefix) parent.insertBefore(document.createTextNode(prefix), node);
    var a = document.createElement('a');
    a.href = safeUrl;
    a.textContent = rawUrl;
    parent.insertBefore(a, node);
    var afterNode = document.createTextNode(suffix);
    parent.insertBefore(afterNode, node);
    parent.removeChild(node);
    var nextRange = document.createRange();
    nextRange.setStart(afterNode, 1);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }

  function insertLink(url, label) {
    var safeUrl = toSafeUrl(url);
    if (!safeUrl) return;
    editor.focus();
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editor.contains(sel.anchorNode)) {
      var r = document.createRange();
      r.selectNodeContents(editor);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    var range = sel.getRangeAt(0);
    var selectedText = range.toString().trim();
    var display = (label && label.trim()) || selectedText || safeUrl;
    range.deleteContents();
    var a = document.createElement('a');
    a.href = safeUrl;
    a.textContent = display;
    var space = document.createTextNode('\\u00A0');
    range.insertNode(space);
    range.insertNode(a);
    var nextRange = document.createRange();
    nextRange.setStartAfter(space);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }

  function applyFontSize(px) {
    editor.focus();
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      var r = document.createRange();
      r.selectNodeContents(editor);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    var range = sel.getRangeAt(0);
    if (range.collapsed) {
      var span = document.createElement('span');
      span.style.fontSize = px + 'px';
      var zwsp = document.createTextNode('\\u200B');
      span.appendChild(zwsp);
      range.insertNode(span);
      var nextRange = document.createRange();
      nextRange.setStart(zwsp, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    } else {
      document.execCommand('fontSize', false, '7');
      var fonts = editor.querySelectorAll('font[size="7"]');
      for (var i = 0; i < fonts.length; i++) {
        var fontEl = fonts[i];
        var s = document.createElement('span');
        s.style.fontSize = px + 'px';
        while (fontEl.firstChild) s.appendChild(fontEl.firstChild);
        fontEl.parentNode.replaceChild(s, fontEl);
      }
    }
  }

  window.__mrExec = function(cmd) {
    editor.focus();
    if (cmd.type === 'bold') document.execCommand('bold', false);
    else if (cmd.type === 'italic') document.execCommand('italic', false);
    else if (cmd.type === 'underline') document.execCommand('underline', false);
    else if (cmd.type === 'strike') document.execCommand('strikeThrough', false);
    else if (cmd.type === 'unorderedList') document.execCommand('insertUnorderedList', false);
    else if (cmd.type === 'orderedList') document.execCommand('insertOrderedList', false);
    else if (cmd.type === 'fontSize') applyFontSize(cmd.px);
    else if (cmd.type === 'insertLink') insertLink(cmd.url, cmd.label);
    else if (cmd.type === 'clear') {
      document.execCommand('removeFormat', false);
      applyFontSize(16);
    }
    emitChange(true);
    emitState();
  };

  window.__mrSetTheme = function(t) {
    var root = document.documentElement.style;
    root.setProperty('--bg', t.bg);
    root.setProperty('--fg', t.fg);
    root.setProperty('--muted', t.muted);
    root.setProperty('--tint', t.tint);
    root.setProperty('--link', t.linkColor);
    root.setProperty('--link-bg', t.linkBg);
    root.setProperty('--link-border', t.linkBorder);
  };

  editor.addEventListener('click', function(e) {
    var anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (anchor) {
      e.preventDefault();
      e.stopPropagation();
      var href = anchor.getAttribute('href');
      if (href) post({ type: 'openLink', url: href });
    }
  });

  editor.addEventListener('paste', function(e) {
    var text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    e.preventDefault();
    if (!text) return;
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editor.contains(sel.anchorNode)) {
      var r = document.createRange();
      r.selectNodeContents(editor);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    var range = sel.getRangeAt(0);
    range.deleteContents();
    var frag = document.createDocumentFragment();
    var lines = text.split(/\\r\\n|\\r|\\n/);
    var lastNode = null;
    for (var i = 0; i < lines.length; i++) {
      if (i > 0) {
        lastNode = document.createElement('br');
        frag.appendChild(lastNode);
      }
      var line = lines[i];
      URL_RE.lastIndex = 0;
      var cursor = 0;
      var m;
      while ((m = URL_RE.exec(line)) !== null) {
        if (m.index > cursor) {
          lastNode = document.createTextNode(line.slice(cursor, m.index));
          frag.appendChild(lastNode);
        }
        var raw = m[1];
        var safe = toSafeUrl(raw);
        if (safe) {
          var a = document.createElement('a');
          a.setAttribute('href', safe);
          a.textContent = raw;
          lastNode = a;
        } else {
          lastNode = document.createTextNode(raw);
        }
        frag.appendChild(lastNode);
        cursor = m.index + raw.length;
      }
      if (cursor < line.length) {
        lastNode = document.createTextNode(line.slice(cursor));
        frag.appendChild(lastNode);
      }
    }
    range.insertNode(frag);
    if (lastNode) {
      var nextRange = document.createRange();
      nextRange.setStartAfter(lastNode);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    emitChange(true);
    emitState();
  });

  editor.addEventListener('input', function() {
    linkifyCurrentTextNode();
    emitChange(false);
    emitState();
  });
  document.addEventListener('selectionchange', emitState);
  editor.addEventListener('keyup', emitState);
  editor.addEventListener('mouseup', emitState);
  editor.addEventListener('touchend', emitState);

  updateEmptyClass();
  emitState();
  if (${autoFocus ? 'true' : 'false'}) {
    setTimeout(function() { editor.focus(); }, 120);
  }
})();
</script>
</body>
</html>`;
}

/**
 * 웹/네이티브 공용 리치 텍스트 메모 에디터.
 * 글자 크기(작게·보통·크게·제목), 볼드, 기울임, 밑줄, 취소선, 목록, 하이퍼링크, 서식 지우기를 지원한다.
 */
export function NoteRichEditor({
  initialBody,
  placeholder,
  autoFocus = false,
  onChangeBody,
}: {
  initialBody: string;
  placeholder: string;
  autoFocus?: boolean;
  onChangeBody: (nextBody: string) => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { isGlass } = useThemeMode();
  const glassCard = isGlass ? getGlassSurfaceStyle(scheme, 'card') : null;
  const glassModal = isGlass ? getGlassSurfaceStyle(scheme, 'modal') : null;
  const editorBg = isGlass ? 'transparent' : theme.background;
  const linkColors = linkPalette(scheme);
  const [format, setFormat] = useState<FormatState>(DEFAULT_FORMAT_STATE);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);

  const webViewRef = useRef<WebViewRef | null>(null);
  const webDivRef = useRef<HTMLDivElement | null>(null);
  const attachWebDiv = useCallback((node: HTMLDivElement | null) => {
    webDivRef.current = node;
  }, []);
  const onChangeRef = useRef(onChangeBody);
  useEffect(() => {
    onChangeRef.current = onChangeBody;
  }, [onChangeBody]);

  // 초기 HTML 은 마운트 시 1회만 고정(한글 조합 중 리렌더 덮어쓰기 방지).
  const [initialHtml] = useState(() => toEditorHtml(initialBody));
  const [webViewSourceHtml] = useState(() =>
    buildWebViewHtml({
      initialHtml,
      placeholder,
      bg: editorBg,
      fg: theme.text,
      muted: theme.textSecondary,
      tint: theme.tint,
      linkColor: linkColors.color,
      linkBg: linkColors.bg,
      linkBorder: linkColors.border,
      autoFocus,
    }),
  );

  // 테마가 바뀌면 WebView 를 리로드하지 않고 CSS 변수만 교체한다.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const payload = JSON.stringify({
      bg: editorBg,
      fg: theme.text,
      muted: theme.textSecondary,
      tint: theme.tint,
      linkColor: linkColors.color,
      linkBg: linkColors.bg,
      linkBorder: linkColors.border,
    });
    webViewRef.current?.injectJavaScript(
      `window.__mrSetTheme && window.__mrSetTheme(${payload}); true;`,
    );
  }, [
    editorBg,
    linkColors.bg,
    linkColors.border,
    linkColors.color,
    theme.text,
    theme.textSecondary,
    theme.tint,
  ]);

  // 웹 환경에서도 동일한 하이퍼링크 필 디자인과 placeholder 스타일을 주입한다.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let styleEl = document.getElementById(WEB_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = WEB_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      [data-mr-editor="true"]:empty::before {
        content: attr(data-placeholder);
        color: ${theme.textSecondary};
        pointer-events: none;
        display: block;
      }
      [data-mr-editor="true"] a {
        color: ${linkColors.color};
        background: ${linkColors.bg};
        border: 1px solid ${linkColors.border};
        border-radius: 6px;
        padding: 1px 6px;
        text-decoration: underline;
        text-underline-offset: 3px;
        text-decoration-thickness: 1.5px;
        font-weight: 500;
        cursor: pointer;
      }
      [data-mr-editor="true"] a::after {
        content: " \\2197";
        font-size: 0.78em;
        opacity: 0.85;
        display: inline-block;
        text-decoration: none;
      }
    `;
  }, [linkColors.bg, linkColors.border, linkColors.color, theme.textSecondary]);

  const readWebFormatState = useCallback(() => {
    if (Platform.OS !== 'web') return;
    const el = webDivRef.current;
    if (!el) return;
    let fontSizePx = 16;
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    let node: Node | null = sel?.anchorNode ?? null;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (node instanceof HTMLElement && el.contains(node)) {
      const parsed = parseFloat(window.getComputedStyle(node).fontSize);
      if (Number.isFinite(parsed)) fontSizePx = Math.round(parsed);
    }
    try {
      setFormat({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        unorderedList: document.queryCommandState('insertUnorderedList'),
        orderedList: document.queryCommandState('insertOrderedList'),
        fontSize: nearestFontSize(fontSizePx),
      });
    } catch {
      // 일부 브라우저에서 포커스 없을 때 queryCommandState 가 예외를 던질 수 있다.
    }
  }, []);

  // 웹 contentEditable 초기 마운트 및 selectionchange 리스너
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = webDivRef.current;
    if (!el) return;
    const cleanHtml = sanitizeWebEditorHtml(initialHtml);
    el.replaceChildren();
    if (cleanHtml) {
      el.appendChild(document.createRange().createContextualFragment(cleanHtml));
    }
    if (autoFocus) {
      el.focus();
    }
    const handleSel = () => readWebFormatState();
    document.addEventListener('selectionchange', handleSel);
    return () => {
      document.removeEventListener('selectionchange', handleSel);
    };
  }, [autoFocus, initialHtml, readWebFormatState]);

  const execWebFontSize = useCallback((px: NoteFontSizePx) => {
    const el = webDivRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    const range = sel.getRangeAt(0);
    if (range.collapsed) {
      const span = document.createElement('span');
      span.style.fontSize = `${px}px`;
      const zwsp = document.createTextNode('\u200B');
      span.appendChild(zwsp);
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.setStart(zwsp, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    } else {
      document.execCommand('fontSize', false, '7');
      const fonts = el.querySelectorAll('font[size="7"]');
      fonts.forEach((fontEl) => {
        const span = document.createElement('span');
        span.style.fontSize = `${px}px`;
        while (fontEl.firstChild) span.appendChild(fontEl.firstChild);
        fontEl.parentNode?.replaceChild(span, fontEl);
      });
    }
  }, []);

  const execWebInsertLink = useCallback((url: string, label: string) => {
    const safeUrl = normalizeSafeUrl(url);
    const el = webDivRef.current;
    if (!safeUrl || !el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    const range = sel.getRangeAt(0);
    const selectedText = range.toString().trim();
    const display = label.trim() || selectedText || safeUrl;
    range.deleteContents();
    const a = document.createElement('a');
    a.href = safeUrl;
    a.textContent = display;
    const space = document.createTextNode('\u00A0');
    range.insertNode(space);
    range.insertNode(a);
    const nextRange = document.createRange();
    nextRange.setStartAfter(space);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }, []);

  const linkifyWebCurrentNode = useCallback(() => {
    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    if (!sel || !sel.isCollapsed || !sel.anchorNode) return;
    const node = sel.anchorNode;
    if (node.nodeType !== 3) return;
    if (node.parentElement?.closest('a')) return;
    const offset = sel.anchorOffset;
    const text = node.nodeValue ?? '';
    if (offset < 2) return;
    const ch = text.charAt(offset - 1);
    if (ch !== ' ' && ch !== '\u00A0') return;
    const before = text.slice(0, offset - 1);
    const m = /(?:^|\s)((?:https?:\/\/|www\.)[^\s<>"'`]+[^\s<>"'`.,!?;:)\]}])$/i.exec(before);
    if (!m) return;
    const rawUrl = m[1];
    const safeUrl = normalizeSafeUrl(rawUrl);
    if (!safeUrl || !node.parentNode) return;
    const urlStart = before.length - rawUrl.length;
    const prefix = text.slice(0, urlStart);
    const suffix = text.slice(offset - 1);
    const parent = node.parentNode;
    if (prefix) parent.insertBefore(document.createTextNode(prefix), node);
    const a = document.createElement('a');
    a.href = safeUrl;
    a.textContent = rawUrl;
    parent.insertBefore(a, node);
    const afterNode = document.createTextNode(suffix);
    parent.insertBefore(afterNode, node);
    parent.removeChild(node);
    const nextRange = document.createRange();
    nextRange.setStart(afterNode, 1);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);
  }, []);

  const runCommand = useCallback(
    (cmd: EditorCommand) => {
      if (Platform.OS === 'web') {
        const el = webDivRef.current;
        if (!el) return;
        el.focus();
        if (cmd.type === 'bold') document.execCommand('bold', false);
        else if (cmd.type === 'italic') document.execCommand('italic', false);
        else if (cmd.type === 'underline') document.execCommand('underline', false);
        else if (cmd.type === 'strike') document.execCommand('strikeThrough', false);
        else if (cmd.type === 'unorderedList') document.execCommand('insertUnorderedList', false);
        else if (cmd.type === 'orderedList') document.execCommand('insertOrderedList', false);
        else if (cmd.type === 'fontSize') execWebFontSize(cmd.px);
        else if (cmd.type === 'insertLink') execWebInsertLink(cmd.url, cmd.label);
        else if (cmd.type === 'clear') {
          document.execCommand('removeFormat', false);
          execWebFontSize(16);
        }
        onChangeRef.current(fromEditorHtml(el.innerHTML));
        readWebFormatState();
        return;
      }

      webViewRef.current?.injectJavaScript(
        `window.__mrExec && window.__mrExec(${JSON.stringify(cmd)}); true;`,
      );
    },
    [execWebFontSize, execWebInsertLink, readWebFormatState],
  );

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'change' && typeof msg.html === 'string') {
        onChangeRef.current(fromEditorHtml(msg.html));
      } else if (msg.type === 'openLink' && typeof msg.url === 'string') {
        openExternalLink(msg.url);
      } else if (msg.type === 'state') {
        setFormat({
          bold: Boolean(msg.bold),
          italic: Boolean(msg.italic),
          underline: Boolean(msg.underline),
          strike: Boolean(msg.strike),
          unorderedList: Boolean(msg.unorderedList),
          orderedList: Boolean(msg.orderedList),
          fontSize: nearestFontSize(typeof msg.fontSize === 'number' ? msg.fontSize : 16),
        });
      }
    } catch {
      // 잘못된 메시지는 무시한다.
    }
  }, []);

  function openLinkModal() {
    Keyboard.dismiss();
    setLinkUrl('');
    setLinkLabel('');
    setLinkError(null);
    setLinkModalOpen(true);
  }

  function submitLink() {
    const safe = normalizeSafeUrl(linkUrl);
    if (!safe) {
      setLinkError('https:// 또는 www. 로 시작하는 올바른 주소를 입력해 주세요.');
      return;
    }
    setLinkModalOpen(false);
    runCommand({ type: 'insertLink', url: safe, label: linkLabel.trim() });
  }

  return (
    <View style={styles.root}>
      {/* 서식 툴바: 글자 크기 + 볼드/기울임/밑줄/취소선/목록/링크/서식 지우기 */}
      <View
        style={[
          styles.toolbarWrap,
          isGlass && styles.toolbarWrapGlass,
          glassCard,
          {
            backgroundColor: glassCard?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassCard?.borderColor ?? theme.border,
          },
        ]}>
        <GlassEffectLayer borderRadius={isGlass ? 18 : Radius.medium} variant="card" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          contentContainerStyle={styles.toolbarContent}>
          <View style={styles.group}>
            {NOTE_FONT_SIZES.map((size) => {
              const active = format.fontSize === size.px;
              return (
                <ToolbarButton
                  key={size.key}
                  active={active}
                  accessibilityLabel={`글자 크기 ${size.label}`}
                  onPress={() => runCommand({ type: 'fontSize', px: size.px })}>
                  <ThemedText
                    type="smallBold"
                    style={{
                      color: active ? theme.onTint : theme.text,
                      fontSize: 12,
                    }}>
                    {size.label}
                  </ThemedText>
                </ToolbarButton>
              );
            })}
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.group}>
            <ToolbarButton
              active={format.bold}
              accessibilityLabel="굵게"
              onPress={() => runCommand({ type: 'bold' })}>
              <Bold
                size={15}
                color={format.bold ? theme.onTint : theme.text}
                strokeWidth={2.4}
              />
            </ToolbarButton>
            <ToolbarButton
              active={format.italic}
              accessibilityLabel="기울임"
              onPress={() => runCommand({ type: 'italic' })}>
              <Italic
                size={15}
                color={format.italic ? theme.onTint : theme.text}
                strokeWidth={2.2}
              />
            </ToolbarButton>
            <ToolbarButton
              active={format.underline}
              accessibilityLabel="밑줄"
              onPress={() => runCommand({ type: 'underline' })}>
              <Underline
                size={15}
                color={format.underline ? theme.onTint : theme.text}
                strokeWidth={2.2}
              />
            </ToolbarButton>
            <ToolbarButton
              active={format.strike}
              accessibilityLabel="취소선"
              onPress={() => runCommand({ type: 'strike' })}>
              <Strikethrough
                size={15}
                color={format.strike ? theme.onTint : theme.text}
                strokeWidth={2.2}
              />
            </ToolbarButton>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.group}>
            <ToolbarButton
              active={format.unorderedList}
              accessibilityLabel="글머리 기호 목록"
              onPress={() => runCommand({ type: 'unorderedList' })}>
              <List
                size={15}
                color={format.unorderedList ? theme.onTint : theme.text}
                strokeWidth={2.1}
              />
            </ToolbarButton>
            <ToolbarButton
              active={format.orderedList}
              accessibilityLabel="번호 목록"
              onPress={() => runCommand({ type: 'orderedList' })}>
              <ListOrdered
                size={15}
                color={format.orderedList ? theme.onTint : theme.text}
                strokeWidth={2.1}
              />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="링크 추가"
              onPress={openLinkModal}>
              <Link2 size={15} color={linkColors.color} strokeWidth={2.2} />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="서식 지우기"
              onPress={() => runCommand({ type: 'clear' })}>
              <RemoveFormatting size={15} color={theme.textSecondary} strokeWidth={2} />
            </ToolbarButton>
          </View>
        </ScrollView>
      </View>

      {/* 본문 편집 영역 */}
      <View
        style={[
          styles.editorWrap,
          isGlass && styles.editorWrapGlass,
          glassCard,
          isGlass && {
            backgroundColor: glassCard?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassCard?.borderColor ?? theme.border,
          },
        ]}>
        <GlassEffectLayer borderRadius={22} variant="card" />
        {Platform.OS === 'web' ? (
          <WebDiv
            ref={attachWebDiv}
            contentEditable
            suppressContentEditableWarning
            data-mr-editor="true"
            role="textbox"
            aria-multiline
            aria-label="내용"
            data-placeholder={placeholder}
            onClick={(e: { target: HTMLElement | null; preventDefault: () => void }) => {
              const anchor = e.target?.closest?.('a[href]') as HTMLAnchorElement | null;
              if (anchor) {
                e.preventDefault();
                const href = anchor.getAttribute('href');
                if (href) openExternalLink(href);
              }
            }}
            onPaste={(e: {
              clipboardData?: DataTransfer;
              preventDefault: () => void;
            }) => {
              const text = e.clipboardData?.getData('text/plain') ?? '';
              e.preventDefault();
              const el = webDivRef.current;
              if (!text || !el) return;
              const sel = window.getSelection();
              if (!sel) return;
              if (sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
                const r = document.createRange();
                r.selectNodeContents(el);
                r.collapse(false);
                sel.removeAllRanges();
                sel.addRange(r);
              }
              const range = sel.getRangeAt(0);
              range.deleteContents();
              const frag = document.createDocumentFragment();
              const lines = text.split(/\r\n|\r|\n/);
              let lastNode: Node | null = null;
              for (let i = 0; i < lines.length; i += 1) {
                if (i > 0) {
                  lastNode = document.createElement('br');
                  frag.appendChild(lastNode);
                }
                const line = lines[i];
                URL_IN_TEXT_RE.lastIndex = 0;
                let cursor = 0;
                let m: RegExpExecArray | null;
                while ((m = URL_IN_TEXT_RE.exec(line)) !== null) {
                  if (m.index > cursor) {
                    lastNode = document.createTextNode(line.slice(cursor, m.index));
                    frag.appendChild(lastNode);
                  }
                  const raw = m[1];
                  const safe = normalizeSafeUrl(raw);
                  if (safe) {
                    const a = document.createElement('a');
                    a.setAttribute('href', safe);
                    a.textContent = raw;
                    lastNode = a;
                  } else {
                    lastNode = document.createTextNode(raw);
                  }
                  frag.appendChild(lastNode);
                  cursor = m.index + raw.length;
                }
                if (cursor < line.length) {
                  lastNode = document.createTextNode(line.slice(cursor));
                  frag.appendChild(lastNode);
                }
              }
              range.insertNode(frag);
              if (lastNode) {
                const nextRange = document.createRange();
                nextRange.setStartAfter(lastNode);
                nextRange.collapse(true);
                sel.removeAllRanges();
                sel.addRange(nextRange);
              }
              onChangeRef.current(fromEditorHtml(el.innerHTML));
              readWebFormatState();
            }}
            onInput={(e: { currentTarget: HTMLDivElement }) => {
              linkifyWebCurrentNode();
              onChangeRef.current(fromEditorHtml(e.currentTarget.innerHTML));
              readWebFormatState();
            }}
            onKeyUp={readWebFormatState}
            onMouseUp={readWebFormatState}
            style={{
              flex: 1,
              width: '100%',
              minHeight: '100%',
              outline: 'none',
              color: theme.text,
              fontSize: 16,
              lineHeight: 1.55,
              padding: '4px 0 64px 0',
              overflowY: 'auto',
              wordBreak: 'break-word',
              caretColor: theme.tint,
            }}
          />
        ) : (
          <NativeWebView
            ref={webViewRef}
            originWhitelist={['*']}
            source={{ html: webViewSourceHtml }}
            onMessage={handleWebViewMessage}
            onShouldStartLoadWithRequest={(req) => {
              if (/^https?:\/\//i.test(req.url)) {
                openExternalLink(req.url);
                return false;
              }
              return true;
            }}
            keyboardDisplayRequiresUserAction={false}
            hideKeyboardAccessoryView
            scrollEnabled
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            bounces={false}
            style={[styles.webView, { backgroundColor: editorBg }]}
          />
        )}
      </View>

      {/* 링크 추가 팝업 */}
      <Modal
        visible={linkModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLinkModalOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.modalBackdrop,
            { backgroundColor: getModalBackdropColor(scheme, isGlass, 0.64) },
          ]}>
          <GlassModalBackdrop />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="링크 추가 창 닫기"
            style={StyleSheet.absoluteFill}
            onPress={() => setLinkModalOpen(false)}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.modalCard,
              glassModal,
              {
                backgroundColor: glassModal?.backgroundColor ?? theme.backgroundElement,
                borderColor: glassModal?.borderColor ?? theme.border,
              },
            ]}>
            <ThemedText accessibilityRole="header" style={styles.modalTitle}>
              링크 추가
            </ThemedText>
            <TextField
              label="주소 (URL)"
              value={linkUrl}
              onChangeText={(text) => {
                setLinkUrl(text);
                setLinkError(null);
              }}
              placeholder="https://example.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="next"
            />
            <TextField
              label="표시할 이름 (비우면 주소 그대로)"
              value={linkLabel}
              onChangeText={setLinkLabel}
              placeholder="예: 참고 사이트"
              maxLength={100}
              returnKeyType="done"
              onSubmitEditing={submitLink}
            />
            {linkError ? (
              <ThemedText type="small" themeColor="danger">
                {linkError}
              </ThemedText>
            ) : null}
            <View style={styles.modalFooter}>
              <Button
                label="취소"
                variant="secondary"
                onPress={() => setLinkModalOpen(false)}
              />
              <Button label="추가" onPress={submitLink} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function ToolbarButton({
  active,
  accessibilityLabel,
  onPress,
  children,
}: {
  active: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const webExtraProps =
    Platform.OS === 'web'
      ? ({
          onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
        } as unknown as Partial<PressableProps>)
      : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      {...webExtraProps}
      style={({ pressed }) => [
        styles.toolBtn,
        {
          backgroundColor: active ? theme.tint : 'transparent',
          opacity: pressed ? 0.72 : 1,
        },
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    gap: Spacing.two,
  },
  toolbarWrap: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    paddingVertical: 5,
  },
  toolbarWrapGlass: {
    borderRadius: 18,
  },
  toolbarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    gap: 6,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  divider: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
  },
  toolBtn: {
    minWidth: 32,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorWrap: {
    flex: 1,
  },
  editorWrapGlass: {
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    overflow: 'hidden',
  },
  webView: {
    flex: 1,
  },
  modalBackdrop: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.64)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.three,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
  },
});
