import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, type QueryClient } from '@tanstack/react-query';

import { useBodyProfile } from '@/hooks/use-workouts';
import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import {
  buildCatalog,
  type CustomExercise,
  type ExerciseCatalog,
} from '@/lib/gym-exercises';
import { buildHistory, EMPTY_HISTORY, type GymHistory } from '@/lib/gym-history';
import { applyPatch, readPrefs, type GymPrefs } from '@/lib/gym-prefs';
import {
  dropFromOutbox,
  useGymSlice,
  workoutsWithOutbox,
  type OutboxItem,
} from '@/lib/gym-store';
import {
  localDeleteBodyLog,
  localDeleteGymExercise,
  localDeleteGymRoutine,
  localGetGymSettings,
  localListBodyLogs,
  localListGymExercises,
  localListGymRoutines,
  localListWorkouts,
  localSaveBodyLog,
  type LocalBodyLogValues,
} from '@/lib/local-db';
import { check, GYM_HISTORY_CACHE_PREFIX, useInvalidatingMutation } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import type { Workout } from '@/lib/workouts';

/**
 * 헬스 데이터 읽기: 지난 기록, 루틴, 종목, 설정, 몸 기록.
 * 운동 기록·루틴·종목·설정의 저장은 lib/gym-store.ts 가 맡는다(인터넷이 끊겨도 잃어버리지 않게).
 */

const HISTORY_KEY = ['gym-history'];
const ROUTINES_KEY = ['gym-routines'];
const EXERCISES_KEY = ['gym-exercises'];
const SETTINGS_KEY = ['gym-settings'];
const BODY_KEY = ['body-logs'];

export type GymRoutine = Tables<'gym_routines'>;
export type BodyLog = Tables<'body_logs'>;

// ───────────────────────── 지난 기록 ─────────────────────────

const PAGE = 1000;
/** 기기에 보관해 둘 최근 기록 수. 인터넷이 없을 때 "지난번 기록"을 보여 주는 데 쓴다. */
const CACHED_WORKOUTS = 300;

