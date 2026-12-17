import AsyncStorage from '@react-native-async-storage/async-storage';

import type { TimetableCourse, TimetableSemester } from './timetable';

export type GpaScale = '4.5' | '4.3';

export type GpaGrade =
  | 'A+'
  | 'A0'
  | 'A-'
  | 'B+'
  | 'B0'
  | 'B-'
  | 'C+'
  | 'C0'
  | 'C-'
  | 'D+'
  | 'D0'
  | 'D-'
  | 'F'
  | 'P'
  | 'NP';

export const GPA_GRADES_45: readonly GpaGrade[] = [
  'A+',
  'A0',
  'B+',
  'B0',
  'C+',
  'C0',
  'D+',
  'D0',
  'F',
  'P',
  'NP',
];

export const GPA_GRADES_43: readonly GpaGrade[] = [
  'A+',
  'A0',
  'A-',
  'B+',
  'B0',
  'B-',
  'C+',
  'C0',
  'C-',
  'D+',
  'D0',
  'D-',
  'F',
  'P',
  'NP',
];

const GRADE_POINTS_45: Record<GpaGrade, number | null> = {
  'A+': 4.5,
  A0: 4.0,
  'A-': 3.7,
  'B+': 3.5,
  B0: 3.0,
  'B-': 2.7,
  'C+': 2.5,
  C0: 2.0,
  'C-': 1.7,
  'D+': 1.5,
  D0: 1.0,
  'D-': 0.7,
  F: 0.0,
  P: null,
  NP: null,
};

const GRADE_POINTS_43: Record<GpaGrade, number | null> = {
  'A+': 4.3,
  A0: 4.0,
  'A-': 3.7,
  'B+': 3.3,
  B0: 3.0,
  'B-': 2.7,
  'C+': 2.3,
  C0: 2.0,
  'C-': 1.7,
  'D+': 1.3,
  D0: 1.0,
  'D-': 0.7,
  F: 0.0,
  P: null,
  NP: null,
};

export type CourseGradeEntry = {
  grade: GpaGrade | null;
  isMajor: boolean;
  /** 시간표 과목 학점과 다르게 계산하고 싶을 때만 사용 */
  creditsOverride?: number;
};

/** 시간표에 등록되지 않은 과목(e.g. 사이버강의·현장실습 등)을 학점 계산기에 직접 추가한 항목 */
export type ExtraGpaCourse = {
  id: string;
  semesterId: string;
  name: string;
  credits: number;
  grade: GpaGrade | null;
  isMajor: boolean;
};

export type GpaStore = {
  scale: GpaScale;
  /** key: TimetableCourse.id */
  entries: Record<string, CourseGradeEntry>;
  extras: ExtraGpaCourse[];
};

export type GpaSummary = {
  /** 전체 평점 (평점 산입 학점이 0이면 null) */
  gpa: number | null;
  /** 전공 평점 (전공 평점 산입 학점이 0이면 null) */
  majorGpa: number | null;
  /** 취득 학점 (P 포함, F/NP/미입력 제외) */
  earnedCredits: number;
  /** 평점 계산에 반영된 학점 (P/NP/미입력 제외, F 포함) */
  gradedCredits: number;
  /** 전공 평점 계산에 반영된 학점 */
  majorGradedCredits: number;
  /** 성적이 입력된 과목 수 */
  gradedCount: number;
  /** 전체 과목 수 */
  totalCount: number;
};

const DEFAULT_STORE: GpaStore = {
  scale: '4.5',
  entries: {},
  extras: [],
};

function storageKey(userId: string | null): string {
  return `meoreoseo:timetable_gpa_v1:${userId ?? 'guest'}`;
}

export function getGradesForScale(scale: GpaScale): readonly GpaGrade[] {
  return scale === '4.3' ? GPA_GRADES_43 : GPA_GRADES_45;
}

export function getMaxScaleValue(scale: GpaScale): number {
  return scale === '4.3' ? 4.3 : 4.5;
}

export function gradeToPoint(grade: GpaGrade | null, scale: GpaScale): number | null {
  if (!grade) return null;
  return scale === '4.3' ? GRADE_POINTS_43[grade] : GRADE_POINTS_45[grade];
}

