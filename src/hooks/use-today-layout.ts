import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useAuth } from '@/lib/auth';

export type TodaySectionId =
  | 'weather'
  | 'timetable'
  | 'exams'
  | 'routines'
  | 'todos'
  | 'events'
  | 'study'
  | 'habits'
  | 'workouts'
  | 'news';

export const DEFAULT_TODAY_ORDER: readonly TodaySectionId[] = [
  'weather',
  'timetable',
  'exams',
  'routines',
  'todos',
  'events',
  'study',
  'habits',
  'workouts',
  'news',
];

export const TODAY_SECTION_LABELS: Record<TodaySectionId, string> = {
  weather: '날씨',
  timetable: '시간표',
  exams: '시험·과제',
  routines: '하루 루틴',
  todos: '할 일',
  events: '일정',
  study: '공부 타이머',
  habits: '습관',
  workouts: '운동',
  news: '오늘의 뉴스',
};

export type WebColumnCount = 2 | 3;

/** 웹 오늘 화면 날씨 표시 방식: 'header'(상단 알약+팝업) | 'block'(대시보드 카드) */
export type WebWeatherMode = 'header' | 'block';

/** 웹 대시보드에서 카드가 놓이는 영역: 상단 전체 너비, 하단 전체 너비, 또는 0~2번 열 */
export type WebSlotId = 'top' | 'bottom' | 0 | 1 | 2;

export type WebBoardLayout = {
  columnCount: WebColumnCount;
  top: TodaySectionId[];
  columns: TodaySectionId[][];
  bottom: TodaySectionId[];
};

const WEB_BOARD_VERSION = 8;

/** 웹 오늘 화면은 상단 헤더에 날씨 알약·팝업이 있어 보드에서는 날씨 블럭을 제외한다. */
const WEB_BOARD_SECTIONS: readonly TodaySectionId[] = DEFAULT_TODAY_ORDER.filter(
  (id) => id !== 'weather',
);

export function createDefaultWebBoard(
  columnCount: WebColumnCount = 2,
  weatherMode: WebWeatherMode = 'header',
): WebBoardLayout {
  if (columnCount === 3) {
    return {
      columnCount: 3,
      top: [],
      columns:
        weatherMode === 'block'
          ? [
              ['todos', 'events', 'exams', 'habits'],
              ['timetable', 'routines'],
              ['weather', 'study', 'workouts'],
            ]
          : [
              ['todos', 'events', 'exams'],
              ['timetable', 'routines'],
              ['study', 'habits', 'workouts'],
            ],
      bottom: ['news'],
    };
  }
  return {
    columnCount: 2,
    top: [],
    columns:
      weatherMode === 'block'
        ? [
            ['todos', 'events', 'exams', 'routines', 'habits'],
            ['weather', 'timetable', 'study', 'workouts'],
          ]
        : [
            ['todos', 'events', 'exams', 'routines'],
            ['timetable', 'study', 'habits', 'workouts'],
          ],
    bottom: ['news'],
  };
}

type TodayLayoutState = {
  order: TodaySectionId[];
  hidden: TodaySectionId[];
  collapsed: TodaySectionId[];
  webBoard: WebBoardLayout;
  webWeatherMode: WebWeatherMode;
  webShowSummary: boolean;
  boardVersion: number;
};

const DEFAULT_STATE: TodayLayoutState = {
  order: [...DEFAULT_TODAY_ORDER],
  hidden: [],
  collapsed: [],
  webBoard: createDefaultWebBoard(2, 'header'),
  webWeatherMode: 'header',
  webShowSummary: true,
  boardVersion: WEB_BOARD_VERSION,
};

const KEY_PREFIX = 'meoreoseo:today-layout:';
const QUERY_KEY = ['today-layout'] as const;

function storageKey(userId: string | null) {
  return `${KEY_PREFIX}${userId ?? 'anon'}`;
}

