import AsyncStorage from '@react-native-async-storage/async-storage';

import { isDevMode } from './auth';
import {
  assertSignedInAs,
  createSyncRunner,
  emptySyncMeta,
  mergeLocalRows,
  mergeRemoteRows,
  needsUpload,
  readSyncMeta,
  removeWithMeta,
  timeOf,
  toSyncError,
  uploadRows,
  withStoreLock,
  writeWithMeta,
  type SyncError,
  type SyncMeta,
} from './device-sync';
import { DEV_USER_ID } from './local-db';
import type { StudySubject } from './study';
import { supabase } from './supabase';
import { tagColorValue } from './tags';

/**
 * 과목 릴레이 코스 데이터 모델 & 저장소.
 *
 * - 현재 과목 → 쉬는 시간 → 다음 과목 순서와 각 구간 시간을 사용자가 자유롭게 커스터마이징한다.
 * - 로컬 우선(AsyncStorage)으로 즉시 저장되며, 로그인 시 Supabase `study_relay_courses_v2`와 맞춘다.
 *   합치는 규칙은 device-sync.ts 맨 위에 적혀 있다.
 */

export type RelayStepKind = 'study' | 'break';

export type RelayStep = {
  id: string;
  kind: RelayStepKind;
  label: string;
  subjectId: string | null;
  subjectColor: string | null;
  durationMin: number;
};

export type RelayCourse = {
  id: string;
  name: string;
  steps: RelayStep[];
  autoAdvance: boolean;
  updatedAt: string;
};

const STORAGE_KEY_PREFIX = 'meoreoseo:study_relay_courses_v1';

function storageKey(userId: string | null): string {
  return `${STORAGE_KEY_PREFIX}:${userId ?? 'guest'}`;
}

