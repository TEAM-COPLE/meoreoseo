import DOMPurify from 'dompurify';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  ChevronDown,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  TextQuote,
  Type,
  Underline,
  Undo2,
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
  Linking,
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
import { GlassEffectLayer, getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { TextField } from '@/components/ui/text-field';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import {
  fromEditorHtml,
  normalizeSafeUrl,
  NOTE_FONT_SIZES,
  NOTE_HIGHLIGHT_COLORS,
  NOTE_TEXT_COLORS,
  sanitizeNoteHtml,
  toEditorHtml,
  type NoteBlockStyle,
  type NoteFontSizePx,
  type NoteTextAlign,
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
    'h1',
    'h2',
    'h3',
    'blockquote',
  ],
  ALLOWED_ATTR: ['href', 'style', 'data-checklist', 'data-checked', 'data-textbox'],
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
  checklist: boolean;
  fontSize: NoteFontSizePx;
  align: NoteTextAlign;
  blockStyle: NoteBlockStyle;
};

const DEFAULT_FORMAT_STATE: FormatState = {
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  unorderedList: false,
  orderedList: false,
  checklist: false,
  fontSize: 16,
  align: 'left',
  blockStyle: 'p',
};

type EditorCommand =
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'underline' }
  | { type: 'strike' }
  | { type: 'unorderedList' }
  | { type: 'orderedList' }
  | { type: 'checklist' }
  | { type: 'fontSize'; px: NoteFontSizePx }
  | { type: 'foreColor'; color: string | null }
  | { type: 'hiliteColor'; color: string | null }
  | { type: 'blockStyle'; style: NoteBlockStyle }
  | { type: 'align'; align: NoteTextAlign }
  | { type: 'indent' }
  | { type: 'outdent' }
  | { type: 'insertTextBox' }
  | { type: 'insertLink'; url: string; label: string }
  | { type: 'clear' };

type ActiveTray = 'textColor' | 'highlight' | 'style' | 'fontSize' | 'align' | null;

const BLOCK_STYLE_OPTIONS: { value: NoteBlockStyle; label: string }[] = [
  { value: 'p', label: '본문' },
  { value: 'h1', label: '제목 1' },
  { value: 'h2', label: '제목 2' },
  { value: 'blockquote', label: '인용구' },
];

