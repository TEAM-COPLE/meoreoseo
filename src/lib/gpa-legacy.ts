import AsyncStorage from '@react-native-async-storage/async-storage';

import { gradeOptions, type GpaScale, type GradeCourse, type GradeCourseValues } from './grades';
import { loadTimetableStore } from './timetable';

/**
 * 예전 "학점 평점 계산기"(시간표 안에 있던 창)에 적어 둔 성적을 새 성적 화면으로 옮긴다.
 * 예전 성적은 이 기기 안에만 저장돼 있었다. 옮긴 뒤에도 원본은 지우지 않는다.
 */

type LegacyStore = {
  scale?: string;
  /** 시간표 과목 id → 적어 둔 성적 */
  entries?: Record<string, { grade?: string | null; isMajor?: boolean; creditsOverride?: number }>;
  /** 시간표에 없어서 직접 추가한 과목 */
  extras?: {
    id: string;
    semesterId: string;
    name: string;
    credits: number;
    grade: string | null;
    isMajor?: boolean;
  }[];
};

const legacyKey = (userId: string) => `meoreoseo:timetable_gpa_v1:${userId}`;
const doneKey = (userId: string) => `meoreoseo:grades_legacy_imported_v1:${userId}`;

/** 아직 옮기지 않은 예전 성적을 읽는다. 옮길 것이 없으면 null */
export async function readLegacyGrades(
  userId: string,
  existing: readonly GradeCourse[],
): Promise<{ courses: GradeCourseValues[]; scale: GpaScale } | null> {
  const [raw, done] = await Promise.all([
    AsyncStorage.getItem(legacyKey(userId)),
    AsyncStorage.getItem(doneKey(userId)),
  ]);
  if (!raw || done) return null;

  let legacy: LegacyStore;
  try {
    legacy = JSON.parse(raw) as LegacyStore;
  } catch {
    return null;
  }

  const timetable = await loadTimetableStore(userId);
  const semesterNames = new Map(timetable.semesters.map((s) => [s.id, s.name.trim().slice(0, 40)]));
  // 이미 새 화면에 있는 과목(다른 기기에서 옮긴 것 포함)은 두 번 넣지 않는다.
  const known = new Set(
    existing.filter((c) => c.level === 'college').map((c) => `${c.semester}|${c.name}`),
  );
  const courses: GradeCourseValues[] = [];

  function add(
    sourceId: string,
    semesterId: string,
    name: string,
    credits: number,
    grade: string | null,
    isMajor: boolean,
  ) {
    const semester = semesterNames.get(semesterId) || '학기 미정';
    const safeName = name.trim().slice(0, 60);
    const key = `${semester}|${safeName}`;
    if (!safeName || known.has(key)) return;
    known.add(key);
    // 4.3 만점 목록이 가장 넓으므로 그 안에 있는 성적만 받아들인다.
    const valid = gradeOptions('college', 'general', '4.3')[0].grades;
    courses.push({
      level: 'college',
      semester,
      name: safeName,
      kind: isMajor ? 'major' : 'general',
      credits: Number.isFinite(credits) ? Math.max(0, Math.min(12, credits)) : 3,
      grade: grade !== null && valid.includes(grade) ? grade : null,
      score: null,
      source_id: sourceId.slice(0, 80),
    });
  }

  for (const course of timetable.courses) {
    const entry = legacy.entries?.[course.id];
    if (!entry?.grade) continue;
    add(
      course.id,
      course.semesterId,
      course.name,
      entry.creditsOverride ?? course.credits,
      entry.grade,
      entry.isMajor ?? false,
    );
  }
  for (const extra of Array.isArray(legacy.extras) ? legacy.extras : []) {
    add(
      extra.id,
      extra.semesterId,
      extra.name,
      Number(extra.credits),
      extra.grade,
      extra.isMajor ?? false,
    );
  }

  return { courses, scale: legacy.scale === '4.3' ? '4.3' : '4.5' };
}

/** 다 옮겼다고 표시한다. 옮긴 과목을 나중에 지워도 다시 생기지 않는다. */
export async function markLegacyGradesImported(userId: string): Promise<void> {
  await AsyncStorage.setItem(doneKey(userId), '1');
}
