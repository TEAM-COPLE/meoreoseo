import AsyncStorage from '@react-native-async-storage/async-storage';

import type { WeatherKind } from '@/components/weather-backdrop';
import type { WidgetColorScheme, WidgetPalette, WidgetThemeProps } from '@/widgets/types';

export type WidgetBackgroundMode = 'dark' | 'light' | 'system' | 'weather';
export type WidgetTextColorMode = 'auto' | 'white' | 'black';

export type WidgetDesignSettings = {
  backgroundMode: WidgetBackgroundMode;
  /** 0 (불투명) ~ 100 (완전 투명) */
  transparency: number;
  textColorMode: WidgetTextColorMode;
};

export const DEFAULT_WIDGET_DESIGN_SETTINGS: WidgetDesignSettings = {
  backgroundMode: 'system',
  transparency: 0,
  textColorMode: 'auto',
};

const STORAGE_KEY = 'meoreoseo:widget-design-settings:v1';

let currentSettings: WidgetDesignSettings = DEFAULT_WIDGET_DESIGN_SETTINGS;
let hydrated = false;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

export function clampTransparency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeSettings(raw: unknown): WidgetDesignSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_WIDGET_DESIGN_SETTINGS;
  const obj = raw as Record<string, unknown>;
  const bg = obj.backgroundMode;
  const backgroundMode: WidgetBackgroundMode =
    bg === 'dark' || bg === 'light' || bg === 'system' || bg === 'weather'
      ? bg
      : DEFAULT_WIDGET_DESIGN_SETTINGS.backgroundMode;
  const tc = obj.textColorMode;
  const textColorMode: WidgetTextColorMode =
    tc === 'auto' || tc === 'white' || tc === 'black'
      ? tc
      : DEFAULT_WIDGET_DESIGN_SETTINGS.textColorMode;
  const transparency =
    typeof obj.transparency === 'number'
      ? clampTransparency(obj.transparency)
      : DEFAULT_WIDGET_DESIGN_SETTINGS.transparency;
  return { backgroundMode, transparency, textColorMode };
}

export function getWidgetDesignSettingsSnapshot(): WidgetDesignSettings {
  return currentSettings;
}

export function subscribeWidgetDesignSettings(listener: () => void): () => void {
  listeners.add(listener);
  if (!hydrated) {
    void hydrateWidgetDesignSettings();
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function hydrateWidgetDesignSettings(): Promise<WidgetDesignSettings> {
  if (hydrated) return currentSettings;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const next = normalizeSettings(JSON.parse(raw));
      if (
        next.backgroundMode !== currentSettings.backgroundMode ||
        next.transparency !== currentSettings.transparency ||
        next.textColorMode !== currentSettings.textColorMode
      ) {
        currentSettings = next;
        notify();
      }
    }
  } catch {
    // 저장소 읽기 실패 시 기본값 유지
  }
  return currentSettings;
}

export async function saveWidgetDesignSettings(
  next: WidgetDesignSettings,
): Promise<WidgetDesignSettings> {
  const normalized = normalizeSettings(next);
  currentSettings = normalized;
  hydrated = true;
  notify();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // 무시
  }
  return normalized;
}

