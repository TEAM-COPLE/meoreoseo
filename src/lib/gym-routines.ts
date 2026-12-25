import { parseISODate } from './dates';
import type { Tables } from './database.types';
import {
  isWorkingSet,
  setLabel,
  trackingOf,
  type GymExercise,
  type GymSet,
  type Tracking,
  type WeightUnit,
} from './gym';
import type { GymWorkout } from './gym-history';

/** 루틴을 보여 주고 고르는 데 쓰는 계산 */

type Routine = Tables<'gym_routines'>;

/** 세트 하나를 하는 데 걸리는 시간(초). 버티는 종목은 적어 둔 시간을 쓴다 */
const SET_SECONDS = 40;
/** 다음 종목으로 옮겨서 준비하는 시간(초) */
const MOVE_SECONDS = 60;

/** 다 하는 데 걸릴 시간을 5분 단위로 어림한다. */
export function routineMinutes(exercises: readonly GymExercise[]): number {
  let seconds = 0;
  for (const entry of exercises) {
    seconds += MOVE_SECONDS;
    for (const set of entry.sets) seconds += (set.seconds ?? SET_SECONDS) + (entry.rest ?? 0);
  }
  return Math.max(5, Math.round(seconds / 300) * 5);
}

/** 목표 세트 하나를 짧게. 아직 무게를 정하지 않았으면 횟수만 적는다. 정한 것이 없으면 빈 글자 */
function goalLabel(set: GymSet, tracking: Tracking, unit: WeightUnit): string {
  if (tracking === 'weight' && !set.weight) return set.reps ? setLabel(set, 'reps', unit) : '';
  if (!set.weight && !set.reps && !set.seconds && !set.distance) return '';
  return setLabel(set, tracking, unit);
}

/** 종목 하나의 목표. 예: "3세트 · 8~12회", "60kg × 10, 70kg × 8, 80kg × 6" */
export function planLabel(entry: GymExercise): string {
  const tracking = trackingOf(entry);
  const labels = entry.sets
    .filter(isWorkingSet)
    .map((set) => goalLabel(set, tracking, entry.unit ?? 'kg'));
  const count = `${labels.length}세트`;
  if (labels.every((label) => label === labels[0])) {
    return labels[0] ? `${count} · ${labels[0]}` : count;
  }
  return labels.map((label) => label || '–').join(', ');
}

/** 루틴을 묶음별로 나눈다. 묶음도 루틴도 내가 정한 순서를 지킨다. */
export function groupRoutines(
  routines: readonly Routine[],
): { folder: string | null; routines: Routine[] }[] {
  const groups = new Map<string | null, Routine[]>();
  for (const routine of routines) {
    const list = groups.get(routine.folder);
    if (list) list.push(routine);
    else groups.set(routine.folder, [routine]);
  }
  return [...groups].map(([folder, list]) => ({ folder, routines: list }));
}

/** 같은 묶음 안에서 한 칸 위(-1)나 아래(1)로 옮긴다. 순서 번호가 바뀐 루틴만 돌려준다. */
export function moveRoutine(
  routines: readonly Routine[],
  id: string,
  direction: -1 | 1,
): Routine[] {
  const from = routines.findIndex((routine) => routine.id === id);
  const folder = routines[from]?.folder;
  let to = from + direction;
  while (routines[to] && routines[to].folder !== folder) to += direction;
  if (from < 0 || !routines[to]) return [];
  const next = [...routines];
  [next[from], next[to]] = [next[to], next[from]];
  return next.flatMap((routine, sort) => (routine.sort === sort ? [] : [{ ...routine, sort }]));
}

/**
 * 오늘 할 만한 루틴.
 * 1. 오늘 요일에 하기로 한 루틴이 있으면 그것
 * 2. 없으면 지난번에 한 루틴의 다음 차례 (같은 묶음 안에서 돌아간다)
 * 3. 루틴으로 운동한 적이 없으면 첫 번째 루틴
 * 오늘 이미 한 루틴은 권하지 않는다.
 */
export function suggestRoutines(
  routines: readonly Routine[],
  workouts: readonly GymWorkout[],
  today: string,
): { routine: Routine; reason: string }[] {
  if (routines.length === 0) return [];
  const doneToday = new Set(
    workouts.filter((workout) => workout.date === today).map((workout) => workout.routineId),
  );
  const weekday = parseISODate(today).getDay();
  const todays = routines.filter((routine) => routine.weekdays.includes(weekday));
  if (todays.length > 0) {
    return todays
      .filter((routine) => !doneToday.has(routine.id))
      .map((routine) => ({ routine, reason: '오늘 하는 루틴' }));
  }

  const byId = new Map(routines.map((routine) => [routine.id, routine]));
  const lastId = workouts.find((workout) => workout.routineId && byId.has(workout.routineId));
  const last = lastId?.routineId ? byId.get(lastId.routineId) : undefined;
  if (!last) return [{ routine: routines[0], reason: '내 루틴' }];
  const group = routines.filter((routine) => routine.folder === last.folder);
  const next = group[(group.indexOf(last) + 1) % group.length];
  return doneToday.has(next.id) ? [] : [{ routine: next, reason: '다음 차례' }];
}
