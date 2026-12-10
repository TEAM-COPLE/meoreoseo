import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { Appearance, Platform, useColorScheme as useSystemColorScheme } from 'react-native';

import { Colors, GlassColors, type ThemePalette } from '@/constants/theme';

/** 사용자가 고를 수 있는 화면 모드. system 은 기기 설정을 따른다. */
export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedColorScheme = 'light' | 'dark';
/** 사용자가 고를 수 있는 화면 디자인 스타일. */
export type ThemeDesign = 'default' | 'glass';

const STORAGE_KEY = 'meoreoseo:theme-mode';
const DESIGN_STORAGE_KEY = 'meoreoseo:theme-design';

type ThemeModeContextValue = {
  mode: ThemeMode;
  resolvedScheme: ResolvedColorScheme;
  setMode: (next: ThemeMode) => void;
  toggleScheme: () => void;
  design: ThemeDesign;
  isGlass: boolean;
  setDesign: (next: ThemeDesign) => void;
  toggleDesign: () => void;
};

const ThemeModeContext = createContext<ThemeModeContextValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isThemeDesign(value: string | null): value is ThemeDesign {
  return value === 'default' || value === 'glass';
}

export function ThemeModeProvider({ children }: PropsWithChildren) {
  const systemScheme = useSystemColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [design, setDesignState] = useState<ThemeDesign>('default');

  useEffect(() => {
    AsyncStorage.multiGet([STORAGE_KEY, DESIGN_STORAGE_KEY])
      .then((entries) => {
        const savedMode = entries[0]?.[1] ?? null;
        const savedDesign = entries[1]?.[1] ?? null;
        if (isThemeMode(savedMode)) setModeState(savedMode);
        if (isThemeDesign(savedDesign)) setDesignState(savedDesign);
      })
      .catch(() => {});
  }, []);

  const resolvedScheme: ResolvedColorScheme =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const isGlass = design === 'glass';

  useEffect(() => {
    const palette = isGlass ? GlassColors[resolvedScheme] : Colors[resolvedScheme];
    const background = palette.background;
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        document.documentElement.style.colorScheme = resolvedScheme;
        document.documentElement.dataset.themeDesign = design;
        document.body.style.backgroundColor = background;
      }
      return;
    }
    try {
      Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
    } catch {}
    SystemUI.setBackgroundColorAsync(background).catch(() => {});
  }, [design, isGlass, mode, resolvedScheme]);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  const toggleScheme = useCallback(() => {
    setMode(resolvedScheme === 'dark' ? 'light' : 'dark');
  }, [resolvedScheme, setMode]);

  const setDesign = useCallback((next: ThemeDesign) => {
    setDesignState(next);
    AsyncStorage.setItem(DESIGN_STORAGE_KEY, next).catch(() => {});
  }, []);

  const toggleDesign = useCallback(() => {
    setDesign(design === 'glass' ? 'default' : 'glass');
  }, [design, setDesign]);

  const value = useMemo<ThemeModeContextValue>(
    () => ({
      mode,
      resolvedScheme,
      setMode,
      toggleScheme,
      design,
      isGlass,
      setDesign,
      toggleDesign,
    }),
    [mode, resolvedScheme, setMode, toggleScheme, design, isGlass, setDesign, toggleDesign],
  );

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

/** 지금 적용된 밝은/어두운 화면 모드('light' | 'dark')를 돌려준다. */
export function useColorScheme(): ResolvedColorScheme {
  const ctx = useContext(ThemeModeContext);
  const systemScheme = useSystemColorScheme();
  if (ctx) return ctx.resolvedScheme;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

/** 화면 모드 설정(기기 설정 / 라이트 / 다크)과 디자인 스타일(기본 / 글래스모피즘)을 읽고 바꾸는 훅. */
export function useThemeMode(): ThemeModeContextValue {
  const ctx = useContext(ThemeModeContext);
  const systemScheme = useSystemColorScheme();
  if (ctx) return ctx;
  const resolvedScheme: ResolvedColorScheme = systemScheme === 'dark' ? 'dark' : 'light';
  return {
    mode: 'system',
    resolvedScheme,
    setMode: () => {},
    toggleScheme: () => {},
    design: 'default',
    isGlass: false,
    setDesign: () => {},
    toggleDesign: () => {},
  };
}

/** 지금 화면 모드와 디자인 스타일에 맞는 색상표를 돌려준다. */
export function useTheme(): ThemePalette {
  const ctx = useContext(ThemeModeContext);
  const scheme = useColorScheme();
  if (ctx?.isGlass) {
    return GlassColors[scheme];
  }
  return Colors[scheme];
}
