import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { activeUserId } from './auth';
import type { Database } from './database.types';
import type { GymDraft } from './gym-draft';
import { applyPatch, mergePatches, readPrefs, type PrefsPatch } from './gym-prefs';
import {
  DEV_USER_ID,
  generateId,
  localGetGymSettings,
  localSaveGymExercise,
  localSaveGymRoutine,
  localSaveGymSettings,
  localSaveWorkout,
  type LocalGymExerciseValues,
  type LocalGymRoutineValues,
  type LocalWorkoutValues,
} from './local-db';
import { queryClient } from './query';
import { supabase } from './supabase';
import type { Workout } from './workouts';

/**
 * 헬스 기록 중에서 "이 기기에 먼저 저장하는 것"을 맡는다.
 *
 * 헬스장은 지하라 인터넷이 자주 끊긴다. 그래서
 * - 지금 하고 있는 운동(live)은 한 글자 고칠 때마다 기기에 적어 두어, 앱이 꺼져도 이어서 할 수 있다.
 * - 끝낸 운동, 루틴, 직접 만든 종목(outbox)은 기기에 먼저 저장하고, 인터넷이 될 때 서버로 보낸다.
 *   서버가 받아 줄 때까지 지우지 않는다. 두 번 보내도 id 가 같아서 한 번만 저장된다.
 * - 바꾼 설정(prefsPatch)도 바뀐 칸만 모아 두었다가 보낸다.
 *
 * 사람(계정)마다 따로 저장하므로, 계정을 바꾸면 그 계정 것만 보인다.
 * 화면은 useGymStore() 로 읽고 아래 함수들로 바꾼다. 앱을 켜고 끌 때의 일은 components/gym-sync.tsx 가 맡는다.
 */

export type GymWorkoutValues = LocalWorkoutValues & {
  exercises: NonNullable<LocalWorkoutValues['exercises']>;
};
export type GymRoutineValues = LocalGymRoutineValues;
export type GymExerciseValues = LocalGymExerciseValues;

/** 세트 사이에 쉬는 시간 */
export type RestTimer = { endsAt: number; total: number };

/** 플랭크처럼 버티는 세트의 시간을 재는 중 */
export type Stopwatch = { exerciseKey: string; setKey: string; startedAt: number };

/** 지금 하고 있는 운동 */
export type LiveWorkout = {
  draft: GymDraft;
  startedAt: number;
  rest: RestTimer | null;
  stopwatch: Stopwatch | null;
};

/** 기기에 먼저 저장하는 것들: 끝낸 운동(실시간으로 잰 러닝, 삼성 헬스에서 가져온 운동도), 루틴, 직접 만든 종목 */
type NewItem = { id: string } & (
  | { kind: 'workout'; values: LocalWorkoutValues }
  | { kind: 'routine'; values: GymRoutineValues }
  | { kind: 'exercise'; values: GymExerciseValues }
);

/** 서버로 보내기를 기다리는 것 */
export type OutboxItem = NewItem & {
  /** 이 기기에 저장한 시각 */
  savedAt: string;
  /** 한 번 이상 보내 봤지만 아직 못 보냈으면 true */
  waiting?: boolean;
  /** 서버가 받지 않았을 때의 까닭. 인터넷이 끊긴 것뿐이면 비어 있다 */
  error?: string;
};

type GymStore = {
  /** 아래 내용이 누구의 것인지. 아직 읽는 중이면 null */
  userId: string | null;
  live: LiveWorkout | null;
  outbox: readonly OutboxItem[];
  prefsPatch: PrefsPatch | null;
};

const EMPTY: GymStore = { userId: null, live: null, outbox: [], prefsPatch: null };

let store: GymStore = EMPTY;
const listeners = new Set<() => void>();

function setStore(patch: Partial<GymStore>) {
  store = { ...store, ...patch };
  for (const listener of listeners) listener();
}

