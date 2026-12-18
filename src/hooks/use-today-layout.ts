import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { Platform } from 'react-native';

import { useAuth } from '@/lib/auth';

export type TodaySectionId =
  | 'weather'
  | 'routines'
  | 'todos'
  | 'events'
  | 'study'
  | 'habits'
  | 'news';

export const DEFAULT_TODAY_ORDER: readonly TodaySectionId[] = [
  'weather',
  'routines',
  'todos',
  'events',
  'study',
  'habits',
  'news',
];

/** 웹 데스크톱 기본 순서: 좌측(할 일·일정·하루 루틴 4×1) + 우측(날씨 2×3) · 하단(공부 타이머 3×1 + 습관 3×1) */
export const DEFAULT_WEB_TODAY_ORDER: readonly TodaySectionId[] = [
  'todos',
  'weather',
  'events',
  'routines',
  'study',
  'habits',
  'news',
];

const INITIAL_ORDER: readonly TodaySectionId[] =
  Platform.OS === 'web' ? DEFAULT_WEB_TODAY_ORDER : DEFAULT_TODAY_ORDER;

export const TODAY_SECTION_LABELS: Record<TodaySectionId, string> = {
  weather: '날씨',
  routines: '하루 루틴',
  todos: '할 일',
  events: '일정',
  study: '공부 타이머',
  habits: '습관',
  news: '오늘의 뉴스',
};

export type TodayGridSize = {
  /** 6열 그리드 기준 가로 칸 수 (2~6) */
  colSpan: number;
  /** 세로 행 수 (1~4) */
  rowSpan: number;
};

export const WEB_GRID_COLS = 6;
export const MIN_COL_SPAN = 2;
export const MAX_COL_SPAN = WEB_GRID_COLS;
export const MIN_ROW_SPAN = 1;
export const MAX_ROW_SPAN = 4;
const WEB_GRID_VERSION = 6;

export const DEFAULT_WEB_GRID: Record<TodaySectionId, TodayGridSize> = {
  todos: { colSpan: 4, rowSpan: 1 },
  weather: { colSpan: 2, rowSpan: 3 },
  events: { colSpan: 4, rowSpan: 1 },
  routines: { colSpan: 4, rowSpan: 1 },
  study: { colSpan: 3, rowSpan: 1 },
  habits: { colSpan: 3, rowSpan: 1 },
  news: { colSpan: 6, rowSpan: 1 },
};

type TodayLayoutState = {
  order: TodaySectionId[];
  hidden: TodaySectionId[];
  collapsed: TodaySectionId[];
  webGrid: Record<TodaySectionId, TodayGridSize>;
  gridVersion: number;
};

const DEFAULT_STATE: TodayLayoutState = {
  order: [...INITIAL_ORDER],
  hidden: [],
  collapsed: [],
  webGrid: { ...DEFAULT_WEB_GRID },
  gridVersion: WEB_GRID_VERSION,
};

const KEY_PREFIX = 'meoreoseo:today-layout:';
const QUERY_KEY = ['today-layout'] as const;

function storageKey(userId: string | null) {
  return `${KEY_PREFIX}${userId ?? 'anon'}`;
}

function isSectionId(value: unknown): value is TodaySectionId {
  return (
    value === 'weather' ||
    value === 'routines' ||
    value === 'todos' ||
    value === 'events' ||
    value === 'study' ||
    value === 'habits' ||
    value === 'news'
  );
}

function clampSpan(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function normalizeWebGrid(raw: unknown): Record<TodaySectionId, TodayGridSize> {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, Partial<TodayGridSize>>) : {};
  const result = {} as Record<TodaySectionId, TodayGridSize>;
  for (const id of DEFAULT_TODAY_ORDER) {
    const def = DEFAULT_WEB_GRID[id];
    const entry = src[id];
    result[id] = {
      colSpan: clampSpan(entry?.colSpan, MIN_COL_SPAN, MAX_COL_SPAN, def.colSpan),
      rowSpan: clampSpan(entry?.rowSpan, MIN_ROW_SPAN, MAX_ROW_SPAN, def.rowSpan),
    };
  }
  return result;
}

