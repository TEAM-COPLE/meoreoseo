import { formatTimeString, type ClockFormat } from './clock-format';
import type { Tables } from './database.types';
import { formatDate, parseISODate } from './dates';

/**
 * 시험·과제 D-day 계산.
 * 화면과 알림이 같은 계산을 쓰도록 순수한 함수만 모아 둔다.
 */

export type Exam = Tables<'exams'>;
export type ExamKind = Exam['kind'];

export const EXAM_KINDS: readonly { value: ExamKind; label: string }[] = [
  { value: 'exam', label: '시험' },
  { value: 'assignment', label: '과제' },
];

export function examKindLabel(kind: ExamKind): string {
  return kind === 'assignment' ? '과제' : '시험';
}

/** 오늘부터 그날까지 남은 날수. 오늘이면 0, 지났으면 음수 */
export function daysUntil(date: string, today: string): number {
  // 서머타임이 있는 나라에서는 하루가 23~25시간일 수 있어 반올림한다.
  return Math.round((parseISODate(date).getTime() - parseISODate(today).getTime()) / 86_400_000);
}

/** 예: 'D-7', 'D-DAY', 'D+2' */
export function ddayLabel(days: number): string {
  if (days === 0) return 'D-DAY';
  return days > 0 ? `D-${days}` : `D+${-days}`;
}

type Schedulable = Pick<Exam, 'kind' | 'due_date' | 'done'>;

/**
 * 아직 챙겨야 하는지.
 * 시험은 날짜가 지나면 끝난 것으로 보고, 과제는 늦게라도 낼 수 있어서 끝냈다고 표시할 때까지 남겨 둔다.
 */
export function isUpcomingExam(exam: Schedulable, today: string): boolean {
  if (exam.done) return false;
  return exam.kind === 'assignment' || exam.due_date >= today;
}

type Sortable = Pick<Exam, 'due_date' | 'due_time' | 'created_at'>;

/** 날짜가 빠른 순. 같은 날이면 시각이 빠른 순이고, 시각이 없는 것은 뒤로 간다. */
function compareExams(a: Sortable, b: Sortable): number {
  return (
    a.due_date.localeCompare(b.due_date) ||
    (a.due_time ?? '99').localeCompare(b.due_time ?? '99') ||
    a.created_at.localeCompare(b.created_at)
  );
}

/** 다가오는 것(가까운 순)과 지난 것(최근 순)으로 나눈다. */
export function splitExams(
  exams: readonly Exam[],
  today: string,
): { upcoming: Exam[]; past: Exam[] } {
  const upcoming = exams.filter((exam) => isUpcomingExam(exam, today)).sort(compareExams);
  const past = exams
    .filter((exam) => !isUpcomingExam(exam, today))
    .sort((a, b) => compareExams(b, a));
  return { upcoming, past };
}

/** 예: '1월 4일 (월) 14:30' */
export function examWhen(
  exam: Pick<Exam, 'due_date' | 'due_time'>,
  clockFormat?: ClockFormat,
): string {
  const time = exam.due_time ? ` ${formatTimeString(exam.due_time, clockFormat)}` : '';
  return `${formatDate(exam.due_date)}${time}`;
}
