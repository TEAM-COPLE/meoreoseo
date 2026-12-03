import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { WidgetColorScheme } from '@/widgets/types';

export type WidgetThemeMode = 'app' | 'dark' | 'light';

const STORAGE_KEY = 'meoreoseo:widget-theme';

let currentMode: WidgetThemeMode = 'app';
let loaded = false;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

async function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === 'app' || raw === 'dark' || raw === 'light') {
      currentMode = raw;
      notify();
    }
  } catch {
    // 저장소 읽기 실패 시 기본값('app') 유지
  }
}

export async function setWidgetThemeMode(next: WidgetThemeMode): Promise<void> {
  currentMode = next;
  loaded = true;
  notify();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 무시
  }
}

export function resolveWidgetColorScheme(
  widgetMode: WidgetThemeMode,
  appScheme: WidgetColorScheme,
): WidgetColorScheme {
  if (widgetMode === 'dark') return 'dark';
  if (widgetMode === 'light') return 'light';
  return appScheme;
}

/** 위젯 전용 다크/라이트/앱 테마 설정 훅 */
export function useWidgetTheme(appScheme: WidgetColorScheme) {
  const [, setTick] = useState(0);

  useEffect(() => {
    void ensureLoaded();
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const setMode = useCallback((next: WidgetThemeMode) => {
    void setWidgetThemeMode(next);
  }, []);

  return {
    mode: currentMode,
    resolvedScheme: resolveWidgetColorScheme(currentMode, appScheme),
    setMode,
  };
}