export function createRelayId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `relay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function clampRelayMinutes(value: number, kind: RelayStepKind): number {
  const max = kind === 'study' ? 240 : 60;
  if (!Number.isFinite(value)) return kind === 'study' ? 50 : 10;
  return Math.max(1, Math.min(max, Math.round(value)));
}

export function totalRelayMinutes(steps: readonly RelayStep[]): number {
  return steps.reduce((sum, s) => sum + s.durationMin, 0);
}

export function totalStudyMinutes(steps: readonly RelayStep[]): number {
  return steps.reduce((sum, s) => (s.kind === 'study' ? sum + s.durationMin : sum), 0);
}

export function totalBreakMinutes(steps: readonly RelayStep[]): number {
  return steps.reduce((sum, s) => (s.kind === 'break' ? sum + s.durationMin : sum), 0);
}

export function createDefaultRelayCourses(subjects: readonly StudySubject[]): RelayCourse[] {
  const first = subjects[0] ?? null;
  const second = subjects[1] ?? first;
  const now = new Date().toISOString();

  const steps: RelayStep[] = [
    {
      id: createRelayId(),
      kind: 'study',
      label: first?.name ?? '1교시 과목',
      subjectId: first?.id ?? null,
      subjectColor: first ? tagColorValue(first.color, 'light') : '#4C6EF5',
      durationMin: 50,
    },
    {
      id: createRelayId(),
      kind: 'break',
      label: '쉬는 시간',
      subjectId: null,
      subjectColor: null,
      durationMin: 10,
    },
    {
      id: createRelayId(),
      kind: 'study',
      label: second?.name ?? '2교시 과목',
      subjectId: second?.id ?? null,
      subjectColor: second ? tagColorValue(second.color, 'light') : '#0CA678',
      durationMin: 50,
    },
  ];

  return [
    {
      id: createRelayId(),
      name: '기본 2과목 릴레이',
      steps,
      autoAdvance: false,
      updatedAt: now,
    },
  ];
}

function normalizeSteps(raw: unknown): RelayStep[] {
  if (!Array.isArray(raw)) return [];
  const out: RelayStep[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const kind: RelayStepKind = obj.kind === 'break' ? 'break' : 'study';
    const label = String(obj.label ?? (kind === 'break' ? '쉬는 시간' : '과목')).trim().slice(0, 40);
    if (!label) continue;
    out.push({
      id: typeof obj.id === 'string' && obj.id ? obj.id : createRelayId(),
      kind,
      label,
      subjectId: typeof obj.subjectId === 'string' ? obj.subjectId : null,
      subjectColor: typeof obj.subjectColor === 'string' ? obj.subjectColor : null,
      durationMin: clampRelayMinutes(Number(obj.durationMin ?? (kind === 'study' ? 50 : 10)), kind),
    });
  }
  return out;
}

/** 기기에 저장된 코스를 읽는다. */
async function readDevice(
  userId: string | null,
): Promise<{ courses: RelayCourse[]; meta: SyncMeta }> {
  const key = storageKey(userId);
  const [raw, meta] = await Promise.all([AsyncStorage.getItem(key), readSyncMeta(key)]);
  let parsed: unknown = [];
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch {
    // 저장된 글자가 깨졌으면 읽을 수 있는 것이 없다.
  }
  const courses = (Array.isArray(parsed) ? (parsed as unknown[]) : [])
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      id: typeof c.id === 'string' && c.id ? c.id : createRelayId(),
      name: String(c.name ?? '릴레이 코스').trim().slice(0, 40) || '릴레이 코스',
      steps: normalizeSteps(c.steps),
      autoAdvance: Boolean(c.autoAdvance),
      updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
    }))
    .filter((c) => c.steps.length > 0);
  return { courses, meta };
}

/**
 * 코스를 기기에 저장한다. 지운 코스의 id 는 deletedIds 로 꼭 알려준다.
 * 저장하지 못하면 예외를 던진다.
 */
export async function saveRelayCourses(
  userId: string | null,
  courses: readonly RelayCourse[],
  deletedIds: readonly string[] = [],
): Promise<void> {
  const key = storageKey(userId);
  await withStoreLock(key, async () => {
    const { courses: stored, meta } = await readDevice(userId);
    const deleted = new Set([...meta.deleted, ...deletedIds]);
    await writeWithMeta(key, mergeLocalRows(stored, courses, deleted), {
      ...meta,
      deleted: [...deleted],
    });
  });
}

async function syncWithServer(userId: string): Promise<void> {
  await assertSignedInAs(userId);
  const { data, error: readError } = await supabase
    .from('study_relay_courses_v2')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });
  if (readError) throw toSyncError(readError);
  const server: RelayCourse[] = (data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    steps: normalizeSteps(row.steps),
    autoAdvance: row.auto_advance,
    updatedAt: row.updated_at,
  }));

  // 1) 서버에서 받은 내용을 기기 내용과 합쳐 기기에 저장한다.
  const key = storageKey(userId);
  const { courses, meta } = await withStoreLock(key, async () => {
    const device = await readDevice(userId);
    // 앱에서는 마지막 코스를 지울 수 없다. 그런데도 서버가 비어 있으면
    // 기기 내용을 지우지 않고 전부 다시 올린다.
    const synced = server.length > 0 ? { ...device.meta.synced } : {};
    const before: SyncMeta = { synced, deleted: device.meta.deleted };
    const merged = mergeRemoteRows(device.courses, server, before);
    for (const row of server) synced[row.id] = timeOf(row);
    await writeWithMeta(key, merged, before);
    return { courses: merged, meta: before };
  });

  // 2) 이 기기에서 지운 것을 서버에서도 지운다.
  let failed: SyncError | null = null;
  const toDelete = server.filter((c) => meta.deleted.includes(c.id)).map((c) => c.id);
  if (toDelete.length > 0) {
    const { error } = await supabase
      .from('study_relay_courses_v2')
      .delete()
      .eq('user_id', userId)
      .in('id', toDelete);
    if (error) failed = toSyncError(error);
  }
  const deletedDone = new Set(failed ? [] : meta.deleted);

  // 3) 서버에 없거나 기기 쪽이 더 최근인 것을 올린다.
  const result = await uploadRows(
    courses.filter((c) => needsUpload(c, meta)),
    (batch) =>
      supabase.from('study_relay_courses_v2').upsert(
        batch.map((c) => ({
          id: c.id,
          user_id: userId,
          name: c.name,
          steps: c.steps,
          auto_advance: c.autoAdvance,
          updated_at: new Date(timeOf(c)).toISOString(),
        })),
        { onConflict: 'user_id,id' },
      ),
  );
  failed ??= result.error;

  // 4) 성공한 것만 "서버에 있음"으로 적는다. 실패한 것은 다음번에 다시 시도한다.
  await withStoreLock(key, async () => {
    const latest = await readDevice(userId);
    const synced = { ...latest.meta.synced };
    for (const row of result.uploaded) synced[row.id] = timeOf(row);
    await writeWithMeta(key, latest.courses, {
      synced,
      deleted: latest.meta.deleted.filter((id) => !deletedDone.has(id)),
    });
  });

  if (failed) throw failed;
}

const runRelaySync = createSyncRunner('study-relay', syncWithServer);

/** 기기와 서버의 코스를 맞춘다. 맞추지 못하면 기기 내용은 그대로 두고 그 이유를 돌려준다. */
export async function syncRelayCourses(userId: string | null): Promise<SyncError | null> {
  return userId && !isDevMode() ? runRelaySync(userId) : null;
}

export async function loadRelayCourses(
  userId: string | null,
  fallbackSubjects: readonly StudySubject[] = [],
): Promise<{ courses: RelayCourse[]; error: SyncError | null }> {
  const error = await syncRelayCourses(userId);
  const { courses } = await readDevice(userId);
  return {
    courses: courses.length > 0 ? courses : createDefaultRelayCourses(fallbackSubjects),
    error,
  };
}

// ───────────────────────── 오프라인 모드 ↔ 로그인 ─────────────────────────

/** 오프라인 모드에서 저장하거나 지운 코스가 있는지 */
export async function hasOfflineRelayCourses(): Promise<boolean> {
  const { courses, meta } = await readDevice(DEV_USER_ID);
  return courses.length > 0 || meta.deleted.length > 0;
}

/** 오프라인 모드의 코스를 로그인한 계정의 기기 저장소로 옮긴다. 옮겼으면 true. */
export async function moveOfflineRelayCoursesTo(userId: string): Promise<boolean> {
  if (!(await hasOfflineRelayCourses())) return false;
  const offlineKey = storageKey(DEV_USER_ID);
  await withStoreLock(offlineKey, async () => {
    const { courses, meta } = await readDevice(DEV_USER_ID);
    await saveRelayCourses(userId, courses, meta.deleted);
    await removeWithMeta(offlineKey);
  });
  return true;
}

/** 해당 계정의 기기 내 릴레이 코스 저장소 및 동기화 메타데이터를 삭제한다. */
export async function clearRelayCoursesDeviceData(userId: string | null): Promise<void> {
  if (!userId) return;
  const key = storageKey(userId);
  await withStoreLock(key, async () => {
    await removeWithMeta(key);
  });
}

/** 로그인한 계정의 코스를 오프라인 모드 저장소로 복사한다. */
export async function copyRelayCoursesToOffline(userId: string): Promise<void> {
  await syncRelayCourses(userId);
  const { courses } = await readDevice(userId);
  const offlineKey = storageKey(DEV_USER_ID);
  await withStoreLock(offlineKey, async () => {
    const offline = await readDevice(DEV_USER_ID);
    await writeWithMeta(
      offlineKey,
      mergeLocalRows(offline.courses, courses, new Set()),
      emptySyncMeta(),
    );
  });
}