function normalizeState(raw: unknown): TodayLayoutState {
  if (!raw || typeof raw !== 'object') return DEFAULT_STATE;
  const obj = raw as Partial<TodayLayoutState>;
  const validOrder = Array.isArray(obj.order) ? obj.order.filter(isSectionId) : [];
  // 새로 생긴 상자(예: 하루 루틴)는 저장된 순서에 없으므로, 기본 순서에서의 자리에 끼워 넣는다.
  const mergedOrder = [...validOrder];
  INITIAL_ORDER.forEach((id, defaultIndex) => {
    if (!mergedOrder.includes(id)) {
      mergedOrder.splice(Math.min(defaultIndex, mergedOrder.length), 0, id);
    }
  });
  const hidden = Array.isArray(obj.hidden) ? obj.hidden.filter(isSectionId) : [];
  const collapsed = Array.isArray(obj.collapsed) ? obj.collapsed.filter(isSectionId) : [];
  const isCurrentGrid = obj.gridVersion === WEB_GRID_VERSION;
  const webGrid = isCurrentGrid ? normalizeWebGrid(obj.webGrid) : { ...DEFAULT_WEB_GRID };
  const order =
    Platform.OS === 'web' && !isCurrentGrid ? [...DEFAULT_WEB_TODAY_ORDER] : mergedOrder;
  return { order, hidden, collapsed, webGrid, gridVersion: WEB_GRID_VERSION };
}

/**
 * 오늘 화면의 카드 순서·숨김·접힘 상태를 기기에 저장하는 훅.
 */
export function useTodayLayout() {
  const { userId } = useAuth();
  const client = useQueryClient();

  const query = useQuery({
    queryKey: [...QUERY_KEY, userId],
    enabled: userId !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async (): Promise<TodayLayoutState> => {
      if (!userId) return DEFAULT_STATE;
      try {
        const raw = await AsyncStorage.getItem(storageKey(userId));
        return raw ? normalizeState(JSON.parse(raw)) : DEFAULT_STATE;
      } catch {
        return DEFAULT_STATE;
      }
    },
  });

  const layout = query.data ?? DEFAULT_STATE;

  const update = useCallback(
    (updater: (prev: TodayLayoutState) => TodayLayoutState) => {
      const cacheKey = [...QUERY_KEY, userId];
      const current = client.getQueryData<TodayLayoutState>(cacheKey) ?? DEFAULT_STATE;
      const next = updater(current);
      client.setQueryData<TodayLayoutState>(cacheKey, next);
      AsyncStorage.setItem(storageKey(userId), JSON.stringify(next)).catch(() => {});
    },
    [client, userId],
  );

  const moveSection = useCallback(
    (id: TodaySectionId, direction: -1 | 1) => {
      update((prev) => {
        const idx = prev.order.indexOf(id);
        const nextIdx = idx + direction;
        if (idx < 0 || nextIdx < 0 || nextIdx >= prev.order.length) return prev;
        const nextOrder = [...prev.order];
        [nextOrder[idx], nextOrder[nextIdx]] = [nextOrder[nextIdx], nextOrder[idx]];
        return { ...prev, order: nextOrder };
      });
    },
    [update],
  );

  /** 끌어서 옮긴 결과처럼, 새 순서를 통째로 저장한다. */
  const setOrder = useCallback(
    (next: TodaySectionId[]) => {
      update((prev) => ({ ...prev, order: normalizeState({ ...prev, order: next }).order }));
    },
    [update],
  );

  const toggleHidden = useCallback(
    (id: TodaySectionId) => {
      update((prev) => ({
        ...prev,
        hidden: prev.hidden.includes(id)
          ? prev.hidden.filter((item) => item !== id)
          : [...prev.hidden, id],
      }));
    },
    [update],
  );

  const toggleCollapsed = useCallback(
    (id: TodaySectionId) => {
      update((prev) => ({
        ...prev,
        collapsed: prev.collapsed.includes(id)
          ? prev.collapsed.filter((item) => item !== id)
          : [...prev.collapsed, id],
      }));
    },
    [update],
  );

  const setGridSize = useCallback(
    (id: TodaySectionId, patch: Partial<TodayGridSize>) => {
      update((prev) => {
        const cur = prev.webGrid[id] ?? DEFAULT_WEB_GRID[id];
        return {
          ...prev,
          webGrid: {
            ...prev.webGrid,
            [id]: {
              colSpan: clampSpan(
                patch.colSpan ?? cur.colSpan,
                MIN_COL_SPAN,
                MAX_COL_SPAN,
                cur.colSpan,
              ),
              rowSpan: clampSpan(
                patch.rowSpan ?? cur.rowSpan,
                MIN_ROW_SPAN,
                MAX_ROW_SPAN,
                cur.rowSpan,
              ),
            },
          },
        };
      });
    },
    [update],
  );

  const resetLayout = useCallback(() => {
    update(() => DEFAULT_STATE);
  }, [update]);

  return {
    order: layout.order,
    hidden: layout.hidden,
    collapsed: layout.collapsed,
    webGrid: layout.webGrid,
    moveSection,
    setOrder,
    toggleHidden,
    toggleCollapsed,
    setGridSize,
    resetLayout,
  };
}