export function subscribeGymStore(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useGymStore(): GymStore {
  return useSyncExternalStore(subscribeGymStore, () => store, () => store);
}

/** 한 칸만 읽는다. 운동 중에 글자를 칠 때마다 상관없는 화면까지 다시 그리지 않게 한다. */
export function useGymSlice<K extends keyof GymStore>(key: K): GymStore[K] {
  return useSyncExternalStore(subscribeGymStore, () => store[key], () => store[key]);
}

export function gymStore(): GymStore {
  return store;
}

// ───────────────────────── 기기에 읽고 쓰기 ─────────────────────────

const liveKey = (userId: string) => `meoreoseo:gym-live:${userId}`;
const outboxKey = (userId: string) => `meoreoseo:gym-outbox:${userId}`;
const prefsKey = (userId: string) => `meoreoseo:gym-prefs:${userId}`;

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/** 저장에 실패하면 오류를 던진다. 운동 기록을 저장한 척하면 안 되기 때문이다. */
async function writeJson(key: string, value: unknown): Promise<void> {
  if (value === null || (Array.isArray(value) && value.length === 0)) {
    await AsyncStorage.removeItem(key);
  } else {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  }
}

/** 저장된 모양이 예전 버전이거나 깨졌으면 쓰지 않는다. */
function validLive(live: LiveWorkout | null): LiveWorkout | null {
  return live && Array.isArray(live.draft?.exercises) && typeof live.startedAt === 'number'
    ? live
    : null;
}

/**
 * 이 사람의 것을 기기에서 읽어 온다. 로그인·로그아웃하거나 계정을 바꿀 때 부른다.
 * 로그인하지 않고 쓰다가 로그인했으면, 하고 있던 운동을 새 계정으로 이어 준다.
 */
export async function openGymStore(userId: string | null): Promise<void> {
  if (store.userId === userId) return;
  void writeLiveNow();
  setStore(EMPTY);
  if (!userId) return;
  const [saved, outbox, prefsPatch] = await Promise.all([
    readJson<LiveWorkout>(liveKey(userId)),
    readJson<OutboxItem[]>(outboxKey(userId)),
    readJson<PrefsPatch>(prefsKey(userId)),
  ]);
  let live = validLive(saved);
  if (!live && userId !== DEV_USER_ID) {
    live = validLive(await readJson<LiveWorkout>(liveKey(DEV_USER_ID)));
    if (live) {
      await writeJson(liveKey(userId), live).catch(() => {});
      await writeJson(liveKey(DEV_USER_ID), null).catch(() => {});
    }
  }
  // 읽는 사이에 다른 계정으로 바뀌었으면 버린다.
  if (activeUserId() !== userId) return;
  setStore({ userId, live, outbox: outbox ?? [], prefsPatch });
}

/**
 * 이 기기에 남아 있는 헬스 자료(하던 운동, 못 보낸 기록과 설정)를 모두 지운다.
 * 오프라인 자료를 초기화할 때 쓴다. 로그아웃할 때는 못 보낸 기록을 잃지 않도록 지우지 않는다.
 */
export async function clearGymDeviceData(userId: string): Promise<void> {
  if (store.userId === userId) {
    if (liveTimer) clearTimeout(liveTimer);
    if (prefsTimer) clearTimeout(prefsTimer);
    liveTimer = null;
    prefsTimer = null;
    setStore({ live: null, outbox: [], prefsPatch: null });
  }
  await AsyncStorage.multiRemove([liveKey(userId), outboxKey(userId), prefsKey(userId)]);
}

// ───────────────────────── 지금 하고 있는 운동 ─────────────────────────

let liveTimer: ReturnType<typeof setTimeout> | null = null;

/** 하고 있는 운동을 기기에 바로 적는다. 앱을 벗어날 때도 부른다. 다 적으면 끝난다. */
export async function writeLiveNow(): Promise<void> {
  if (!liveTimer) return;
  clearTimeout(liveTimer);
  liveTimer = null;
  if (store.userId) await writeJson(liveKey(store.userId), store.live).catch(() => {});
}

function setLive(live: LiveWorkout | null) {
  setStore({ live });
  // 글자를 칠 때마다 저장하면 느려지므로 잠깐 모았다가 적는다.
  liveTimer ??= setTimeout(() => void writeLiveNow(), 300);
}

export function startLive(draft: Omit<GymDraft, 'id'>): void {
  setLive({
    draft: { ...draft, id: generateId() },
    startedAt: Date.now(),
    rest: null,
    stopwatch: null,
  });
}

export function updateLive(change: (draft: GymDraft) => GymDraft): void {
  if (store.live) setLive({ ...store.live, draft: change(store.live.draft) });
}

export function setLiveStart(startedAt: number): void {
  if (store.live) setLive({ ...store.live, startedAt });
}

export function discardLive(): void {
  setLive(null);
  void writeLiveNow();
}

export function startRest(seconds: number): void {
  if (!store.live) return;
  setLive({
    ...store.live,
    rest: seconds > 0 ? { endsAt: Date.now() + seconds * 1000, total: seconds } : null,
  });
}

/** 쉬는 시간을 늘리거나 줄인다. 다 줄이면 끝난다. */
export function adjustRest(seconds: number): void {
  const rest = store.live?.rest;
  if (!store.live || !rest) return;
  const endsAt = rest.endsAt + seconds * 1000;
  setLive({
    ...store.live,
    rest:
      endsAt <= Date.now()
        ? null
        : { endsAt, total: Math.max(rest.total + seconds, Math.ceil((endsAt - Date.now()) / 1000)) },
  });
}

export function clearRest(): void {
  if (store.live?.rest) setLive({ ...store.live, rest: null });
}

/** 버티는 세트의 시간을 재기 시작한다. null 을 넘기면 그만 잰다. */
export function setStopwatch(target: Omit<Stopwatch, 'startedAt'> | null): void {
  if (!store.live) return;
  setLive({ ...store.live, stopwatch: target && { ...target, startedAt: Date.now() } });
}

// ───────────────────────── 저장하고 서버로 보내기 ─────────────────────────

/**
 * 운동 기록, 루틴, 직접 만든 종목을 저장한다. 기기에 적는 순간 저장된 것이고, 서버에는 뒤에서 보낸다.
 * 같은 id 를 다시 저장하면 고친 것으로 친다.
 */
export async function saveToOutbox(items: readonly NewItem[]): Promise<void> {
  const { userId } = store;
  if (!userId) throw new Error('로그인이 필요합니다.');
  const savedAt = new Date().toISOString();
  const ids = new Set(items.map((item) => item.id));
  const outbox = [
    ...store.outbox.filter((item) => !ids.has(item.id)),
    ...items.map((item): OutboxItem => ({ ...item, savedAt })),
  ];
  await writeJson(outboxKey(userId), outbox);
  setStore({ outbox });
  void flushGymStore();
}

export function saveGymWorkout(id: string, values: GymWorkoutValues): Promise<void> {
  return saveToOutbox([{ kind: 'workout', id, values }]);
}

/** 아직 서버로 못 보낸 운동도 이미 저장된 것처럼 목록에 섞는다. */
export function workoutsWithOutbox(
  rows: readonly Workout[],
  outbox: readonly OutboxItem[],
  userId: string,
): Workout[] {
  const waiting = outbox.flatMap((item): Workout[] =>
    item.kind === 'workout'
      ? [
          {
            started_at: null,
            ended_at: null,
            routine_id: null,
            exercises: null,
            run: null,
            ...item.values,
            id: item.id,
            user_id: userId,
            created_at: rows.find((row) => row.id === item.id)?.created_at ?? item.savedAt,
          },
        ]
      : [],
  );
  const ids = new Set(waiting.map((row) => row.id));
  return [...waiting, ...rows.filter((row) => !ids.has(row.id))];
}

/** 보내기를 기다리던 것을 지운다. 기록을 삭제할 때 쓴다. */
export async function dropFromOutbox(id: string): Promise<void> {
  const { userId } = store;
  if (!userId || !store.outbox.some((item) => item.id === id)) return;
  const outbox = store.outbox.filter((item) => item.id !== id);
  await writeJson(outboxKey(userId), outbox);
  setStore({ outbox });
}

let prefsTimer: ReturnType<typeof setTimeout> | null = null;

/** 설정을 바꾼다. 바로 화면에 반영되고, 서버에는 뒤에서 보낸다. */
export function changePrefs(patch: PrefsPatch): void {
  const { userId } = store;
  if (!userId) return;
  const prefsPatch = mergePatches(store.prefsPatch, patch);
  setStore({ prefsPatch });
  void writeJson(prefsKey(userId), prefsPatch).catch(() => {});
  if (prefsTimer) clearTimeout(prefsTimer);
  // 단추를 여러 번 누를 때마다 보내지 않도록 잠깐 기다렸다가 한 번에 보낸다.
  prefsTimer = setTimeout(() => void flushGymStore(), 1200);
}

type SendError = { message: string; code?: string } | null;
type Insert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];

