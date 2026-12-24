import type { Tables } from './database.types';

/**
 * 성적 정리에 쓰는 이름표와 평균 계산.
 * 화면이나 저장소와 상관없는 순수한 계산만 모아 두었다.
 */

export type GradeCourse = Tables<'grade_courses'>;
export type GradeSettings = Tables<'grade_settings'>;

/** 학생 구분: 중학생 / 고등학생 / 대학생 */
export type GradeLevel = GradeCourse['level'];
/** 과목 종류: 보통 / 대학 전공 / 중학교 체육·예술 */
export type GradeKind = GradeCourse['kind'];
/** 대학교 학점 만점 */
export type GpaScale = GradeSettings['gpa_scale'];

/** 과목을 저장할 때 넣는 값 */
export type GradeCourseValues = Omit<GradeCourse, 'id' | 'user_id' | 'created_at'>;

export const GRADE_LEVELS: readonly { value: GradeLevel; label: string }[] = [
  { value: 'middle', label: '중학생' },
  { value: 'high', label: '고등학생' },
  { value: 'college', label: '대학생' },
];

/** 중·고등학교는 학기가 여섯 개로 정해져 있다. */
export const SCHOOL_SEMESTERS: readonly string[] = [
  '1학년 1학기',
  '1학년 2학기',
  '2학년 1학기',
  '2학년 2학기',
  '3학년 1학기',
  '3학년 2학기',
];

// ───────────────────────── 고를 수 있는 성적 ─────────────────────────

const ACHIEVEMENTS = ['A', 'B', 'C', 'D', 'E'] as const;

/** 2025학년도 고1부터 쓰는 5등급제 */
export const HIGH_RANKS = ['1', '2', '3', '4', '5'] as const;

const COLLEGE_GRADES_45 = ['A+', 'A0', 'B+', 'B0', 'C+', 'C0', 'D+', 'D0', 'F', 'P', 'NP'];
const COLLEGE_GRADES_43 = [
  'A+', 'A0', 'A-', 'B+', 'B0', 'B-', 'C+', 'C0', 'C-', 'D+', 'D0', 'D-', 'F', 'P', 'NP',
];

/** 성적 고르기 버튼 묶음. 제목(label)이 있으면 버튼 위에 작게 보여 준다. */
export type GradeOptionGroup = { label?: string; grades: readonly string[] };

export function gradeOptions(
  level: GradeLevel,
  kind: GradeKind,
  scale: GpaScale,
): GradeOptionGroup[] {
  if (level === 'middle') {
    return [{ grades: kind === 'arts' ? ['A', 'B', 'C', 'P'] : [...ACHIEVEMENTS, 'P'] }];
  }
  if (level === 'high') {
    return [
      { label: '석차등급 (평균에 들어가요)', grades: HIGH_RANKS },
      { label: '등급이 없는 과목 (평균에서 빠져요)', grades: [...ACHIEVEMENTS, 'P'] },
    ];
  }
  return [{ grades: scale === '4.3' ? COLLEGE_GRADES_43 : COLLEGE_GRADES_45 }];
}

/** 화면에 보여 줄 성적 글자. 고등학교 '1' 은 '1등급'으로 바꾼다. */
export function gradeLabel(level: GradeLevel, grade: string | null): string {
  if (grade === null) return '미입력';
  return level === 'high' && isRank(grade) ? `${grade}등급` : grade;
}

function isRank(grade: string): boolean {
  return (HIGH_RANKS as readonly string[]).includes(grade);
}

/** 중학교 원점수를 성취도로 바꾼다. 보통 과목은 90·80·70·60점, 체육·예술은 80·60점이 기준이다. */
export function achievementFromScore(score: number, kind: GradeKind): string {
  if (kind === 'arts') return score >= 80 ? 'A' : score >= 60 ? 'B' : 'C';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'E';
}

// ───────────────────────── 평균 계산 ─────────────────────────

const ACHIEVEMENT_POINTS: Record<string, number> = { A: 5, B: 4, C: 3, D: 2, E: 1 };
const ARTS_POINTS: Record<string, number> = { A: 3, B: 2, C: 1 };

const COLLEGE_POINTS: Record<GpaScale, Record<string, number>> = {
  '4.5': {
    'A+': 4.5, A0: 4, 'A-': 3.7, 'B+': 3.5, B0: 3, 'B-': 2.7,
    'C+': 2.5, C0: 2, 'C-': 1.7, 'D+': 1.5, D0: 1, 'D-': 0.7, F: 0,
  },
  '4.3': {
    'A+': 4.3, A0: 4, 'A-': 3.7, 'B+': 3.3, B0: 3, 'B-': 2.7,
    'C+': 2.3, C0: 2, 'C-': 1.7, 'D+': 1.3, D0: 1, 'D-': 0.7, F: 0,
  },
};

type CalcCourse = Pick<GradeCourse, 'kind' | 'credits' | 'grade' | 'score'>;