const ALIGN_OPTIONS: { value: NoteTextAlign; label: string }[] = [
  { value: 'left', label: '왼쪽' },
  { value: 'center', label: '가운데' },
  { value: 'right', label: '오른쪽' },
];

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
        boxBg: 'rgba(255, 255, 255, 0.06)',
        boxBorder: 'rgba(255, 255, 255, 0.18)',
        quoteBorder: 'rgba(255, 255, 255, 0.32)',
      }
    : {
        color: '#2563EB',
        bg: 'rgba(37, 99, 235, 0.10)',
        border: 'rgba(37, 99, 235, 0.24)',
        boxBg: 'rgba(15, 23, 42, 0.04)',
        boxBorder: 'rgba(15, 23, 42, 0.16)',
        quoteBorder: 'rgba(15, 23, 42, 0.28)',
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
  boxBg,
  boxBorder,
  quoteBorder,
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
  boxBg: string;
  boxBorder: string;
  quoteBorder: string;
  autoFocus: boolean;
}): string {
  const safePlaceholder = serializeForInlineScript(placeholder);
  const safeInitial = serializeForInlineScript(sanitizeNoteHtml(initialHtml));
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none';" />
<style>
  :root {
    --bg: ${bg};
    --fg: ${fg};
    --muted: ${muted};
    --tint: ${tint};
    --link: ${linkColor};
    --link-bg: ${linkBg};
    --link-border: ${linkBorder};
    --box-bg: ${boxBg};
    --box-border: ${boxBorder};
    --quote-border: ${quoteBorder};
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
    padding: 4px 0 72px 0;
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
  #editor h1 {
    font-size: 24px;
    font-weight: 700;
    line-height: 1.35;
    margin: 10px 0 6px 0;
  }
  #editor h2 {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.4;
    margin: 8px 0 4px 0;
  }
  #editor h3 {
    font-size: 17px;
    font-weight: 700;
    line-height: 1.45;
    margin: 6px 0 4px 0;
  }
  #editor blockquote {
    margin: 8px 0;
    padding: 6px 12px;
    border-left: 3px solid var(--quote-border);
    color: var(--muted);
  }
  #editor div[data-textbox="true"] {
    margin: 8px 0;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid var(--box-border);
    background: var(--box-bg);
  }
  #editor ul, #editor ol {
    margin: 4px 0;
    padding-left: 22px;
  }
  #editor li {
    margin: 2px 0;
  }
  #editor ul[data-checklist="true"] {
    list-style: none;
    padding-left: 4px;
    margin: 6px 0;
  }
  #editor ul[data-checklist="true"] li {
    position: relative;
    padding-left: 26px;
    margin: 5px 0;
    min-height: 24px;
  }
  #editor ul[data-checklist="true"] li::before {
    content: "";
    position: absolute;
    left: 2px;
    top: 4px;
    width: 16px;
    height: 16px;
    border-radius: 4px;
    border: 1.8px solid var(--muted);
    background: transparent;
    box-sizing: border-box;
    cursor: pointer;
  }
  #editor ul[data-checklist="true"] li[data-checked="true"] {
    text-decoration: line-through;
    color: var(--muted);
  }
  #editor ul[data-checklist="true"] li[data-checked="true"]::before {
    content: "\\2713";
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 700;
    color: var(--bg);
    background: var(--tint);
    border-color: var(--tint);
    line-height: 14px;
    text-align: center;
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
  var SAFE_COLOR_RE = /^(?:#[0-9a-f]{3}|#[0-9a-f]{6}|rgb\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*\\)|rgba\\(\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*\\d{1,3}\\s*,\\s*(?:0|1|0?\\.\\d+)\\s*\\)|transparent)$/i;
  var ALLOWED_TAGS = {
    A: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, DEL: 1,
    BR: 1, DIV: 1, P: 1, SPAN: 1, UL: 1, OL: 1, LI: 1, FONT: 1,
    H1: 1, H2: 1, H3: 1, BLOCKQUOTE: 1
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
      } else if (prop === 'color' && SAFE_COLOR_RE.test(val)) {
        dstEl.style.color = val;
      } else if (prop === 'background-color' && SAFE_COLOR_RE.test(val)) {
        dstEl.style.backgroundColor = val;
      } else if (prop === 'text-align' && /^(left|center|right|justify)$/i.test(val)) {
        dstEl.style.textAlign = val.toLowerCase();
      } else if ((prop === 'margin-left' || prop === 'padding-left') && /^\\d{1,3}(\\.\\d+)?px$/i.test(val)) {
        var px = parseFloat(val);
        if (px >= 0 && px <= 200) dstEl.style[prop === 'margin-left' ? 'marginLeft' : 'paddingLeft'] = Math.round(px) + 'px';
      }
    }
  }

  function cloneSafeNode(node) {
    if (node.nodeType === 3) return document.createTextNode(node.nodeValue || '');
    if (node.nodeType !== 1) return null;
    var tag = node.tagName.toUpperCase();
    if (!ALLOWED_TAGS[tag]) {
      var unwrapFrag = document.createDocumentFragment();
      for (var u = 0; u < node.childNodes.length; u++) {
        var childCopy = cloneSafeNode(node.childNodes[u]);
        if (childCopy) unwrapFrag.appendChild(childCopy);
      }
      return unwrapFrag;
    }
    var el = document.createElement(tag.toLowerCase());
    if (tag === 'A') {
      var href = toSafeUrl(node.getAttribute('href') || '');
      if (href) el.setAttribute('href', href);
    }
    if (tag === 'UL' && node.getAttribute('data-checklist') === 'true') {
      el.setAttribute('data-checklist', 'true');
    }
    if (tag === 'LI') {
      var chk = node.getAttribute('data-checked');
      if (chk === 'true' || chk === 'false') el.setAttribute('data-checked', chk);
    }
    if (tag === 'DIV' && node.getAttribute('data-textbox') === 'true') {
      el.setAttribute('data-textbox', 'true');
    }
    applySafeStyles(node, el);
    for (var i = 0; i < node.childNodes.length; i++) {
      var copied = cloneSafeNode(node.childNodes[i]);
      if (copied) el.appendChild(copied);
    }
    return el;
  }

  function setSafeHtml(target, rawHtml) {
    var parser = new DOMParser();
    var parsed = parser.parseFromString(rawHtml || '', 'text/html');
    var frag = document.createDocumentFragment();
    for (var i = 0; i < parsed.body.childNodes.length; i++) {
      var safeNode = cloneSafeNode(parsed.body.childNodes[i]);
      if (safeNode) frag.appendChild(safeNode);
    }
    target.replaceChildren(frag);
  }

  setSafeHtml(editor, ${safeInitial});

  function updateEmptyClass() {
    var text = (editor.textContent || '').replace(/\\u200B/g, '').trim();
    var hasBox = editor.querySelector('ul[data-checklist="true"], div[data-textbox="true"]');
    if (!text && !hasBox) editor.classList.add('is-empty');
    else editor.classList.remove('is-empty');
  }

  function ensureSelectionInEditor() {
    var sel = window.getSelection();
    if (!sel) return null;
    if (sel.rangeCount === 0 || !editor.contains(sel.anchorNode)) {
      var r = document.createRange();
      r.selectNodeContents(editor);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return sel;
  }

  function currentFontSizePx() {
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return 16;
    var node = sel.anchorNode;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (!node || !editor.contains(node)) return 16;
    var computed = window.getComputedStyle(node).fontSize;
    var px = parseFloat(computed);
    return isFinite(px) ? Math.round(px) : 16;
  }

  function currentBlockInfo() {
    var sel = window.getSelection();
    var blockStyle = 'p';
    var checklist = false;
    var align = 'left';
    if (!sel || sel.rangeCount === 0) return { blockStyle: blockStyle, checklist: checklist, align: align };
    var node = sel.anchorNode;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (node && editor.contains(node)) {
      if (node.closest && node.closest('ul[data-checklist="true"]')) checklist = true;
      var block = node.closest ? node.closest('h1, h2, h3, blockquote, p, div, li') : null;
      if (block && editor.contains(block)) {
        var t = block.tagName.toLowerCase();
        if (t === 'h1') blockStyle = 'h1';
        else if (t === 'h2' || t === 'h3') blockStyle = 'h2';
        else if (t === 'blockquote') blockStyle = 'blockquote';
        var ta = window.getComputedStyle(block).textAlign;
        if (ta === 'center') align = 'center';
        else if (ta === 'right') align = 'right';
      }
    }
    return { blockStyle: blockStyle, checklist: checklist, align: align };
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
    var info = currentBlockInfo();
    post({
      type: 'state',
      bold: bold,
      italic: italic,
      underline: underline,
      strike: strike,
      unorderedList: ul && !info.checklist,
      orderedList: ol,
      checklist: info.checklist,
      align: info.align,
      blockStyle: info.blockStyle,
      fontSize: currentFontSizePx()
    });
  }

  var changeTimer = null;
  function emitChange(immediate) {
    updateEmptyClass();
    if (immediate) {
      if (changeTimer) clearTimeout(changeTimer);
      post({ type: 'change', html: editor.innerHTML });
      return;
    }
    if (changeTimer) clearTimeout(changeTimer);
    changeTimer = setTimeout(function() {
      post({ type: 'change', html: editor.innerHTML });
    }, 120);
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
    var m = /(?:^|\\s)((?:https?:\\/\\/|www\\.)[^\\s<>"'\`]+[^\\s<>"'\`.,!?;:)\\]}])$/i.exec(before);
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
    a.setAttribute('href', safeUrl);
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
    var sel = ensureSelectionInEditor();
    if (!sel) return;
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
    var sel = ensureSelectionInEditor();
    if (!sel) return;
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

  function toggleChecklist() {
    editor.focus();
    var sel = ensureSelectionInEditor();
    if (!sel) return;
    var node = sel.anchorNode;
    if (node && node.nodeType === 3) node = node.parentElement;
    var existingUl = node && node.closest ? node.closest('ul[data-checklist="true"]') : null;
    if (existingUl) {
      var li = node.closest('li');
      if (li) {
        var p = document.createElement('div');
        p.innerHTML = li.innerHTML || '<br>';
        existingUl.parentNode.insertBefore(p, existingUl.nextSibling);
        li.parentNode.removeChild(li);
        if (!existingUl.children.length) existingUl.parentNode.removeChild(existingUl);
        var r = document.createRange();
        r.selectNodeContents(p);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return;
    }
    var range = sel.getRangeAt(0);
    var selectedText = range.toString().trim();
    range.deleteContents();
    var ul = document.createElement('ul');
    ul.setAttribute('data-checklist', 'true');
    var liNew = document.createElement('li');
    liNew.setAttribute('data-checked', 'false');
    if (selectedText) {
      liNew.textContent = selectedText;
    } else {
      liNew.appendChild(document.createTextNode('\\u200B'));
    }
    ul.appendChild(liNew);
    range.insertNode(ul);
    var nr = document.createRange();
    nr.selectNodeContents(liNew);
    nr.collapse(false);
    sel.removeAllRanges();
    sel.addRange(nr);
  }

  function insertTextBox() {
    editor.focus();
    var sel = ensureSelectionInEditor();
    if (!sel) return;
    var range = sel.getRangeAt(0);
    var selectedText = range.toString().trim();
    range.deleteContents();
    var box = document.createElement('div');
    box.setAttribute('data-textbox', 'true');
    if (selectedText) {
      box.textContent = selectedText;
    } else {
      box.appendChild(document.createTextNode('\\u200B'));
    }
    var after = document.createElement('div');
    after.appendChild(document.createElement('br'));
    range.insertNode(after);
    range.insertNode(box);
    var nr = document.createRange();
    nr.selectNodeContents(box);
    nr.collapse(false);
    sel.removeAllRanges();
    sel.addRange(nr);
  }

  window.__mrExec = function(cmd) {
    editor.focus();
    try { document.execCommand('styleWithCSS', false, 'true'); } catch (e) {}
    if (cmd.type === 'undo') document.execCommand('undo', false);
    else if (cmd.type === 'redo') document.execCommand('redo', false);
    else if (cmd.type === 'bold') document.execCommand('bold', false);
    else if (cmd.type === 'italic') document.execCommand('italic', false);
    else if (cmd.type === 'underline') document.execCommand('underline', false);
    else if (cmd.type === 'strike') document.execCommand('strikeThrough', false);
    else if (cmd.type === 'unorderedList') document.execCommand('insertUnorderedList', false);
    else if (cmd.type === 'orderedList') document.execCommand('insertOrderedList', false);
    else if (cmd.type === 'checklist') toggleChecklist();
    else if (cmd.type === 'fontSize') applyFontSize(cmd.px);
    else if (cmd.type === 'foreColor') {
      document.execCommand('foreColor', false, cmd.color || getComputedStyle(document.documentElement).getPropertyValue('--fg').trim() || '#FFFFFF');
    } else if (cmd.type === 'hiliteColor') {
      document.execCommand('hiliteColor', false, cmd.color || 'transparent');
    } else if (cmd.type === 'blockStyle') {
      document.execCommand('formatBlock', false, cmd.style === 'p' ? 'div' : cmd.style);
    } else if (cmd.type === 'align') {
      var alignCmd = cmd.align === 'center' ? 'justifyCenter' : cmd.align === 'right' ? 'justifyRight' : 'justifyLeft';
      document.execCommand(alignCmd, false);
    } else if (cmd.type === 'indent') document.execCommand('indent', false);
    else if (cmd.type === 'outdent') document.execCommand('outdent', false);
    else if (cmd.type === 'insertTextBox') insertTextBox();
    else if (cmd.type === 'insertLink') insertLink(cmd.url, cmd.label);
    else if (cmd.type === 'clear') {
      document.execCommand('removeFormat', false);
      document.execCommand('formatBlock', false, 'div');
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
    root.setProperty('--box-bg', t.boxBg);
    root.setProperty('--box-border', t.boxBorder);
    root.setProperty('--quote-border', t.quoteBorder);
  };

  editor.addEventListener('click', function(e) {
    var anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (anchor) {
      e.preventDefault();
      e.stopPropagation();
      var href = anchor.getAttribute('href');
      if (href) post({ type: 'openLink', url: href });
      return;
    }
    var checkLi = e.target && e.target.closest ? e.target.closest('ul[data-checklist="true"] > li') : null;
    if (checkLi) {
      var rect = checkLi.getBoundingClientRect();
      if (e.clientX <= rect.left + 28) {
        e.preventDefault();
        var next = checkLi.getAttribute('data-checked') === 'true' ? 'false' : 'true';
        checkLi.setAttribute('data-checked', next);
        emitChange(true);
        emitState();
      }
    }
  });

  editor.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      var sel = window.getSelection();
      var node = sel && sel.anchorNode ? (sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode) : null;
      var checkLi = node && node.closest ? node.closest('ul[data-checklist="true"] > li') : null;
      if (checkLi) {
        setTimeout(function() {
          var s2 = window.getSelection();
          var n2 = s2 && s2.anchorNode ? (s2.anchorNode.nodeType === 3 ? s2.anchorNode.parentElement : s2.anchorNode) : null;
          var newLi = n2 && n2.closest ? n2.closest('ul[data-checklist="true"] > li') : null;
          if (newLi && newLi !== checkLi) {
            newLi.setAttribute('data-checked', 'false');
            emitChange(true);
          }
        }, 0);
      }
    }
  });

  editor.addEventListener('paste', function(e) {
    var text = e.clipboardData ? e.clipboardData.getData('text/plain') : '';
    e.preventDefault();
    if (!text) return;
    var sel = ensureSelectionInEditor();
    if (!sel) return;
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
 * 웹/네이티브 공용 리치 텍스트 메모 에디터 (삼성 노트 스타일 텍스트 툴바).
 * 체크리스트, 글자색, 형광펜, 스타일(Aa), 글자 크기, Undo/Redo, 볼드/기울임/밑줄/취소선,
 * 목록, 정렬, 들여쓰기/내어쓰기, 텍스트 상자, 하이퍼링크, 서식 지우기를 지원한다.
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
  const editorBg = isGlass ? 'transparent' : theme.background;
  const linkColors = linkPalette(scheme);
  const [format, setFormat] = useState<FormatState>(DEFAULT_FORMAT_STATE);
  const [activeTray, setActiveTray] = useState<ActiveTray>(null);
  const [selectedTextColor, setSelectedTextColor] = useState<string | null>(null);
  const [selectedHighlight, setSelectedHighlight] = useState<string | null>(null);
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
      boxBg: linkColors.boxBg,
      boxBorder: linkColors.boxBorder,
      quoteBorder: linkColors.quoteBorder,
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
      boxBg: linkColors.boxBg,
      boxBorder: linkColors.boxBorder,
      quoteBorder: linkColors.quoteBorder,
    });
    webViewRef.current?.injectJavaScript(
      `window.__mrSetTheme && window.__mrSetTheme(${payload}); true;`,
    );
  }, [
    editorBg,
    linkColors.bg,
    linkColors.border,
    linkColors.boxBg,
    linkColors.boxBorder,
    linkColors.color,
    linkColors.quoteBorder,
    theme.text,
    theme.textSecondary,
    theme.tint,
  ]);

  // 웹 환경에서도 동일한 체크리스트·제목·인용구·텍스트 상자·하이퍼링크 스타일을 주입한다.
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
      [data-mr-editor="true"] h1 { font-size: 24px; font-weight: 700; line-height: 1.35; margin: 10px 0 6px 0; }
      [data-mr-editor="true"] h2 { font-size: 20px; font-weight: 700; line-height: 1.4; margin: 8px 0 4px 0; }
      [data-mr-editor="true"] h3 { font-size: 17px; font-weight: 700; line-height: 1.45; margin: 6px 0 4px 0; }
      [data-mr-editor="true"] blockquote {
        margin: 8px 0;
        padding: 6px 12px;
        border-left: 3px solid ${linkColors.quoteBorder};
        color: ${theme.textSecondary};
      }
      [data-mr-editor="true"] div[data-textbox="true"] {
        margin: 8px 0;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid ${linkColors.boxBorder};
        background: ${linkColors.boxBg};
      }
      [data-mr-editor="true"] ul[data-checklist="true"] {
        list-style: none;
        padding-left: 4px;
        margin: 6px 0;
      }
      [data-mr-editor="true"] ul[data-checklist="true"] li {
        position: relative;
        padding-left: 26px;
        margin: 5px 0;
        min-height: 24px;
      }
      [data-mr-editor="true"] ul[data-checklist="true"] li::before {
        content: "";
        position: absolute;
        left: 2px;
        top: 4px;
        width: 16px;
        height: 16px;
        border-radius: 4px;
        border: 1.8px solid ${theme.textSecondary};
        box-sizing: border-box;
        cursor: pointer;
      }
      [data-mr-editor="true"] ul[data-checklist="true"] li[data-checked="true"] {
        text-decoration: line-through;
        color: ${theme.textSecondary};
      }
      [data-mr-editor="true"] ul[data-checklist="true"] li[data-checked="true"]::before {
        content: "\\2713";
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 11px;
        font-weight: 700;
        color: ${theme.onTint};
        background: ${theme.tint};
        border-color: ${theme.tint};
        line-height: 14px;
        text-align: center;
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
  }, [
    linkColors.bg,
    linkColors.border,
    linkColors.boxBg,
    linkColors.boxBorder,
    linkColors.color,
    linkColors.quoteBorder,
    theme.onTint,
    theme.textSecondary,
    theme.tint,
  ]);

  const readWebFormatState = useCallback(() => {
    if (Platform.OS !== 'web') return;
    const el = webDivRef.current;
    if (!el) return;
    let fontSizePx = 16;
    let checklist = false;
    let blockStyle: NoteBlockStyle = 'p';
    let align: NoteTextAlign = 'left';

    const sel = typeof window !== 'undefined' ? window.getSelection() : null;
    let node: Node | null = sel?.anchorNode ?? null;
    if (node && node.nodeType === 3) node = node.parentElement;
    if (node instanceof HTMLElement && el.contains(node)) {
      const parsed = parseFloat(window.getComputedStyle(node).fontSize);
      if (Number.isFinite(parsed)) fontSizePx = Math.round(parsed);
      if (node.closest('ul[data-checklist="true"]')) checklist = true;
      const block = node.closest('h1, h2, h3, blockquote, p, div, li');
      if (block instanceof HTMLElement && el.contains(block)) {
        const t = block.tagName.toLowerCase();
        if (t === 'h1') blockStyle = 'h1';
        else if (t === 'h2' || t === 'h3') blockStyle = 'h2';
        else if (t === 'blockquote') blockStyle = 'blockquote';
        const ta = window.getComputedStyle(block).textAlign;
        if (ta === 'center') align = 'center';
        else if (ta === 'right') align = 'right';
      }
    }
    try {
      const ul = document.queryCommandState('insertUnorderedList');
      setFormat({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        unorderedList: ul && !checklist,
        orderedList: document.queryCommandState('insertOrderedList'),
        checklist,
        align,
        blockStyle,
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

  const ensureWebSelection = useCallback((el: HTMLDivElement) => {
    const sel = window.getSelection();
    if (!sel) return null;
    if (sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    }
    return sel;
  }, []);

  const execWebFontSize = useCallback(
    (px: NoteFontSizePx) => {
      const el = webDivRef.current;
      if (!el) return;
      el.focus();
      const sel = ensureWebSelection(el);
      if (!sel) return;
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
    },
    [ensureWebSelection],
  );

  const execWebChecklist = useCallback(() => {
    const el = webDivRef.current;
    if (!el) return;
    el.focus();
    const sel = ensureWebSelection(el);
    if (!sel) return;
    const node =
      sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as HTMLElement | null);
    const existingUl = node?.closest?.('ul[data-checklist="true"]') ?? null;
    if (existingUl) {
      const li = node?.closest?.('li');
      if (li && existingUl.parentNode) {
        const div = document.createElement('div');
        div.innerHTML = li.innerHTML || '<br>';
        existingUl.parentNode.insertBefore(div, existingUl.nextSibling);
        li.parentNode?.removeChild(li);
        if (!existingUl.children.length) existingUl.parentNode.removeChild(existingUl);
        const r = document.createRange();
        r.selectNodeContents(div);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      return;
    }
    const range = sel.getRangeAt(0);
    const selectedText = range.toString().trim();
    range.deleteContents();
    const ul = document.createElement('ul');
    ul.setAttribute('data-checklist', 'true');
    const li = document.createElement('li');
    li.setAttribute('data-checked', 'false');
    li.textContent = selectedText || '\u200B';
    ul.appendChild(li);
    range.insertNode(ul);
    const nr = document.createRange();
    nr.selectNodeContents(li);
    nr.collapse(false);
    sel.removeAllRanges();
    sel.addRange(nr);
  }, [ensureWebSelection]);

  const execWebTextBox = useCallback(() => {
    const el = webDivRef.current;
    if (!el) return;
    el.focus();
    const sel = ensureWebSelection(el);
    if (!sel) return;
    const range = sel.getRangeAt(0);
    const selectedText = range.toString().trim();
    range.deleteContents();
    const box = document.createElement('div');
    box.setAttribute('data-textbox', 'true');
    box.textContent = selectedText || '\u200B';
    const after = document.createElement('div');
    after.appendChild(document.createElement('br'));
    range.insertNode(after);
    range.insertNode(box);
    const nr = document.createRange();
    nr.selectNodeContents(box);
    nr.collapse(false);
    sel.removeAllRanges();
    sel.addRange(nr);
  }, [ensureWebSelection]);

  const execWebInsertLink = useCallback(
    (url: string, label: string) => {
      const safeUrl = normalizeSafeUrl(url);
      const el = webDivRef.current;
      if (!safeUrl || !el) return;
      el.focus();
      const sel = ensureWebSelection(el);
      if (!sel) return;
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
    },
    [ensureWebSelection],
  );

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
        try {
          document.execCommand('styleWithCSS', false, 'true');
        } catch {
          // ignore
        }
        if (cmd.type === 'undo') document.execCommand('undo', false);
        else if (cmd.type === 'redo') document.execCommand('redo', false);
        else if (cmd.type === 'bold') document.execCommand('bold', false);
        else if (cmd.type === 'italic') document.execCommand('italic', false);
        else if (cmd.type === 'underline') document.execCommand('underline', false);
        else if (cmd.type === 'strike') document.execCommand('strikeThrough', false);
        else if (cmd.type === 'unorderedList') document.execCommand('insertUnorderedList', false);
        else if (cmd.type === 'orderedList') document.execCommand('insertOrderedList', false);
        else if (cmd.type === 'checklist') execWebChecklist();
        else if (cmd.type === 'fontSize') execWebFontSize(cmd.px);
        else if (cmd.type === 'foreColor') {
          document.execCommand('foreColor', false, cmd.color ?? theme.text);
        } else if (cmd.type === 'hiliteColor') {
          document.execCommand('hiliteColor', false, cmd.color ?? 'transparent');
        } else if (cmd.type === 'blockStyle') {
          document.execCommand('formatBlock', false, cmd.style === 'p' ? 'div' : cmd.style);
        } else if (cmd.type === 'align') {
          const alignCmd =
            cmd.align === 'center'
              ? 'justifyCenter'
              : cmd.align === 'right'
                ? 'justifyRight'
                : 'justifyLeft';
          document.execCommand(alignCmd, false);
        } else if (cmd.type === 'indent') document.execCommand('indent', false);
        else if (cmd.type === 'outdent') document.execCommand('outdent', false);
        else if (cmd.type === 'insertTextBox') execWebTextBox();
        else if (cmd.type === 'insertLink') execWebInsertLink(cmd.url, cmd.label);
        else if (cmd.type === 'clear') {
          document.execCommand('removeFormat', false);
          document.execCommand('formatBlock', false, 'div');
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
    [
      execWebChecklist,
      execWebFontSize,
      execWebInsertLink,
      execWebTextBox,
      readWebFormatState,
      theme.text,
    ],
  );

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'change' && typeof msg.html === 'string') {
        onChangeRef.current(fromEditorHtml(msg.html));
      } else if (msg.type === 'openLink' && typeof msg.url === 'string') {
        openExternalLink(msg.url);
      } else if (msg.type === 'state') {
        const align: NoteTextAlign =
          msg.align === 'center' || msg.align === 'right' ? msg.align : 'left';
        const blockStyle: NoteBlockStyle =
          msg.blockStyle === 'h1' || msg.blockStyle === 'h2' || msg.blockStyle === 'blockquote'
            ? msg.blockStyle
            : 'p';
        setFormat({
          bold: Boolean(msg.bold),
          italic: Boolean(msg.italic),
          underline: Boolean(msg.underline),
          strike: Boolean(msg.strike),
          unorderedList: Boolean(msg.unorderedList),
          orderedList: Boolean(msg.orderedList),
          checklist: Boolean(msg.checklist),
          align,
          blockStyle,
          fontSize: nearestFontSize(typeof msg.fontSize === 'number' ? msg.fontSize : 16),
        });
      }
    } catch {
      // 잘못된 메시지는 무시한다.
    }
  }, []);

  function toggleTray(next: Exclude<ActiveTray, null>) {
    setActiveTray((prev) => (prev === next ? null : next));
  }

  function openLinkModal() {
    Keyboard.dismiss();
    setActiveTray(null);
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

  const AlignIcon =
    format.align === 'center'
      ? AlignCenter
      : format.align === 'right'
        ? AlignRight
        : AlignLeft;

  return (
    <View style={styles.root}>
      {/* 삼성 노트 스타일 서식 툴바 + 인라인 서브 트레이 */}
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
          {/* 1. 실행 취소 / 다시 실행 */}
          <View style={styles.group}>
            <ToolbarButton
              active={false}
              accessibilityLabel="실행 취소"
              onPress={() => runCommand({ type: 'undo' })}>
              <Undo2 size={15} color={theme.text} strokeWidth={2.1} />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="다시 실행"
              onPress={() => runCommand({ type: 'redo' })}>
              <Redo2 size={15} color={theme.text} strokeWidth={2.1} />
            </ToolbarButton>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          {/* 2. 체크리스트 · 글자색 · 형광펜 · 스타일(Aa) · 글자 크기 */}
          <View style={styles.group}>
            <ToolbarButton
              active={format.checklist}
              accessibilityLabel="체크리스트"
              onPress={() => runCommand({ type: 'checklist' })}>
              <CheckSquare
                size={15}
                color={format.checklist ? theme.onTint : theme.text}
                strokeWidth={2.1}
              />
            </ToolbarButton>

            <ToolbarButton
              active={activeTray === 'textColor'}
              accessibilityLabel="글자 색상"
              onPress={() => toggleTray('textColor')}>
              <View style={styles.colorIconWrap}>
                <Type
                  size={13}
                  color={activeTray === 'textColor' ? theme.onTint : theme.text}
                  strokeWidth={2.3}
                />
                <View
                  style={[
                    styles.colorBar,
                    { backgroundColor: selectedTextColor ?? theme.tint },
                  ]}
                />
              </View>
            </ToolbarButton>

            <ToolbarButton
              active={activeTray === 'highlight'}
              accessibilityLabel="글자 배경색 형광펜"
              onPress={() => toggleTray('highlight')}>
              <View style={styles.colorIconWrap}>
                <Highlighter
                  size={13}
                  color={activeTray === 'highlight' ? theme.onTint : theme.text}
                  strokeWidth={2.1}
                />
                <View
                  style={[
                    styles.colorBar,
                    { backgroundColor: selectedHighlight ?? '#FACC15' },
                  ]}
                />
              </View>
            </ToolbarButton>

            <ToolbarButton
              active={activeTray === 'style' || format.blockStyle !== 'p'}
              accessibilityLabel="텍스트 스타일"
              onPress={() => toggleTray('style')}>
              <View style={styles.dropdownBtn}>
                <ThemedText
                  type="smallBold"
                  style={{
                    fontSize: 12,
                    color:
                      activeTray === 'style' || format.blockStyle !== 'p'
                        ? theme.onTint
                        : theme.text,
                  }}>
                  Aa
                </ThemedText>
                <ChevronDown
                  size={11}
                  color={
                    activeTray === 'style' || format.blockStyle !== 'p'
                      ? theme.onTint
                      : theme.textSecondary
                  }
                />
              </View>
            </ToolbarButton>

            <ToolbarButton
              active={activeTray === 'fontSize'}
              accessibilityLabel="글자 크기"
              onPress={() => toggleTray('fontSize')}>
              <View style={styles.dropdownBtn}>
                <ThemedText
                  type="smallBold"
                  style={{
                    fontSize: 12,
                    color: activeTray === 'fontSize' ? theme.onTint : theme.text,
                  }}>
                  {format.fontSize}
                </ThemedText>
                <ChevronDown
                  size={11}
                  color={activeTray === 'fontSize' ? theme.onTint : theme.textSecondary}
                />
              </View>
            </ToolbarButton>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          {/* 3. 볼드 · 기울임 · 밑줄 · 취소선 */}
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

          {/* 4. 번호 목록 · 글머리 기호 · 정렬 · 들여쓰기/내어쓰기 · 텍스트 상자 */}
          <View style={styles.group}>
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
              active={activeTray === 'align' || format.align !== 'left'}
              accessibilityLabel="문단 정렬"
              onPress={() => toggleTray('align')}>
              <View style={styles.dropdownBtn}>
                <AlignIcon
                  size={14}
                  color={
                    activeTray === 'align' || format.align !== 'left'
                      ? theme.onTint
                      : theme.text
                  }
                  strokeWidth={2.1}
                />
                <ChevronDown
                  size={11}
                  color={
                    activeTray === 'align' || format.align !== 'left'
                      ? theme.onTint
                      : theme.textSecondary
                  }
                />
              </View>
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="들여쓰기"
              onPress={() => runCommand({ type: 'indent' })}>
              <IndentIncrease size={15} color={theme.text} strokeWidth={2.1} />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="내어쓰기"
              onPress={() => runCommand({ type: 'outdent' })}>
              <IndentDecrease size={15} color={theme.text} strokeWidth={2.1} />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="텍스트 상자 삽입"
              onPress={() => runCommand({ type: 'insertTextBox' })}>
              <TextQuote size={15} color={theme.text} strokeWidth={2.1} />
            </ToolbarButton>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          {/* 5. 링크 · 서식 지우기 */}
          <View style={styles.group}>
            <ToolbarButton active={false} accessibilityLabel="링크 추가" onPress={openLinkModal}>
              <Link2 size={15} color={linkColors.color} strokeWidth={2.2} />
            </ToolbarButton>
            <ToolbarButton
              active={false}
              accessibilityLabel="서식 지우기"
              onPress={() => {
                setSelectedTextColor(null);
                setSelectedHighlight(null);
                setActiveTray(null);
                runCommand({ type: 'clear' });
              }}>
              <RemoveFormatting size={15} color={theme.textSecondary} strokeWidth={2} />
            </ToolbarButton>
          </View>
        </ScrollView>

        {/* 인라인 서브 트레이 (키보드 유지) */}
        {activeTray === 'textColor' ? (
          <View style={[styles.subTray, { borderTopColor: theme.border }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.subTrayContent}>
              <ToolbarButton
                active={selectedTextColor === null}
                accessibilityLabel="기본 글자색"
                onPress={() => {
                  setSelectedTextColor(null);
                  runCommand({ type: 'foreColor', color: null });
                  setActiveTray(null);
                }}>
                <ThemedText
                  type="smallBold"
                  style={{
                    fontSize: 11,
                    color: selectedTextColor === null ? theme.onTint : theme.text,
                  }}>
                  기본
                </ThemedText>
              </ToolbarButton>
              {NOTE_TEXT_COLORS.map((c) => {
                const picked = selectedTextColor === c.hex;
                return (
                  <Pressable
                    key={c.key}
                    accessibilityRole="button"
                    accessibilityLabel={`글자색 ${c.label}`}
                    onPress={() => {
                      setSelectedTextColor(c.hex);
                      runCommand({ type: 'foreColor', color: c.hex });
                      setActiveTray(null);
                    }}
                    style={[
                      styles.colorDotBtn,
                      {
                        backgroundColor: c.hex,
                        borderColor: picked ? theme.text : 'transparent',
                      },
                    ]}
                  />
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTray === 'highlight' ? (
          <View style={[styles.subTray, { borderTopColor: theme.border }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.subTrayContent}>
              <ToolbarButton
                active={selectedHighlight === null}
                accessibilityLabel="형광펜 없음"
                onPress={() => {
                  setSelectedHighlight(null);
                  runCommand({ type: 'hiliteColor', color: null });
                  setActiveTray(null);
                }}>
                <ThemedText
                  type="smallBold"
                  style={{
                    fontSize: 11,
                    color: selectedHighlight === null ? theme.onTint : theme.text,
                  }}>
                  없음
                </ThemedText>
              </ToolbarButton>
              {NOTE_HIGHLIGHT_COLORS.map((c) => {
                const picked = selectedHighlight === c.swatch;
                return (
                  <Pressable
                    key={c.key}
                    accessibilityRole="button"
                    accessibilityLabel={`형광펜 ${c.label}`}
                    onPress={() => {
                      setSelectedHighlight(c.swatch);
                      runCommand({ type: 'hiliteColor', color: c.bg });
                      setActiveTray(null);
                    }}
                    style={[
                      styles.colorDotBtn,
                      {
                        backgroundColor: c.swatch,
                        borderColor: picked ? theme.text : 'transparent',
                      },
                    ]}
                  />
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTray === 'style' ? (
          <View style={[styles.subTray, { borderTopColor: theme.border }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.subTrayContent}>
              {BLOCK_STYLE_OPTIONS.map((opt) => {
                const active = format.blockStyle === opt.value;
                return (
                  <ToolbarButton
                    key={opt.value}
                    active={active}
                    accessibilityLabel={`스타일 ${opt.label}`}
                    onPress={() => {
                      runCommand({ type: 'blockStyle', style: opt.value });
                      setActiveTray(null);
                    }}>
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 12,
                        color: active ? theme.onTint : theme.text,
                      }}>
                      {opt.label}
                    </ThemedText>
                  </ToolbarButton>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTray === 'fontSize' ? (
          <View style={[styles.subTray, { borderTopColor: theme.border }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.subTrayContent}>
              {NOTE_FONT_SIZES.map((size) => {
                const active = format.fontSize === size.px;
                return (
                  <ToolbarButton
                    key={size.key}
                    active={active}
                    accessibilityLabel={`글자 크기 ${size.label}`}
                    onPress={() => {
                      runCommand({ type: 'fontSize', px: size.px });
                      setActiveTray(null);
                    }}>
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 12,
                        color: active ? theme.onTint : theme.text,
                      }}>
                      {size.label}
                    </ThemedText>
                  </ToolbarButton>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {activeTray === 'align' ? (
          <View style={[styles.subTray, { borderTopColor: theme.border }]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              contentContainerStyle={styles.subTrayContent}>
              {ALIGN_OPTIONS.map((opt) => {
                const active = format.align === opt.value;
                return (
                  <ToolbarButton
                    key={opt.value}
                    active={active}
                    accessibilityLabel={`${opt.label} 정렬`}
                    onPress={() => {
                      runCommand({ type: 'align', align: opt.value });
                      setActiveTray(null);
                    }}>
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 12,
                        color: active ? theme.onTint : theme.text,
                      }}>
                      {opt.label}
                    </ThemedText>
                  </ToolbarButton>
                );
              })}
            </ScrollView>
          </View>
        ) : null}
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
            onClick={(e: {
              target: HTMLElement | null;
              clientX: number;
              preventDefault: () => void;
            }) => {
              const anchor = e.target?.closest?.('a[href]') as HTMLAnchorElement | null;
              if (anchor) {
                e.preventDefault();
                const href = anchor.getAttribute('href');
                if (href) openExternalLink(href);
                return;
              }
              const checkLi = e.target?.closest?.(
                'ul[data-checklist="true"] > li',
              ) as HTMLLIElement | null;
              if (checkLi) {
                const rect = checkLi.getBoundingClientRect();
                if (e.clientX <= rect.left + 28) {
                  e.preventDefault();
                  const next = checkLi.getAttribute('data-checked') === 'true' ? 'false' : 'true';
                  checkLi.setAttribute('data-checked', next);
                  const el = webDivRef.current;
                  if (el) onChangeRef.current(fromEditorHtml(el.innerHTML));
                  readWebFormatState();
                }
              }
            }}
            onKeyDown={(e: { key: string }) => {
              if (e.key === 'Enter') {
                const sel = window.getSelection();
                const node =
                  sel?.anchorNode?.nodeType === 3
                    ? sel.anchorNode.parentElement
                    : (sel?.anchorNode as HTMLElement | null);
                const checkLi = node?.closest?.('ul[data-checklist="true"] > li');
                if (checkLi) {
                  setTimeout(() => {
                    const s2 = window.getSelection();
                    const n2 =
                      s2?.anchorNode?.nodeType === 3
                        ? s2.anchorNode.parentElement
                        : (s2?.anchorNode as HTMLElement | null);
                    const newLi = n2?.closest?.('ul[data-checklist="true"] > li');
                    if (newLi && newLi !== checkLi) {
                      newLi.setAttribute('data-checked', 'false');
                      const el = webDivRef.current;
                      if (el) onChangeRef.current(fromEditorHtml(el.innerHTML));
                    }
                  }, 0);
                }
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
              const sel = ensureWebSelection(el);
              if (!sel) return;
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
            originWhitelist={['about:blank']}
            source={{ html: webViewSourceHtml }}
            onMessage={handleWebViewMessage}
            onShouldStartLoadWithRequest={(req) => {
              if (req.url === 'about:blank' || req.url.startsWith('about:blank#')) {
                return true;
              }
              if (/^https?:\/\//i.test(req.url)) {
                openExternalLink(req.url);
                return false;
              }
              return false;
            }}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            javaScriptCanOpenWindowsAutomatically={false}
            domStorageEnabled={false}
            mixedContentMode="never"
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

      {/* 링크 추가 팝업 (ThemedModal 통일 디자인) */}
      <ThemedModal
        visible={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        maxWidth={400}
        dismissOnBackdrop>
        <ModalHeader title="링크 추가" onClose={() => setLinkModalOpen(false)} />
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
          <Button label="취소" variant="secondary" onPress={() => setLinkModalOpen(false)} />
          <Button label="추가" onPress={submitLink} />
        </View>
      </ThemedModal>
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
    overflow: 'hidden',
  },
  toolbarWrapGlass: {
    borderRadius: 18,
  },
  toolbarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    gap: 5,
  },
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  divider: {
    width: 1,
    height: 18,
    marginHorizontal: 2,
  },
  toolBtn: {
    minWidth: 32,
    height: 30,
    paddingHorizontal: 7,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  colorBar: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
  },
  dropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  subTray: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 5,
    paddingTop: 6,
    paddingBottom: 2,
  },
  subTrayContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.two,
    gap: 8,
  },
  colorDotBtn: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    borderWidth: 2,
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
