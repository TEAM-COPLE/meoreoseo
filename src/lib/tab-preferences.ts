import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

export type CustomizableTabPath = '/todos' | '/calendar' | '/study' | '/notes' | '/workouts';

export const CUSTOMIZABLE_TABS: readonly {
  path: CustomizableTabPath;
  label: string;
}[] = [
  { path: '/todos', label: '할 일' },
  { path: '/calendar', label: '일정' },
  { path: '/study', label: '공부' },
  { path: '/notes', label: '메모' },
  { path: '/workouts', label: '운동' },
];

const STORAGE_KEY = 'meoreoseo:hidden_tabs_v1';

const listeners = new Set<(hidden: ReadonlySet<CustomizableTabPath>) => void>();
let cachedHidden: ReadonlySet<CustomizableTabPath> = new Set();
let loaded = false;

function parseHidden(raw: string | null): ReadonlySet<CustomizableTabPath> {
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return new Set();
    const valid = new Set<CustomizableTabPath>(CUSTOMIZABLE_TABS.map((t) => t.path));
    const result = new Set<CustomizableTabPath>();
    for (const item of arr) {
      if (typeof item === 'string' && valid.has(item as CustomizableTabPath)) {
        result.add(item as CustomizableTabPath);
      }
    }
    // 최소 1개의 보조 탭은 항상 남겨둔다 (오늘 + 최소 1개 = 총 2개 이상).
    if (result.size >= CUSTOMIZABLE_TABS.length) {
      result.delete('/todos');
    }
    return result;
  } catch {
    return new Set();
  }
}

export function useTabPreferences() {
  const [hiddenTabs, setHiddenTabs] = useState<ReadonlySet<CustomizableTabPath>>(cachedHidden);

  useEffect(() => {
    listeners.add(setHiddenTabs);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem(STORAGE_KEY)
        .then((raw) => {
          cachedHidden = parseHidden(raw);
          listeners.forEach((fn) => fn(cachedHidden));
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(setHiddenTabs);
    };
  }, []);

  const toggleTabVisible = useCallback((path: CustomizableTabPath) => {
    const next = new Set(cachedHidden);
    if (next.has(path)) {
      next.delete(path);
    } else {
      // 오늘 탭 외 최소 1개 탭은 표시되도록 유지한다.
      if (next.size >= CUSTOMIZABLE_TABS.length - 1) return;
      next.add(path);
    }
    cachedHidden = next;
    listeners.forEach((fn) => fn(next));
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next))).catch(() => {});
  }, []);

  const resetTabs = useCallback(() => {
    const next = new Set<CustomizableTabPath>();
    cachedHidden = next;
    listeners.forEach((fn) => fn(next));
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
  }, []);

  return { hiddenTabs, toggleTabVisible, resetTabs };
}
