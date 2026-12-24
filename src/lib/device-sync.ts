import AsyncStorage from '@react-native-async-storage/async-storage';

import { reportError } from './error-report';
import { supabase } from './supabase';

/**
 * "기기에 먼저 저장하고, 서버와 맞추는" 데이터(시간표, 릴레이 코스)가 함께 쓰는 도구.
 *
 * 규칙
 * - 고치거나 지우면 먼저 기기에 저장한다. 서버에 못 올려도 사라지지 않고 다음번에 다시 올린다.
 * - 줄(학기 하나, 과목 하나)마다 비교해서 합친다. 한쪽에만 있는 줄은 다른 쪽에 채운다.
 * - 양쪽에 다 있으면 더 최근에 고친 쪽(updatedAt)을 남긴다.
 * - 이 기기에서 지운 줄은 deleted 에 적어 두고, 서버에서도 지운 뒤에 목록에서 뺀다.
 * - 예전에 서버와 맞춘 뒤 고치지 않은 줄이 서버에 없으면, 다른 기기에서 지운 것이므로 함께 지운다.
 */

export type SyncRow = { id: string; updatedAt: string };

/** 서버와 어디까지 맞췄는지 적어 두는 메모. 데이터와 함께 기기에 저장한다. */
export type SyncMeta = {
  /** 줄 id → 서버에 저장된 것을 확인한 updatedAt (밀리초) */
  synced: Record<string, number>;
  /** 이 기기에서 지웠지만 아직 서버에서는 지우지 못한 줄 id */
  deleted: string[];
};

export function emptySyncMeta(): SyncMeta {
  return { synced: {}, deleted: [] };
}

/** 시각을 숫자로 바꾼다. 서버(+00:00)와 기기(Z)의 표기가 달라도 같은 값이 된다. */
export function timeOf(row: SyncRow): number {
  const time = Date.parse(row.updatedAt);
  return Number.isFinite(time) ? time : 0;
}

/** 아직 서버에 올리지 않은 내용이 있는 줄인지 */
export function needsUpload(row: SyncRow, meta: SyncMeta): boolean {
  return meta.synced[row.id] !== timeOf(row);
}

/** 기기 안의 두 목록을 합친다. next 의 순서를 따르고, next 에 없는 줄은 뒤에 남긴다. */
export function mergeLocalRows<T extends SyncRow>(
  stored: readonly T[],
  next: readonly T[],
  deleted: ReadonlySet<string>,
): T[] {
  const storedById = new Map(stored.map((row) => [row.id, row]));
  const nextIds = new Set(next.map((row) => row.id));
  const merged = next.map((row) => {
    const old = storedById.get(row.id);
    return old && timeOf(old) > timeOf(row) ? old : row;
  });
  return [...merged, ...stored.filter((row) => !nextIds.has(row.id))].filter(
    (row) => !deleted.has(row.id),
  );
}

/** 기기 목록과 서버 목록을 합친다. (규칙은 파일 맨 위 설명 참고) */
export function mergeRemoteRows<T extends SyncRow>(
  local: readonly T[],
  remote: readonly T[],
  meta: SyncMeta,
): T[] {
  const deleted = new Set(meta.deleted);
  const remoteIds = new Set(remote.map((row) => row.id));
  const kept = local.filter((row) => remoteIds.has(row.id) || needsUpload(row, meta));
  // 시각이 같으면 기기 쪽을 남긴다.
  const remoteById = new Map(remote.map((row) => [row.id, row]));
  const keptIds = new Set(kept.map((row) => row.id));
  return [
    ...kept.map((row) => {
      const server = remoteById.get(row.id);
      return server && timeOf(server) > timeOf(row) ? server : row;
    }),
    ...remote.filter((row) => !keptIds.has(row.id)),
  ].filter((row) => !deleted.has(row.id));
}

// ───────────────────────── 기기 저장소 ─────────────────────────

const locks = new Map<string, Promise<unknown>>();

/** 같은 저장소를 "읽고 → 고치고 → 쓰는" 일이 겹쳐서 한쪽이 지워지지 않게 차례로 실행한다. */
export function withStoreLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const next = (locks.get(key) ?? Promise.resolve()).catch(() => {}).then(task);
  locks.set(key, next);
  return next;
}

const metaKey = (key: string) => `${key}:sync`;

export async function readSyncMeta(key: string): Promise<SyncMeta> {
  const raw = await AsyncStorage.getItem(metaKey(key));
  if (!raw) return emptySyncMeta();
  try {
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    return { synced: parsed.synced ?? {}, deleted: parsed.deleted ?? [] };
  } catch {
    return emptySyncMeta();
  }
}