/** 6자리 HEX(#RRGGBB)와 0~1 투명도를 Android Glance · iOS SwiftUI · CSS 공용 #RRGGBBAA 로 변환한다. */
export function hexWithAlpha(hex6: string, alpha01: number): string {
  const clean = hex6.replace(/^#/, '').slice(0, 6).padEnd(6, '0').toUpperCase();
  const clamped = Math.max(0, Math.min(1, alpha01));
  const byte = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `#${clean}${byte}`;
}

const WEATHER_WIDGET_BG: Record<WeatherKind, string> = {
  'clear-day': '#387BF6',
  'clear-night': '#1E2556',
  cloudy: '#4C5A6E',
  rain: '#21537F',
  snow: '#4479A8',
  storm: '#3B2869',
};

export function resolveWidgetPalette(
  settings: WidgetDesignSettings,
  scheme: WidgetColorScheme,
  weatherKind: WeatherKind = 'clear-day',
): WidgetPalette {
  const t = clampTransparency(settings.transparency) / 100;
  const bgAlpha = 1 - t;

  const bgKind: 'dark' | 'light' | 'weather' =
    settings.backgroundMode === 'system' ? scheme : settings.backgroundMode;

  const useDarkText =
    settings.textColorMode === 'black'
      ? true
      : settings.textColorMode === 'white'
        ? false
        : bgKind === 'light';

  let bg: string;
  let surface: string;
  let tintSoft: string;

  if (bgKind === 'weather') {
    const baseHex = WEATHER_WIDGET_BG[weatherKind] ?? WEATHER_WIDGET_BG['clear-day'];
    bg = hexWithAlpha(baseHex, bgAlpha);
    const glassBase = useDarkText ? '#09090B' : '#FFFFFF';
    surface = hexWithAlpha(glassBase, Math.max(0.12, 0.18 * (1 - t * 0.3)));
    tintSoft = hexWithAlpha(glassBase, Math.max(0.16, 0.24 * (1 - t * 0.25)));
  } else if (bgKind === 'dark') {
    bg = hexWithAlpha('#0A0A0B', bgAlpha);
    if (useDarkText && t >= 0.65) {
      surface = hexWithAlpha('#09090B', Math.max(0.08, (1 - t) * 0.45));
      tintSoft = hexWithAlpha('#09090B', Math.max(0.12, (1 - t) * 0.55));
    } else {
      surface = hexWithAlpha('#18181D', Math.max(0.16, 1 - t * 0.84));
      tintSoft = hexWithAlpha('#27272E', Math.max(0.2, 1 - t * 0.8));
    }
  } else {
    bg = hexWithAlpha('#FFFFFF', bgAlpha);
    if (!useDarkText && t >= 0.65) {
      surface = hexWithAlpha('#FFFFFF', Math.max(0.14, (1 - t) * 0.6));
      tintSoft = hexWithAlpha('#FFFFFF', Math.max(0.2, (1 - t) * 0.7));
    } else {
      surface = hexWithAlpha('#F4F4F5', Math.max(0.18, 1 - t * 0.82));
      tintSoft = hexWithAlpha('#E4E4E7', Math.max(0.22, 1 - t * 0.78));
    }
  }

  if (useDarkText) {
    return {
      bg,
      surface,
      headerBg: '#00000000',
      checkEmpty: hexWithAlpha('#09090B', 0.14),
      text: '#09090B',
      textSecondary: t >= 0.45 ? '#27272A' : '#52525B',
      tint: '#18181B',
      tintSoft,
      onTint: '#FFFFFF',
      success: '#0E9F6E',
      warm: '#D97706',
      danger: '#DC263F',
      dangerSoft: hexWithAlpha('#FEE2E2', Math.max(0.35, 1 - t * 0.55)),
    };
  }

  return {
    bg,
    surface,
    headerBg: '#00000000',
    checkEmpty: hexWithAlpha('#FFFFFF', 0.2),
    text: '#FFFFFF',
    textSecondary: bgKind === 'weather' || t >= 0.45 ? '#E4E8F5' : '#A1A1AA',
    tint: '#F4F4F5',
    tintSoft,
    onTint: '#09090B',
    success: '#4ADE80',
    warm: '#FCD34D',
    danger: '#FF7B89',
    dangerSoft: hexWithAlpha('#3B151B', Math.max(0.4, 1 - t * 0.45)),
  };
}

export function resolveWidgetThemeProps(
  settings: WidgetDesignSettings,
  weatherKind: WeatherKind = 'clear-day',
): WidgetThemeProps {
  const themeDark = resolveWidgetPalette(settings, 'dark', weatherKind);
  const themeLight = resolveWidgetPalette(settings, 'light', weatherKind);
  return {
    useSystemTheme: settings.backgroundMode === 'system',
    themeDark,
    themeLight,
  };
}