async function sendItem(userId: string, item: OutboxItem): Promise<SendError> {
  if (userId === DEV_USER_ID) {
    try {
      if (item.kind === 'workout') await localSaveWorkout(item.id, item.values);
      else if (item.kind === 'routine') await localSaveGymRoutine(item.id, item.values);
      else await localSaveGymExercise(item.id, item.values);
      return null;
    } catch (error) {
      return { message: error instanceof Error ? error.message : String(error), code: 'local' };
    }
  }
  if (item.kind === 'routine') {
    const row: Insert<'gym_routines'> = {
      ...item.values,
      id: item.id,
      user_id: userId,
      updated_at: new Date().toISOString(),
    };
    return (await supabase.from('gym_routines').upsert(row, { onConflict: 'id' })).error;
  }
  if (item.kind === 'exercise') {
    const row: Insert<'gym_exercises'> = { ...item.values, id: item.id, user_id: userId };
    return (await supabase.from('gym_exercises').upsert(row, { onConflict: 'id' })).error;
  }
  const row: Insert<'workouts'> = { ...item.values, id: item.id, user_id: userId };
  const { error } = await supabase.from('workouts').upsert(row, { onConflict: 'id' });
  // 23503: 그사이 루틴이 지워졌다. 루틴과의 연결만 비우고 운동은 저장한다.
  if (error?.code === '23503' && row.routine_id) {
    const retry = await supabase
      .from('workouts')
      .upsert({ ...row, routine_id: null }, { onConflict: 'id' });
    return retry.error;
  }
  return error;
}

