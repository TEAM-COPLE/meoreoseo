import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { DEV_USER_ID, generateId } from './local-db';
import { addFix, EMPTY_TRACK, openSegment, type Fix, type RunTrack } from './run-track';

/**
 * 지금 재고 있는 러닝. 달리는 동안 화면이 꺼지거나 앱이 꺼져도 이어지도록 기기에 적어 둔다.
 *
 * 위치는 run-location.ts 가 받아서 receiveFixes 로 넘겨준다. 화면 없이 앱이 잠깐 깨어났을 때도 불리므로,
 * 여기서는 로그인이나 화면 파일을 불러오지 않는다. 끝낸 러닝을 기록으로 저장하는 일은 finish-run.ts 가 맡는다.
 */

/** 멈추지 않고 이어 달린 한 도막 */
type Leg = {
  from: number;
  /** 잠깐 멈춘 때. 지금 달리는 중이면 null */
  to: number | null;
  /** 이 도막을 시작하기 전까지 달린 시간(밀리초) */
  before: number;
};

export type LiveRun = {
  id: string;
  userId: string;
  startedAt: number;
  leg: Leg;
  track: RunTrack;
};

/** 마지막으로 받은 위치의 상태. 신호가 잡혔는지 보여 주는 데 쓴다 */
export type Signal = { at: number; accuracy: number | null };

type State = {
  /** 기기에서 다 읽었는지 */
  ready: boolean;
  run: LiveRun | null;
  signal: Signal | null;
};

const KEY = 'meoreoseo:run-live';
/** 달리는 동안 이만큼마다(밀리초) 기기에 적는다. */
const WRITE_EVERY = 5000;

let state: State = { ready: false, run: null, signal: null };
const listeners = new Set<() => void>();

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function liveRun(): LiveRun | null {
  return state.run;
}

export function useLiveRunState(): State {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

/** 이 사람이 재고 있는 러닝. 로그인하지 않고 재다가 로그인했으면 이어서 쓴다. */
export function useLiveRun(userId: string | null): LiveRun | null {
  const { run } = useLiveRunState();
  return run && userId && isMine(run, userId) ? run : null;
}

export function isMine(run: LiveRun, userId: string): boolean {
  return run.userId === userId || run.userId === DEV_USER_ID;
}

export function isRunning(run: LiveRun): boolean {
  return run.leg.to === null;
}

/** 멈춘 시간을 뺀, 지금까지 달린 시간(초) */
export function activeSeconds(run: LiveRun, now: number): number {
  const { from, to, before } = run.leg;
  return (before + Math.max(0, (to ?? now) - from)) / 1000;
}

// ───────────────────────── 기기에 읽고 쓰기 ─────────────────────────

function isLiveRun(value: unknown): value is LiveRun {
  const run = value as LiveRun | null;
  return Boolean(
    run &&
      typeof run.id === 'string' &&
      typeof run.startedAt === 'number' &&
      typeof run.leg?.from === 'number' &&
      Array.isArray(run.track?.segments),
  );
}

let loading: Promise<void> | null = null;

/** 재다 만 러닝을 기기에서 읽어 온다. 여러 번 불러도 한 번만 읽는다. */
export function loadLiveRun(): Promise<void> {
  loading ??= (async () => {
    let saved: unknown = null;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch {
      // 읽지 못하면 재던 것이 없는 것으로 본다.
    }
    setState({ ready: true, run: state.run ?? (isLiveRun(saved) ? saved : null) });
  })();
  return loading;
}

let writing: Promise<void> = Promise.resolve();
let writtenAt = 0;

/** 지금 상태를 기기에 적는다. 먼저 적던 것이 있으면 끝난 다음에 적어서 순서가 뒤바뀌지 않게 한다. */
export function writeLiveRun(): Promise<void> {
  writtenAt = Date.now();
  writing = writing.then(async () => {
    const { run } = state;
    try {
      if (run) await AsyncStorage.setItem(KEY, JSON.stringify(run));
      else await AsyncStorage.removeItem(KEY);
    } catch {
      // 저장 공간이 모자라도 재는 것은 계속한다.
    }
  });
  return writing;
}

function setRun(run: LiveRun | null): Promise<void> {
  setState({ run });
  return writeLiveRun();
}

// ───────────────────────── 시작 · 멈춤 · 끝 ─────────────────────────

export function beginRun(userId: string): Promise<void> {
  const now = Date.now();
  setState({ signal: null });
  return setRun({
    id: generateId(),
    userId,
    startedAt: now,
    leg: { from: now, to: null, before: 0 },
    track: openSegment(EMPTY_TRACK),
  });
}

export function pauseRun(): Promise<void> {
  const { run } = state;
  if (!run || !isRunning(run)) return Promise.resolve();
  return setRun({ ...run, leg: { ...run.leg, to: Date.now() } });
}

export function resumeRun(): Promise<void> {
  const { run } = state;
  if (!run || isRunning(run)) return Promise.resolve();
  const now = Date.now();
  return setRun({
    ...run,
    leg: { from: now, to: null, before: activeSeconds(run, now) * 1000 },
    // 멈춰 있는 동안 움직인 거리는 세지 않도록 새 길을 시작한다.
    track: openSegment(run.track),
  });
}

/** 재던 러닝을 치운다. 저장했거나 버릴 때 부른다. */
export function clearRun(): Promise<void> {
  setState({ signal: null });
  return setRun(null);
}

/**
 * 휴대폰이 알려 준 위치들을 보탠다. 앱을 보고 있지 않을 때는 여러 개가 한꺼번에 올 수 있다.
 * @returns 재고 있는 러닝이 있었는지. 없으면 위치 받기를 그만둬야 한다
 */
export async function receiveFixes(fixes: readonly Fix[]): Promise<boolean> {
  await loadLiveRun();
  const { run } = state;
  if (!run) return false;
  let { track } = run;
  let { signal } = state;
  for (const fix of [...fixes].sort((a, b) => a.at - b.at)) {
    signal = { at: fix.at, accuracy: fix.accuracy };
    const { from, to, before } = run.leg;
    // 멈춘 뒤에 늦게 도착한 것이라도, 달리는 동안 잰 위치면 센다.
    if (fix.at < from || (to !== null && fix.at > to)) continue;
    track = addFix(track, fix, (before + fix.at - from) / 1000);
  }
  const changed = track !== run.track;
  setState({ signal, ...(changed ? { run: { ...run, track } } : null) });
  // 앱을 닫은 동안에는 휴대폰이 위치를 전할 때만 잠깐 깨웠다가 다시 끌 수 있다. 그래서 받을 때마다 적는다.
  const closed = AppState.currentState !== 'active';
  if (changed && (closed || Date.now() - writtenAt >= WRITE_EVERY)) await writeLiveRun();
  return true;
}
