/**
 * 색상 태그에 쓰는 색.
 * 데이터베이스에는 색 이름('red' 등)만 저장하고, 실제 색은 여기서 밝은/어두운 화면에 맞게 고른다.
 * (색 이름을 늘리려면 supabase 의 tags.color 제한도 함께 바꿔야 한다.)
 */

export const TAG_COLORS = {
  red: { label: '빨강', light: '#E03131', dark: '#FF6B6B' },
  orange: { label: '주황', light: '#E8590C', dark: '#FF922B' },
  yellow: { label: '노랑', light: '#E0A800', dark: '#FFD43B' },
  green: { label: '초록', light: '#2F9E44', dark: '#69DB7C' },
  teal: { label: '청록', light: '#0C8599', dark: '#3BC9DB' },
  blue: { label: '파랑', light: '#1C7ED6', dark: '#4DABF7' },
  indigo: { label: '남색', light: '#4263EB', dark: '#91A7FF' },
  purple: { label: '보라', light: '#9C36B5', dark: '#DA77F2' },
  pink: { label: '분홍', light: '#D6336C', dark: '#F783AC' },
  gray: { label: '회색', light: '#868E96', dark: '#ADB5BD' },
} as const;

export type TagColor = keyof typeof TAG_COLORS;

export const TAG_COLOR_KEYS = Object.keys(TAG_COLORS) as TagColor[];

export const MAX_TAG_NAME = 30;

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

function isTagColor(value: string): value is TagColor {
  return value in TAG_COLORS;
}

export function isHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value);
}

export function clampRgbChannel(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampRgbChannel(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = isHexColor(hex) ? hex.slice(1) : '1C7ED6';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

/** HSV (h: 0~360, s: 0~1, v: 0~1) → RGB (0~255) */
export function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hh < 60) [r1, g1, b1] = [c, x, 0];
  else if (hh < 120) [r1, g1, b1] = [x, c, 0];
  else if (hh < 180) [r1, g1, b1] = [0, c, x];
  else if (hh < 240) [r1, g1, b1] = [0, x, c];
  else if (hh < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return {
    r: clampRgbChannel((r1 + m) * 255),
    g: clampRgbChannel((g1 + m) * 255),
    b: clampRgbChannel((b1 + m) * 255),
  };
}

/** RGB (0~255) → HSV (h: 0~360, s: 0~1, v: 0~1) */
export function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = clampRgbChannel(r) / 255;
  const gn = clampRgbChannel(g) / 255;
  const bn = clampRgbChannel(b) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = 60 * (((gn - bn) / d) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / d + 2);
    else h = 60 * ((rn - gn) / d + 4);
  }
  if (h < 0) h += 360;
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

/** sRGB 상대 휘도(WCAG 2.1, 0 = 순흑 ~ 1 = 순백) */
export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const toLinear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * 어두운/밝은 표면 위에서 커스텀 RGB 색상이 배경에 묻히지 않도록
 * 원본 색조(Hue)는 유지하면서 명도만 최소 가시 범위로 보정한다.
 * (DB 저장 원본값은 건드리지 않고 화면 표시 시에만 사용한다.)
 */
export function ensureVisibleColor(hex: string, surface: 'light' | 'dark'): string {
  if (!isHexColor(hex)) return hex;
  const normalized = hex.toUpperCase();
  const lum = relativeLuminance(normalized);

  if (surface === 'dark' && lum < 0.14) {
    const { r, g, b } = hexToRgb(normalized);
    const { h, s, v } = rgbToHsv(r, g, b);
    const nextV = Math.max(v, 0.56);
    const nextS = s > 0.75 ? 0.72 : s;
    const lifted = hsvToRgb(h, nextS, nextV);
    return rgbToHex(lifted.r, lifted.g, lifted.b);
  }

  if (surface === 'light' && lum > 0.72) {
    const { r, g, b } = hexToRgb(normalized);
    const { h, s, v } = rgbToHsv(r, g, b);
    const nextV = Math.min(v, 0.58);
    const nextS = s > 0.08 ? Math.min(1, Math.max(s, 0.45)) : s;
    const darkened = hsvToRgb(h, nextS, nextV);
    return rgbToHex(darkened.r, darkened.g, darkened.b);
  }

  return normalized;
}

/** 배경색 위에 올릴 때 가장 읽기 쉬운 글자색을 돌려준다. */
export function contrastTextColor(hex: string): '#FFFFFF' | '#111318' {
  if (!isHexColor(hex)) return '#FFFFFF';
  return relativeLuminance(hex) > 0.45 ? '#111318' : '#FFFFFF';
}

/** 도트·색상 점이 배경과 겹쳐도 윤곽이 또렷하게 보이도록 두르는 미세 테두리색 */
export function dotBorderColor(surface: 'light' | 'dark'): string {
  return surface === 'dark' ? 'rgba(255, 255, 255, 0.30)' : 'rgba(15, 23, 42, 0.22)';
}

/** 색 이름 또는 #RRGGBB 값을 지금 화면 모드에 맞는 실제 색으로 바꾼다. 모르는 이름이면 회색 */
export function tagColorValue(color: string, scheme: 'light' | 'dark'): string {
  if (isHexColor(color)) return ensureVisibleColor(color, scheme);
  return TAG_COLORS[isTagColor(color) ? color : 'gray'][scheme];
}

/** 태그 색을 옅게 깐 배경색 (#RRGGBB 뒤에 투명도를 붙인다) */
export function tagSoftBackground(hex: string, scheme: 'light' | 'dark'): string {
  return `${hex}${scheme === 'dark' ? '33' : '1F'}`;
}