async function sendPrefs(userId: string, patch: PrefsPatch): Promise<boolean> {
  if (userId === DEV_USER_ID) {
    const saved = await localGetGymSettings();
    await localSaveGymSettings({ ...applyPatch(readPrefs(saved?.prefs), patch) });
    return true;
  }
  const { data, error } = await supabase
    .from('gym_settings')
    .select('prefs')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return false;
  const { error: saveError } = await supabase.from('gym_settings').upsert(
    {
      user_id: userId,
      prefs: { ...applyPatch(readPrefs(data?.prefs), patch) },
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  return !saveError;
}

let flushing: Promise<void> | null = null;
let flushAgain = false;

/** 기다리는 것을 모두 서버로 보낸다. 실패한 것은 남겨 두고 다음에 다시 보낸다. */
export function flushGymStore(): Promise<void> {
  if (flushing) {
    flushAgain = true;
    return flushing;
  }
  flushing = (async () => {
    try {
      do {
        flushAgain = false;
        await flushOnce();
      } while (flushAgain);
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

async function flushOnce(): Promise<void> {
  const { userId } = store;
  // 서버는 지금 로그인한 사람의 것만 받는다. 그사이 로그아웃했으면 보내지 않는다.
  if (!userId || activeUserId() !== userId) return;

  // 운동 기록이 루틴을 가리키므로 루틴을 먼저 보낸다.
  const items = [...store.outbox].sort(
    (a, b) => Number(a.kind === 'workout') - Number(b.kind === 'workout'),
  );
  const sent = new Set<OutboxItem>();
  const refused = new Map<OutboxItem, string>();
  for (const item of items) {
    const error = await sendItem(userId, item).catch(
      (cause): SendError => ({ message: String(cause) }),
    );
    if (store.userId !== userId) return;
    if (!error) sent.add(item);
    else if (error.code) refused.set(item, error.message);
    // code 가 없으면 인터넷이 끊긴 것이다. 나머지도 못 보내므로 다음에 다시 한다.
    else break;
  }

  if (sent.size > 0) {
    const kinds = new Set([...sent].map((item) => item.kind));
    const keys = [
      ...(kinds.has('workout') ? ['workouts', 'gym-history', 'runs'] : []),
      ...(kinds.has('routine') ? ['gym-routines'] : []),
      ...(kinds.has('exercise') ? ['gym-exercises'] : []),
    ];
    // 새로 받아 온 목록에 들어간 뒤에 지워야 화면에서 잠깐 사라지지 않는다.
    await Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    if (store.userId !== userId) return;
  }
  if (items.length > 0) {
    // 보내는 사이에 다시 고친 것은 새것이라서 sent 에 없고, 그대로 남는다.
    const outbox = store.outbox
      .filter((item) => !sent.has(item))
      .map((item) =>
        items.includes(item) ? { ...item, waiting: true, error: refused.get(item) } : item,
      );
    setStore({ outbox });
    await writeJson(outboxKey(userId), outbox).catch(() => {});
  }

  const patch = store.prefsPatch;
  if (patch && (await sendPrefs(userId, patch).catch(() => false)) && store.userId === userId) {
    await queryClient.invalidateQueries({ queryKey: ['gym-settings'] });
    if (store.prefsPatch === patch) {
      setStore({ prefsPatch: null });
      await writeJson(prefsKey(userId), null).catch(() => {});
    }
  }
}