/**
 * 가중 평균을 소수 둘째 자리까지 반올림한다. 넣을 과목이 없으면 null.
 * 0.1 단위 값들을 정수로 바꿔 더해서 소수 계산 오차가 생기지 않게 한다.
 */
function weightedAverage(items: { value: number; weight: number }[]): number | null {
  let sum = 0;
  let weights = 0;
  for (const { value, weight } of items) {
    const w = Math.round(weight * 10);
    if (!(w > 0)) continue;
    sum += Math.round(value * 10) * w;
    weights += w;
  }
  return weights > 0 ? Math.round((sum * 10) / weights) / 100 : null;
}

/** 원점수를 적은 과목들의 평균 */
function scoreAverage(courses: readonly CalcCourse[]): number | null {
  return weightedAverage(
    courses.flatMap((c) => (c.score === null ? [] : [{ value: c.score, weight: 1 }])),
  );
}

/** 성취도 평균처럼 "과목마다 똑같은 비중"으로 계산한다. 표에 없는 성적(P, 미입력)은 뺀다. */
function plainAverage(courses: readonly CalcCourse[], points: Record<string, number>) {
  return weightedAverage(
    courses.flatMap((c) => {
      const value = c.grade === null ? undefined : points[c.grade];
      return value === undefined ? [] : [{ value, weight: 1 }];
    }),
  );
}

/** 중학교: 보통 과목은 A=5 … E=1, 체육·예술은 A=3 … C=1 로 바꿔 평균을 낸다. */
export function summarizeMiddle(courses: readonly CalcCourse[]) {
  return {
    average: plainAverage(courses.filter((c) => c.kind !== 'arts'), ACHIEVEMENT_POINTS),
    artsAverage: plainAverage(courses.filter((c) => c.kind === 'arts'), ARTS_POINTS),
    scoreAverage: scoreAverage(courses),
  };
}

/** 고등학교: (등급 × 학점)의 합 ÷ 학점의 합. 등급이 없는 과목은 뺀다. */
export function summarizeHigh(courses: readonly CalcCourse[]) {
  const ranked = courses.filter((c) => c.grade !== null && isRank(c.grade));
  return {
    average: weightedAverage(ranked.map((c) => ({ value: Number(c.grade), weight: c.credits }))),
    rankedCredits: sumCredits(ranked),
    scoreAverage: scoreAverage(courses),
  };
}

/**
 * 대학교: (평점 × 학점)의 합 ÷ 학점의 합.
 * P·NP 는 평점에서 빠지고, F 는 0점으로 들어간다. 취득 학점은 F·NP·미입력을 뺀 학점이다.
 */
export function summarizeCollege(courses: readonly CalcCourse[], scale: GpaScale) {
  const points = COLLEGE_POINTS[scale];
  const average = (list: readonly CalcCourse[]) =>
    weightedAverage(
      list.flatMap((c) => {
        const value = c.grade === null ? undefined : points[c.grade];
        return value === undefined ? [] : [{ value, weight: c.credits }];
      }),
    );
  return {
    average: average(courses),
    majorAverage: average(courses.filter((c) => c.kind === 'major')),
    earnedCredits: sumCredits(
      courses.filter((c) => c.grade !== null && c.grade !== 'F' && c.grade !== 'NP'),
    ),
  };
}

function sumCredits(courses: readonly CalcCourse[]): number {
  return Math.round(courses.reduce((sum, c) => sum + c.credits, 0) * 10) / 10;
}

/** 학생 구분에 맞는 대표 평균 하나 (학기 버튼과 시간표에 작게 보여 줄 때 쓴다) */
export function mainAverage(
  level: GradeLevel,
  courses: readonly CalcCourse[],
  scale: GpaScale,
): number | null {
  if (level === 'middle') return summarizeMiddle(courses).average;
  if (level === 'high') return summarizeHigh(courses).average;
  return summarizeCollege(courses, scale).average;
}

export function formatAverage(value: number | null): string {
  return value === null ? '-' : value.toFixed(2);
}

// ───────────────────────── 학기 순서 ─────────────────────────

const TERM_ORDER: Record<string, number> = { '1': 1, 여름: 2, '2': 3, 겨울: 4 };

/** '2026년 2학기', '2026-2', '3학년 1학기'에서 순서를 읽는다. 읽을 수 없는 이름은 맨 뒤로 보낸다. */
function semesterOrder(name: string): number {
  const m = name.match(/(\d{4}|\d(?=\s*학년))\s*(?:학년도|학년|년)?[\s\-./]*(1|2|여름|겨울)/);
  return m ? Number(m[1]) * 10 + TERM_ORDER[m[2]] : Number.MAX_SAFE_INTEGER;
}

/** 학기 이름을 겹치지 않게 모아 오래된 순서로 정렬한다. */
export function sortSemesters(names: readonly string[]): string[] {
  return [...new Set(names)].sort(
    (a, b) => semesterOrder(a) - semesterOrder(b) || (a < b ? -1 : a > b ? 1 : 0),
  );
}