export function createExtraGpaId(): string {
  return `gpa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function loadGpaStore(userId: string | null): Promise<GpaStore> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return { ...DEFAULT_STORE, entries: {}, extras: [] };
    const parsed = JSON.parse(raw) as Partial<GpaStore>;
    return {
      scale: parsed.scale === '4.3' ? '4.3' : '4.5',
      entries:
        parsed.entries && typeof parsed.entries === 'object' ? parsed.entries : {},
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
    };
  } catch {
    return { ...DEFAULT_STORE, entries: {}, extras: [] };
  }
}

export async function saveGpaStore(userId: string | null, store: GpaStore): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

type CalcItem = {
  credits: number;
  grade: GpaGrade | null;
  isMajor: boolean;
};

function summarizeItems(items: CalcItem[], scale: GpaScale): GpaSummary {
  let totalPoints = 0;
  let gradedCredits = 0;
  let majorPoints = 0;
  let majorGradedCredits = 0;
  let earnedCredits = 0;
  let gradedCount = 0;

  for (const item of items) {
    const credits = Number.isFinite(item.credits) && item.credits > 0 ? item.credits : 0;
    if (!item.grade) continue;

    gradedCount += 1;

    if (item.grade === 'P') {
      earnedCredits += credits;
      continue;
    }
    if (item.grade === 'NP') {
      continue;
    }

    const pt = gradeToPoint(item.grade, scale);
    if (pt === null) continue;

    gradedCredits += credits;
    totalPoints += pt * credits;

    if (item.grade !== 'F') {
      earnedCredits += credits;
    }

    if (item.isMajor) {
      majorGradedCredits += credits;
      majorPoints += pt * credits;
    }
  }

  return {
    gpa: gradedCredits > 0 ? Math.round((totalPoints / gradedCredits) * 100) / 100 : null,
    majorGpa:
      majorGradedCredits > 0
        ? Math.round((majorPoints / majorGradedCredits) * 100) / 100
        : null,
    earnedCredits: Math.round(earnedCredits * 10) / 10,
    gradedCredits: Math.round(gradedCredits * 10) / 10,
    majorGradedCredits: Math.round(majorGradedCredits * 10) / 10,
    gradedCount,
    totalCount: items.length,
  };
}

export function calculateSemesterGpa(
  semesterId: string,
  courses: TimetableCourse[],
  gpaStore: GpaStore,
): GpaSummary {
  const items: CalcItem[] = [];

  for (const c of courses) {
    if (c.semesterId !== semesterId) continue;
    const entry = gpaStore.entries[c.id];
    items.push({
      credits:
        typeof entry?.creditsOverride === 'number' ? entry.creditsOverride : c.credits,
      grade: entry?.grade ?? null,
      isMajor: entry?.isMajor ?? false,
    });
  }

  for (const ex of gpaStore.extras) {
    if (ex.semesterId !== semesterId) continue;
    items.push({
      credits: ex.credits,
      grade: ex.grade,
      isMajor: ex.isMajor,
    });
  }

  return summarizeItems(items, gpaStore.scale);
}

export function calculateCumulativeGpa(
  semesters: TimetableSemester[],
  courses: TimetableCourse[],
  gpaStore: GpaStore,
): GpaSummary {
  const semesterIds = new Set(semesters.map((s) => s.id));
  const items: CalcItem[] = [];

  for (const c of courses) {
    if (!semesterIds.has(c.semesterId)) continue;
    const entry = gpaStore.entries[c.id];
    items.push({
      credits:
        typeof entry?.creditsOverride === 'number' ? entry.creditsOverride : c.credits,
      grade: entry?.grade ?? null,
      isMajor: entry?.isMajor ?? false,
    });
  }

  for (const ex of gpaStore.extras) {
    if (!semesterIds.has(ex.semesterId)) continue;
    items.push({
      credits: ex.credits,
      grade: ex.grade,
      isMajor: ex.isMajor,
    });
  }

  return summarizeItems(items, gpaStore.scale);
}

export function formatGpa(gpa: number | null): string {
  return gpa === null ? '-' : gpa.toFixed(2);
}
