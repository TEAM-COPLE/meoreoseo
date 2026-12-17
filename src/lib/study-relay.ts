import AsyncStorage from '@react-native-async-storage/async-storage';

import { isDevMode } from './auth';
import type { StudySubject } from './study';
import { supabase } from './supabase';
import { tagColorValue } from './tags';

/**
 * 과목 릴레이 코스 데이터 모델 & 저장소.
 *
 * - 현재 과목 → 쉬는 시간 → 다음 과목 순서와 각 구간 시간을 사용자가 자유롭게 커스터마이징한다.
 * - 로컬 우선(AsyncStorage)으로 즉시 저장되며, 로그인 시 Supabase `study_relay_courses`와 동기화한다.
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

export async function loadRelayCourses(
  userId: string | null,
  fallbackSubjects: readonly StudySubject[] = [],
): Promise<RelayCourse[]> {
  let localCourses: RelayCourse[] = [];
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw) as unknown[];
      if (Array.isArray(parsed)) {
        localCourses = parsed
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            id: typeof c.id === 'string' && c.id ? c.id : createRelayId(),
            name: String(c.name ?? '릴레이 코스').trim().slice(0, 40) || '릴레이 코스',
            steps: normalizeSteps(c.steps),
            autoAdvance: Boolean(c.autoAdvance),
            updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString(),
          }))
          .filter((c) => c.steps.length > 0);
      }
    }
  } catch {
    localCourses = [];
  }

  if (userId && !isDevMode()) {
    try {
      const { data, error } = await supabase
        .from('study_relay_courses')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
      if (!error && data && data.length > 0) {
        const remote: RelayCourse[] = data
          .map((row) => ({
            id: row.id,
            name: row.name,
            steps: normalizeSteps(row.steps),
            autoAdvance: row.auto_advance,
            updatedAt: row.updated_at,
          }))
          .filter((c) => c.steps.length > 0);
        if (remote.length > 0) {
          await AsyncStorage.setItem(storageKey(userId), JSON.stringify(remote)).catch(() => {});
          return remote;
        }
      }
    } catch {
      // 마이그레이션 미적용 또는 오프라인 시 로컬 데이터 그대로 사용
    }
  }

  if (localCourses.length > 0) return localCourses;
  return createDefaultRelayCourses(fallbackSubjects);
}

export async function saveRelayCourses(
  userId: string | null,
  courses: RelayCourse[],
): Promise<void> {
  await AsyncStorage.setItem(storageKey(userId), JSON.stringify(courses)).catch(() => {});
}

export async function upsertRelayCourseRemote(
  userId: string | null,
  course: RelayCourse,
): Promise<void> {
  if (!userId || isDevMode()) return;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(course.id);
  if (!isUuid) return;
  try {
    await supabase.from('study_relay_courses').upsert({
      id: course.id,
      user_id: userId,
      name: course.name,
      steps: course.steps,
      auto_advance: course.autoAdvance,
      updated_at: course.updatedAt,
    });
  } catch {
    // 오프라인/미마이그레이션 환경에서는 로컬 저장만 유지
  }
}

export async function deleteRelayCourseRemote(
  userId: string | null,
  courseId: string,
): Promise<void> {
  if (!userId || isDevMode()) return;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId);
  if (!isUuid) return;
  try {
    await supabase
      .from('study_relay_courses')
      .delete()
      .eq('id', courseId)
      .eq('user_id', userId);
  } catch {
    // ignore
  }
}