/** 서버에서 근력 기록을 모두 받아 온다. 한 번에 1,000줄까지만 주므로 나눠서 받는다. */
async function fetchHistory(userId: string): Promise<Workout[]> {
  const rows: Workout[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('workouts')
      .select('*')
      .eq('user_id', userId)
      .eq('category', 'strength')
      .order('workout_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + PAGE - 1);
    check(error);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

async function readCachedHistory(userId: string): Promise<Workout[] | null> {
  try {
    const raw = await AsyncStorage.getItem(`${GYM_HISTORY_CACHE_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as Workout[]) : null;
  } catch {
    return null;
  }
}

async function loadHistory(): Promise<Workout[]> {
  if (isDevMode()) {
    const rows = await localListWorkouts('0000-01-01', '9999-12-31');
    return rows.filter((row) => row.category === 'strength');
  }
  const userId = requireUserId();
  try {
    const rows = await fetchHistory(userId);
    AsyncStorage.setItem(
      `${GYM_HISTORY_CACHE_PREFIX}${userId}`,
      JSON.stringify(rows.slice(0, CACHED_WORKOUTS)),
    ).catch(() => {});
    return rows;
  } catch (error) {
    // 인터넷이 없으면 지난번에 보관해 둔 것을 보여 준다.
    const cached = await readCachedHistory(userId);
    if (cached) return cached;
    throw error;
  }
}

/** 보관해 둔 기록을 먼저 화면에 올려 둔다. 새 기록은 화면이 열리면 뒤에서 받아 온다. */
export async function restoreGymHistory(client: QueryClient, userId: string): Promise<void> {
  const cached = await readCachedHistory(userId);
  const key = [...HISTORY_KEY, userId];
  if (cached && client.getQueryData(key) === undefined) {
    client.setQueryData(key, cached, { updatedAt: 0 });
  }
}

export type GymHistoryData = {
  history: GymHistory;
  /** 기록의 id → 칼로리·메모까지 들어 있는 원래 줄 */
  rows: ReadonlyMap<string, Workout>;
};

const NO_HISTORY: GymHistoryData = { history: EMPTY_HISTORY, rows: new Map() };

/** 여러 화면이 같은 기록을 함께 쓰므로, 마지막으로 계산한 것을 기억해 두고 나눠 쓴다. */
let lastBuilt: {
  rows: readonly Workout[];
  outbox: readonly OutboxItem[];
  data: GymHistoryData;
} | null = null;

function historyData(
  rows: readonly Workout[],
  outbox: readonly OutboxItem[],
  userId: string,
): GymHistoryData {
  if (lastBuilt && lastBuilt.rows === rows && lastBuilt.outbox === outbox) return lastBuilt.data;
  // 아직 못 보낸 것에는 러닝 같은 다른 운동도 섞여 있다.
  const all = workoutsWithOutbox(rows, outbox, userId).filter((row) => row.category === 'strength');
  const data = { history: buildHistory(all), rows: new Map(all.map((row) => [row.id, row])) };
  lastBuilt = { rows, outbox, data };
  return data;
}

/** 헬스 기록 전체와, 거기서 뽑은 종목별 기록·최고 기록 */
export function useGymHistory() {
  const { userId } = useAuth();
  const outbox = useGymSlice('outbox');
  const query = useQuery({
    queryKey: [...HISTORY_KEY, userId],
    enabled: userId !== null,
    queryFn: loadHistory,
    // 이 기기에서 저장하면 바로 다시 받으므로, 화면을 옮길 때마다 받을 필요는 없다.
    staleTime: 15 * 60 * 1000,
    networkMode: 'offlineFirst',
  });
  const data =
    userId && (query.data || outbox.length > 0)
      ? historyData(query.data ?? NO_ROWS, outbox, userId)
      : NO_HISTORY;
  return { ...data, isPending: query.isPending, error: query.error, refetch: query.refetch };
}

const NO_ROWS: readonly Workout[] = [];

/** 아직 서버로 못 보낸 것을 서버에서 받은 목록에 섞는다. 이미 있던 것이면 고친 칸만 바꾼다. */
function withWaiting<Row extends { id: string }, Item extends { id: string; values: Partial<Row> }>(
  rows: readonly Row[],
  waiting: readonly Item[],
  /** 새로 만든 것을 목록의 한 줄로 바꾼다 */
  toRow: (item: Item) => Row,
): Row[] {
  const known = new Set(rows.map((row) => row.id));
  return [
    ...rows.map((row) => ({ ...row, ...waiting.find((item) => item.id === row.id)?.values })),
    ...waiting.filter((item) => !known.has(item.id)).map(toRow),
  ];
}

// ───────────────────────── 루틴 ─────────────────────────

/** 내 루틴. 아직 서버로 못 보낸 것도 함께 보여 준다. */
export function useGymRoutines() {
  const { userId } = useAuth();
  const outbox = useGymSlice('outbox');
  const query = useQuery({
    queryKey: [...ROUTINES_KEY, userId],
    enabled: userId !== null,
    queryFn: async (): Promise<GymRoutine[]> => {
      if (isDevMode()) return localListGymRoutines();
      const { data, error } = await supabase
        .from('gym_routines')
        .select('*')
        .eq('user_id', requireUserId())
        .order('sort')
        .order('created_at');
      check(error);
      return data ?? [];
    },
  });
  return {
    routines: routinesWithOutbox(query.data ?? NO_ROUTINES, outbox, userId ?? ''),
    isPending: query.isPending,
    error: query.error,
    refetch: query.refetch,
  };
}

const NO_ROUTINES: readonly GymRoutine[] = [];

function routinesWithOutbox(
  routines: readonly GymRoutine[],
  outbox: readonly OutboxItem[],
  userId: string,
): readonly GymRoutine[] {
  const waiting = outbox.filter((item) => item.kind === 'routine');
  if (waiting.length === 0) return routines;
  return withWaiting<GymRoutine, (typeof waiting)[number]>(routines, waiting, (item) => ({
    ...item.values,
    id: item.id,
    user_id: userId,
    created_at: item.savedAt,
    updated_at: item.savedAt,
  })).sort((a, b) => a.sort - b.sort || (a.created_at < b.created_at ? -1 : 1));
}

export function useDeleteGymRoutine() {
  return useInvalidatingMutation(ROUTINES_KEY, async (id: string) => {
    const uid = requireUserId();
    await dropFromOutbox(id);
    if (isDevMode()) {
      await localDeleteGymRoutine(id);
      return;
    }
    const { error } = await supabase
      .from('gym_routines')
      .delete()
      .eq('id', id)
      .eq('user_id', uid);
    check(error);
  });
}

// ───────────────────────── 종목 ─────────────────────────

const NO_CUSTOMS: readonly CustomExercise[] = [];
const NO_OUTBOX: readonly OutboxItem[] = [];
const BUILT_IN_CATALOG = buildCatalog(NO_CUSTOMS);

/** 여러 화면이 같은 사전을 함께 쓰므로, 마지막으로 만든 것을 기억해 두고 나눠 쓴다. */
let lastCatalog: {
  customs: readonly CustomExercise[];
  outbox: readonly OutboxItem[];
  catalog: ExerciseCatalog;
} | null = null;

function catalogOf(
  customs: readonly CustomExercise[],
  outbox: readonly OutboxItem[],
  userId: string,
): ExerciseCatalog {
  const waiting = outbox.filter((item) => item.kind === 'exercise');
  if (customs.length === 0 && waiting.length === 0) return BUILT_IN_CATALOG;
  // 기다리는 종목이 없으면, 운동 기록이 들어오고 나가도 사전을 새로 만들지 않는다.
  const from = waiting.length > 0 ? outbox : NO_OUTBOX;
  if (lastCatalog?.customs === customs && lastCatalog.outbox === from) return lastCatalog.catalog;
  const catalog = buildCatalog(
    withWaiting<CustomExercise, (typeof waiting)[number]>(customs, waiting, (item) => ({
      ...item.values,
      id: item.id,
      user_id: userId,
      created_at: item.savedAt,
    })),
  );
  lastCatalog = { customs, outbox: from, catalog };
  return catalog;
}

/** 앱에 들어 있는 종목과 직접 만든 종목을 합친 사전. 아직 서버로 못 보낸 종목도 들어 있다. */
export function useGymCatalog(): ExerciseCatalog {
  const { userId } = useAuth();
  const outbox = useGymSlice('outbox');
  const { data } = useQuery({
    queryKey: [...EXERCISES_KEY, userId],
    enabled: userId !== null,
    queryFn: async (): Promise<CustomExercise[]> => {
      if (isDevMode()) return localListGymExercises();
      const { data: rows, error } = await supabase
        .from('gym_exercises')
        .select('*')
        .eq('user_id', requireUserId())
        .order('created_at');
      check(error);
      return rows ?? [];
    },
  });
  return catalogOf(data ?? NO_CUSTOMS, outbox, userId ?? '');
}

/** 직접 만든 종목을 지운다. 이 종목으로 적은 운동 기록은 이름과 함께 남는다. */
export function useDeleteGymExercise() {
  return useInvalidatingMutation(EXERCISES_KEY, async (id: string) => {
    const uid = requireUserId();
    await dropFromOutbox(id);
    if (isDevMode()) {
      await localDeleteGymExercise(id);
      return;
    }
    const { error } = await supabase
      .from('gym_exercises')
      .delete()
      .eq('id', id)
      .eq('user_id', uid);
    check(error);
  });
}

// ───────────────────────── 설정 ─────────────────────────

/** 헬스 설정. 방금 바꾸고 아직 서버로 못 보낸 것도 반영되어 있다. 바꿀 때는 changePrefs 를 쓴다. */
export function useGymPrefs(): GymPrefs {
  const { userId } = useAuth();
  const prefsPatch = useGymSlice('prefsPatch');
  const { data } = useQuery({
    queryKey: [...SETTINGS_KEY, userId],
    enabled: userId !== null,
    queryFn: async () => {
      if (isDevMode()) return localGetGymSettings();
      const { data: row, error } = await supabase
        .from('gym_settings')
        .select('*')
        .eq('user_id', requireUserId())
        .maybeSingle();
      check(error);
      return row;
    },
  });
  return applyPatch(readPrefs(data?.prefs), prefsPatch);
}

// ───────────────────────── 몸 기록 ─────────────────────────

export type BodyLogValues = LocalBodyLogValues;

/** 날짜별 몸무게·체지방률·골격근량. 오래된 것이 먼저 온다. */
export function useBodyLogs(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...BODY_KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<BodyLog[]> => {
      if (isDevMode()) return localListBodyLogs();
      // 서버는 한 번에 1,000줄까지만 준다. 최근 것이 빠지지 않도록 최근 것부터 받아서 뒤집는다.
      const { data, error } = await supabase
        .from('body_logs')
        .select('*')
        .eq('user_id', requireUserId())
        .order('log_date', { ascending: false });
      check(error);
      return (data ?? []).reverse();
    },
  });
}

/** 칼로리 계산에 쓸 몸무게(kg). 신체 정보를 적지 않았으면 "몸 변화"에 가장 최근에 적은 몸무게를 쓴다. */
export function useBodyWeight(): number | null {
  const profile = useBodyProfile();
  const known = profile.data?.weight_kg ?? null;
  const { data: logs = [] } = useBodyLogs(profile.isSuccess && known === null);
  return known ?? logs.findLast((log) => log.weight_kg !== null)?.weight_kg ?? null;
}

/** 하루에 한 줄이라, 그날 기록이 이미 있으면 고친다. */
export function useSaveBodyLog() {
  return useInvalidatingMutation(BODY_KEY, async (values: BodyLogValues) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localSaveBodyLog(values);
      return;
    }
    const { error } = await supabase
      .from('body_logs')
      .upsert(
        { ...values, user_id: uid, updated_at: new Date().toISOString() },
        { onConflict: 'user_id,log_date' },
      );
    check(error);
  });
}

export function useDeleteBodyLog() {
  return useInvalidatingMutation(BODY_KEY, async (id: string) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteBodyLog(id);
      return;
    }
    const { error } = await supabase.from('body_logs').delete().eq('id', id).eq('user_id', uid);
    check(error);
  });
}