/** 데이터와 맞춤 메모를 한 번에 저장한다. 실패하면 예외를 던진다. */
export async function writeWithMeta(key: string, data: unknown, meta: SyncMeta): Promise<void> {
  await AsyncStorage.multiSet([
    [key, JSON.stringify(data)],
    [metaKey(key), JSON.stringify(meta)],
  ]);
}

export async function removeWithMeta(key: string): Promise<void> {
  await AsyncStorage.multiRemove([key, metaKey(key)]);
}

// ───────────────────────── 서버 ─────────────────────────

type ServerError = { message: string; code?: string };

/** 서버와 맞추지 못했을 때 던지는 오류. message 는 화면에 그대로 보여줄 수 있는 문장이다. */
export class SyncError extends Error {
  constructor(
    message: string,
    /** 인터넷 연결 문제이거나 서버에 표가 아직 없는 경우. 오류 알림까지 띄우지는 않는다. */
    readonly expected: boolean,
  ) {
    super(message);
  }
}

/** 화면에 보여줄 안내 문장. 오류가 없으면 null */
export function syncErrorMessage(error: SyncError | null): string | null {
  return error ? `${error.message} 이 기기에는 저장돼 있어요.` : null;
}

/** 기기에도 저장하지 못했을 때의 안내 문장 */
export const DEVICE_SAVE_FAILED = '이 기기에 저장하지 못했어요. 저장 공간을 확인해 주세요.';

/** 표가 아직 없을 때 서버가 돌려주는 코드 */
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01']);

export function toSyncError(error: ServerError): SyncError {
  if (error.code && MISSING_TABLE_CODES.has(error.code)) {
    return new SyncError('서버에 저장할 곳이 아직 준비되지 않았어요.', true);
  }
  // 서버까지 가지 못한 오류에는 코드가 없다.
  if (!error.code) return new SyncError('서버에 연결하지 못했어요.', true);
  return new SyncError(`서버 오류: ${error.message}`, false);
}

/**
 * 지금 이 사용자로 로그인되어 있는지 확인한다.
 * 로그인이 풀린 채로 받은 빈 목록을 "서버에 아무것도 없다"로 착각하면 안 되기 때문이다.
 */
export async function assertSignedInAs(userId: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== userId) {
    throw new SyncError('로그인 상태를 확인하지 못했어요.', true);
  }
}

/**
 * 여러 줄을 올리고, 올라간 줄만 돌려준다.
 * 한꺼번에 올리다 실패하면 한 줄씩 다시 올려서, 문제 있는 한 줄 때문에 나머지까지 막히지 않게 한다.
 */
export async function uploadRows<T extends SyncRow>(
  rows: readonly T[],
  upsert: (batch: T[]) => PromiseLike<{ error: ServerError | null }>,
): Promise<{ uploaded: T[]; error: SyncError | null }> {
  if (rows.length === 0) return { uploaded: [], error: null };
  const all = await upsert([...rows]);
  if (!all.error) return { uploaded: [...rows], error: null };
  const first = toSyncError(all.error);
  if (first.expected) return { uploaded: [], error: first };

  const uploaded: T[] = [];
  let failed: SyncError | null = null;
  for (const row of rows) {
    const { error } = await upsert([row]);
    if (error) failed ??= toSyncError(error);
    else uploaded.push(row);
  }
  return { uploaded, error: failed };
}

/**
 * 서버와 맞추는 일을 사용자마다 한 번에 하나씩만 실행하고, 실패하면 그 이유를 돌려준다.
 * 실행 중에 또 부르면 끝난 뒤 한 번만 더 실행한다(그사이 고친 내용까지 올리려고).
 */
export function createSyncRunner(source: string, run: (userId: string) => Promise<void>) {
  const running = new Map<string, Promise<SyncError | null>>();
  const waiting = new Map<string, Promise<SyncError | null>>();

  async function runOnce(userId: string): Promise<SyncError | null> {
    try {
      await run(userId);
      return null;
    } catch (e) {
      const error =
        e instanceof SyncError
          ? e
          : new SyncError(e instanceof Error ? e.message : String(e), false);
      if (!error.expected) reportError(source, error);
      return error;
    }
  }

  function start(userId: string): Promise<SyncError | null> {
    waiting.delete(userId);
    const current = runOnce(userId).finally(() => {
      if (running.get(userId) === current) running.delete(userId);
    });
    running.set(userId, current);
    return current;
  }

  return (userId: string): Promise<SyncError | null> => {
    const next = waiting.get(userId);
    if (next) return next;
    const current = running.get(userId);
    if (!current) return start(userId);
    const queued = current.then(() => start(userId));
    waiting.set(userId, queued);
    return queued;
  };
}