function isSectionId(value: unknown): value is TodaySectionId {
  return (
    value === 'weather' ||
    value === 'timetable' ||
    value === 'exams' ||
    value === 'routines' ||
    value === 'todos' ||
    value === 'events' ||
    value === 'study' ||
    value === 'habits' ||
    value === 'workouts' ||
    value === 'news'
  );
}

function normalizeWebBoard(
  raw: unknown,
  weatherMode: WebWeatherMode,
): WebBoardLayout {
  if (!raw || typeof raw !== 'object') return createDefaultWebBoard(2, weatherMode);
  const obj = raw as Partial<WebBoardLayout>;
  const columnCount: WebColumnCount = obj.columnCount === 3 ? 3 : 2;
  const allowWeather = weatherMode === 'block';
  const seen = new Set<TodaySectionId>();

  const takeUnique = (list: unknown): TodaySectionId[] => {
    if (!Array.isArray(list)) return [];
    const out: TodaySectionId[] = [];
    for (const item of list) {
      if (isSectionId(item) && (allowWeather || item !== 'weather') && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  };

  const top = takeUnique(obj.top);
  const rawCols = Array.isArray(obj.columns) ? obj.columns : [];
  const columns: TodaySectionId[][] = Array.from({ length: columnCount }, (_, idx) =>
    takeUnique(rawCols[idx]),
  );
  // 저장된 열이 더 많았다면 남는 카드는 마지막 열에 합친다.
  for (let i = columnCount; i < rawCols.length; i += 1) {
    columns[columnCount - 1].push(...takeUnique(rawCols[i]));
  }
  const bottom = takeUnique(obj.bottom);

  // 새로 추가된 섹션(예: timetable, weather)은 기본 위치에 맞춰 자동으로 끼워 넣는다.
  const def = createDefaultWebBoard(columnCount, weatherMode);
  const allowedSections = allowWeather ? DEFAULT_TODAY_ORDER : WEB_BOARD_SECTIONS;
  for (const id of allowedSections) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (def.top.includes(id)) {
      top.push(id);
    } else if (def.bottom.includes(id)) {
      bottom.push(id);
    } else {
      const defColIdx = def.columns.findIndex((col) => col.includes(id));
      const targetCol = defColIdx >= 0 && defColIdx < columnCount ? defColIdx : 0;
      columns[targetCol].push(id);
    }
  }

  return { columnCount, top, columns, bottom };
}

function normalizeState(raw: unknown): TodayLayoutState {
  if (!raw || typeof raw !== 'object') return DEFAULT_STATE;
  const obj = raw as Partial<TodayLayoutState>;
  const validOrder = Array.isArray(obj.order) ? obj.order.filter(isSectionId) : [];
  const mergedOrder = [...validOrder];
  DEFAULT_TODAY_ORDER.forEach((id, defaultIndex) => {
    if (!mergedOrder.includes(id)) {
      mergedOrder.splice(Math.min(defaultIndex, mergedOrder.length), 0, id);
    }
  });
  const hidden = Array.isArray(obj.hidden) ? obj.hidden.filter(isSectionId) : [];
  const collapsed = Array.isArray(obj.collapsed) ? obj.collapsed.filter(isSectionId) : [];
  const webWeatherMode: WebWeatherMode = obj.webWeatherMode === 'block' ? 'block' : 'header';
  const webShowSummary = typeof obj.webShowSummary === 'boolean' ? obj.webShowSummary : true;
  const isCurrentBoard = obj.boardVersion === WEB_BOARD_VERSION;
  const webBoard = isCurrentBoard
    ? normalizeWebBoard(obj.webBoard, webWeatherMode)
    : createDefaultWebBoard(2, webWeatherMode);

  return {
    order: mergedOrder,
    hidden,
    collapsed,
    webBoard,
    webWeatherMode,
    webShowSummary,
    boardVersion: WEB_BOARD_VERSION,
  };
}

function cloneBoard(board: WebBoardLayout): WebBoardLayout {
  return {
    columnCount: board.columnCount,
    top: [...board.top],
    columns: board.columns.map((col) => [...col]),
    bottom: [...board.bottom],
  };
}

function getSlotList(board: WebBoardLayout, slot: WebSlotId): TodaySectionId[] {
  if (slot === 'top') return board.top;
  if (slot === 'bottom') return board.bottom;
  return board.columns[slot] ?? board.columns[0];
}

function findCardLocation(
  board: WebBoardLayout,
  id: TodaySectionId,
): { slot: WebSlotId; index: number } | null {
  const topIdx = board.top.indexOf(id);
  if (topIdx >= 0) return { slot: 'top', index: topIdx };
  const bottomIdx = board.bottom.indexOf(id);
  if (bottomIdx >= 0) return { slot: 'bottom', index: bottomIdx };
  for (let c = 0; c < board.columns.length; c += 1) {
    const idx = board.columns[c].indexOf(id);
    if (idx >= 0) return { slot: c as 0 | 1 | 2, index: idx };
  }
  return null;
}

/**
 * 오늘 화면의 카드 순서·숨김·접힘 상태 및 웹 컬럼 대시보드 레이아웃을 기기에 저장하는 훅.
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

  /** 끌어서 옮긴 결과처럼, 새 순서를 통째로 저장한다(모바일). */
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

  /** 웹 대시보드 열 개수 전환 (2열 ↔ 3열) */
  const setWebColumnCount = useCallback(
    (columnCount: WebColumnCount) => {
      update((prev) => {
        if (prev.webBoard.columnCount === columnCount) return prev;
        const next = cloneBoard(prev.webBoard);
        if (columnCount === 2) {
          const overflow = next.columns[2] ?? [];
          next.columns = [next.columns[0] ?? [], next.columns[1] ?? []];
          for (const cardId of overflow) {
            const target = next.columns[0].length <= next.columns[1].length ? 0 : 1;
            next.columns[target].push(cardId);
          }
        } else {
          const col0 = next.columns[0] ?? [];
          const col1 = next.columns[1] ?? [];
          const col2: TodaySectionId[] = [];
          // 3열로 늘릴 때 각 열의 마지막 카드를 하나씩 옮겨 자연스럽게 균형을 맞춘다.
          if (col1.length > 2) col2.push(col1.pop()!);
          if (col0.length > 2) col2.push(col0.pop()!);
          next.columns = [col0, col1, col2];
        }
        next.columnCount = columnCount;
        return { ...prev, webBoard: next };
      });
    },
    [update],
  );

  /** 웹 대시보드에서 카드를 원하는 영역(slot)과 인덱스(targetIndex)로 이동한다. */
  const moveWebCard = useCallback(
    (id: TodaySectionId, targetSlot: WebSlotId, targetIndex: number) => {
      update((prev) => {
        const next = cloneBoard(prev.webBoard);
        const loc = findCardLocation(next, id);
        if (!loc) return prev;

        const sourceList = getSlotList(next, loc.slot);
        sourceList.splice(loc.index, 1);

        const clampedSlot: WebSlotId =
          typeof targetSlot === 'number'
            ? (Math.min(next.columnCount - 1, Math.max(0, targetSlot)) as 0 | 1 | 2)
            : targetSlot;
        const destList = getSlotList(next, clampedSlot);
        const adjustedIndex =
          loc.slot === clampedSlot && loc.index < targetIndex
            ? targetIndex - 1
            : targetIndex;
        const safeIndex = Math.max(0, Math.min(destList.length, adjustedIndex));
        destList.splice(safeIndex, 0, id);

        return { ...prev, webBoard: next };
      });
    },
    [update],
  );

  /** 웹 대시보드에서 카드를 같은 영역 안에서 위(-1)/아래(+1)로 한 칸 옮긴다. */
  const stepWebCard = useCallback(
    (id: TodaySectionId, direction: -1 | 1) => {
      update((prev) => {
        const next = cloneBoard(prev.webBoard);
        const loc = findCardLocation(next, id);
        if (!loc) return prev;
        const list = getSlotList(next, loc.slot);
        const nextIdx = loc.index + direction;
        if (nextIdx < 0 || nextIdx >= list.length) return prev;
        [list[loc.index], list[nextIdx]] = [list[nextIdx], list[loc.index]];
        return { ...prev, webBoard: next };
      });
    },
    [update],
  );

  /** 웹 대시보드에서 카드를 왼쪽(-1)/오른쪽(+1) 열로 옮긴다. */
  const shiftWebCardColumn = useCallback(
    (id: TodaySectionId, direction: -1 | 1) => {
      update((prev) => {
        const next = cloneBoard(prev.webBoard);
        const loc = findCardLocation(next, id);
        if (!loc || typeof loc.slot !== 'number') return prev;
        const targetCol = loc.slot + direction;
        if (targetCol < 0 || targetCol >= next.columnCount) return prev;
        next.columns[loc.slot].splice(loc.index, 1);
        const destCol = next.columns[targetCol];
        destCol.splice(Math.min(loc.index, destCol.length), 0, id);
        return { ...prev, webBoard: next };
      });
    },
    [update],
  );

  /** 웹 대시보드에서 카드를 전체 너비(하단/상단) ↔ 열 배치로 전환한다. */
  const toggleWebFullWidth = useCallback(
    (id: TodaySectionId) => {
      update((prev) => {
        const next = cloneBoard(prev.webBoard);
        const loc = findCardLocation(next, id);
        if (!loc) return prev;
        const src = getSlotList(next, loc.slot);
        src.splice(loc.index, 1);

        if (loc.slot === 'top' || loc.slot === 'bottom') {
          // 가장 짧은 열에 배치
          let shortest = 0;
          for (let i = 1; i < next.columnCount; i += 1) {
            if (next.columns[i].length < next.columns[shortest].length) {
              shortest = i;
            }
          }
          next.columns[shortest].push(id);
        } else {
          next.bottom.push(id);
        }
        return { ...prev, webBoard: next };
      });
    },
    [update],
  );

  /** 웹 오늘 화면 날씨 표시 방식 전환 (상단 알약 ↔ 대시보드 블럭) */
  const setWebWeatherMode = useCallback(
    (mode: WebWeatherMode) => {
      update((prev) => {
        if (prev.webWeatherMode === mode) return prev;
        const next = cloneBoard(prev.webBoard);
        if (mode === 'header') {
          next.top = next.top.filter((id) => id !== 'weather');
          next.columns = next.columns.map((col) => col.filter((id) => id !== 'weather'));
          next.bottom = next.bottom.filter((id) => id !== 'weather');
        } else {
          const alreadyPlaced = findCardLocation(next, 'weather') !== null;
          if (!alreadyPlaced) {
            const targetCol = next.columnCount - 1;
            next.columns[targetCol].unshift('weather');
          }
        }
        return { ...prev, webWeatherMode: mode, webBoard: next };
      });
    },
    [update],
  );

  /** 웹 오늘 화면 상단 한 줄 요약 표시 켜기/끄기 */
  const setWebShowSummary = useCallback(
    (show: boolean) => {
      update((prev) =>
        prev.webShowSummary === show ? prev : { ...prev, webShowSummary: show },
      );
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
    webBoard: layout.webBoard,
    webWeatherMode: layout.webWeatherMode,
    webShowSummary: layout.webShowSummary,
    moveSection,
    setOrder,
    toggleHidden,
    toggleCollapsed,
    setWebColumnCount,
    setWebWeatherMode,
    setWebShowSummary,
    moveWebCard,
    stepWebCard,
    shiftWebCardColumn,
    toggleWebFullWidth,
    resetLayout,
  };
}
