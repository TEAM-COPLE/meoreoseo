import { addDays, parseISODate } from './dates';
import type { Tables } from './database.types';
import {
  estimateOneRm,
  formatClock,
  formatDistance,
  formatVolume,
  formatWeight,
  isWorkingSet,
  sessionTotals,
  setVolume,
  trackingOf,
  type GymExercise,
  type GymSet,
  type SetKind,
  type Tracking,
  type WeightUnit,
} from './gym';
import {
  builtInExercise,
  groupLabel,
  groupOf,
  isMuscle,
  type ExerciseCatalog,
  type Muscle,
  type MuscleGroup,
} from './gym-exercises';
import { effectiveMinutes } from './workouts';

/**
 * 지난 운동 기록에서 뽑아내는 것들: 종목별 기록, 최고 기록, 기간별 합계, 근육별 세트 수.
 * 서버에 따로 저장하지 않고, 운동 기록을 읽어 앱에서 계산한다.
 */

/** 헬스 계산에 필요한 운동 기록의 칸들 */
export type HistoryRow = Pick<
  Tables<'workouts'>,
  | 'id'
  | 'workout_date'
  | 'created_at'
  | 'started_at'
  | 'title'
  | 'activity'
  | 'sets'
  | 'exercises'
  | 'duration_minutes'
  | 'routine_id'
>;

export type GymWorkout = {
  id: string;
  date: string;
  /** 같은 날 여러 번 했을 때 순서를 정하는 시각 */
  at: string;
  title: string;
  exercises: readonly GymExercise[];
  minutes: number;
  routineId: string | null;
};

/** 한 종목을 어느 날 어떻게 했는지 */
export type ExerciseSession = {
  workoutId: string;
  date: string;
  title: string;
  entry: GymExercise;
  /** 그날 몇 번째로 한 종목인지 (0부터) */
  entryIndex: number;
};

/** 이 종목을 몇 번 했는지. 하루에 두 번 나눠 넣었어도 운동 한 번으로 센다. */
export function timesDone(sessions: readonly ExerciseSession[]): number {
  return new Set(sessions.map((session) => session.workoutId)).size;
}

// ───────────────────────── 최고 기록 ─────────────────────────

export type RecordKind =
  | 'weight'
  | 'oneRm'
  | 'setVolume'
  | 'assist'
  | 'reps'
  | 'seconds'
  | 'distance'
  | 'speed'
  | 'volume';

export const RECORD_LABELS: Record<RecordKind, string> = {
  weight: '최고 무게',
  oneRm: '추정 1RM',
  setVolume: '한 세트 볼륨',
  assist: '가장 적은 도움',
  reps: '최다 횟수',
  seconds: '최장 시간',
  distance: '최장 거리',
  speed: '최고 속도',
  volume: '하루 볼륨',
};

/** 종목마다 재는 최고 기록. 앞에 있는 것이 더 중요하다. 'volume' 만 세트가 아니라 하루 합계다. */
export const RECORD_KINDS: Record<Tracking, readonly RecordKind[]> = {
  weight: ['weight', 'oneRm', 'setVolume', 'volume'],
  bodyweight: ['weight', 'reps', 'volume'],
  assisted: ['assist', 'reps'],
  reps: ['reps'],
  time: ['seconds'],
  'weight-time': ['weight', 'seconds'],
  cardio: ['distance', 'seconds', 'speed'],
  carry: ['weight', 'distance'],
};

export type Best = {
  value: number;
  /** 그 기록을 세운 세트. 하루 볼륨은 세트가 없다 */
  set: GymSet | null;
  workoutId: string;
  date: string;
};

export type Bests = ReadonlyMap<RecordKind, Best>;

export type RecordHit = {
  exercise: string;
  name: string;
  tracking: Tracking;
  unit: 'kg' | 'lb';
  kind: RecordKind;
  value: number;
  /** 그전까지의 최고 기록 */
  previous: number;
  /** 몇 번째 종목의 몇 번째 세트인지 (하루 볼륨이면 set 이 null) */
  entryIndex: number;
  setIndex: number | null;
};

/** 최고 기록의 값을 글자로. 예: "80kg", "12회", "1:30", "10.5km/h" */
export function formatRecord(
  kind: RecordKind,
  value: number,
  tracking: Tracking,
  unit: WeightUnit,
): string {
  switch (kind) {
    case 'weight':
    case 'oneRm':
      return formatWeight(Math.round(value * 10) / 10, unit);
    case 'setVolume':
    case 'volume':
      return formatVolume(value, unit);
    case 'assist':
      // 도움받은 무게는 음수로 담겨 있다(recordValue 참고).
      return value === 0 ? '도움 없이' : `${formatWeight(-value, unit)} 도움`;
    case 'reps':
      return `${value}회`;
    case 'seconds':
      return formatClock(value);
    case 'distance':
      return formatDistance(value, tracking);
    case 'speed':
      return `${Math.round(value * 10) / 10}km/h`;
  }
}

/** 짧게 뛴 거리로 최고 속도가 나오지 않게 하는 최소 거리(km) */
const MIN_SPEED_DISTANCE = 0.4;

/** 세트 하나가 그 종류의 기록으로 얼마인지. 해당하지 않으면 null (숫자가 클수록 좋은 기록) */
export function recordValue(kind: RecordKind, set: GymSet, tracking: Tracking): number | null {
  switch (kind) {
    case 'weight':
      return set.weight ? set.weight : null;
    case 'oneRm':
      return estimateOneRm(set.weight ?? 0, set.reps ?? 0);
    case 'setVolume': {
      const volume = setVolume(set, tracking);
      return volume > 0 ? volume : null;
    }
    case 'assist':
      // 도움받은 무게는 적을수록 잘한 것이라 음수로 바꿔 비교한다.
      return set.reps ? -(set.weight ?? 0) : null;
    case 'reps':
      return set.reps ? set.reps : null;
    case 'seconds':
      return set.seconds ? set.seconds : null;
    case 'distance':
      return set.distance ? set.distance : null;
    case 'speed':
      return set.distance && set.seconds && set.distance >= MIN_SPEED_DISTANCE
        ? set.distance / (set.seconds / 3600)
        : null;
    case 'volume':
      return null;
  }
}

/** 한 종목의 세트들에서 종류마다 가장 좋은 세트를 찾는다. 워밍업은 빼고, 같은 값이면 먼저 한 세트를 고른다. */
export function bestSets(
  sets: readonly GymSet[],
  tracking: Tracking,
): Map<RecordKind, { value: number; setIndex: number | null }> {
  const result = new Map<RecordKind, { value: number; setIndex: number | null }>();
  for (const kind of RECORD_KINDS[tracking]) {
    if (kind === 'volume') {
      const volume = sets
        .filter(isWorkingSet)
        .reduce((sum, set) => sum + setVolume(set, tracking), 0);
      if (volume > 0) result.set(kind, { value: volume, setIndex: null });
      continue;
    }
    sets.forEach((set, setIndex) => {
      if (!isWorkingSet(set)) return;
      const value = recordValue(kind, set, tracking);
      const current = result.get(kind);
      if (value !== null && (!current || value > current.value + 1e-6)) {
        result.set(kind, { value, setIndex });
      }
    });
  }
  return result;
}

/**
 * 이번 세트들이 지금까지의 최고 기록을 넘었는지 찾는다.
 * 처음 해 본 종목은 비교할 기록이 없으므로 아무것도 돌려주지 않는다.
 */
export function findRecords(
  entry: GymExercise,
  entryIndex: number,
  bests: Bests | undefined,
): RecordHit[] {
  if (!bests) return [];
  const tracking = trackingOf(entry);
  const hits: RecordHit[] = [];
  for (const [kind, { value, setIndex }] of bestSets(entry.sets, tracking)) {
    const previous = bests.get(kind);
    if (!previous || value <= previous.value + 1e-6) continue;
    hits.push({
      exercise: entry.exercise,
      name: entry.name,
      tracking,
      unit: entry.unit ?? 'kg',
      kind,
      value,
      previous: previous.value,
      entryIndex,
      setIndex,
    });
  }
  return hits;
}

// ───────────────────────── 기록 정리 ─────────────────────────

/** 헬스 기능이 생기기 전의 근력 기록(종목 하나 + 세트)도 같은 모양으로 바꾼다. */
function exercisesOf(row: HistoryRow): readonly GymExercise[] {
  if (row.exercises) return row.exercises;
  if (row.sets.length === 0) return [];
  const info = builtInExercise(row.activity);
  return [
    {
      exercise: info ? info.key : `old:${row.title}`,
      name: info ? info.name : row.title,
      ...(info && info.tracking !== 'weight' ? { tracking: info.tracking } : {}),
      sets: row.sets.map((set) => ({
        ...(set.weight !== null ? { weight: set.weight } : {}),
        reps: set.reps,
      })),
    },
  ];
}

export type GymHistory = {
  /** 최근에 한 운동이 먼저 */
  workouts: readonly GymWorkout[];
  /** 종목마다 한 날들. 최근 것이 먼저 */
  byExercise: ReadonlyMap<string, readonly ExerciseSession[]>;
  /** 종목마다 지금까지의 최고 기록 */
  bests: ReadonlyMap<string, Bests>;
  /** 운동 기록마다 그날 새로 세운 최고 기록 */
  records: ReadonlyMap<string, readonly RecordHit[]>;
};

export const EMPTY_HISTORY: GymHistory = {
  workouts: [],
  byExercise: new Map(),
  bests: new Map(),
  records: new Map(),
};

export function buildHistory(rows: readonly HistoryRow[]): GymHistory {
  const workouts = rows
    .map(
      (row): GymWorkout => ({
        id: row.id,
        date: row.workout_date,
        at: row.started_at ?? row.created_at,
        title: row.title,
        exercises: exercisesOf(row),
        minutes: effectiveMinutes(row) ?? 0,
        routineId: row.routine_id ?? null,
      }),
    )
    .sort((a, b) =>
      a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.at < b.at ? 1 : a.at > b.at ? -1 : 0,
    );

  const byExercise = new Map<string, ExerciseSession[]>();
  const bests = new Map<string, Map<RecordKind, Best>>();
  const records = new Map<string, RecordHit[]>();

  // 오래된 것부터 보면서 최고 기록을 갱신해 나간다.
  for (const workout of [...workouts].reverse()) {
    const hits: RecordHit[] = [];
    workout.exercises.forEach((entry, entryIndex) => {
      const known = bests.get(entry.exercise);
      hits.push(...findRecords(entry, entryIndex, known));

      const next = known ?? new Map<RecordKind, Best>();
      for (const [kind, { value, setIndex }] of bestSets(entry.sets, trackingOf(entry))) {
        const current = next.get(kind);
        if (current && value <= current.value + 1e-6) continue;
        next.set(kind, {
          value,
          set: setIndex === null ? null : entry.sets[setIndex],
          workoutId: workout.id,
          date: workout.date,
        });
      }
      bests.set(entry.exercise, next);

      const sessions = byExercise.get(entry.exercise) ?? [];
      sessions.push({
        workoutId: workout.id,
        date: workout.date,
        title: workout.title,
        entry,
        entryIndex,
      });
      byExercise.set(entry.exercise, sessions);
    });
    if (hits.length > 0) records.set(workout.id, hits);
  }
  for (const sessions of byExercise.values()) sessions.reverse();

  return { workouts, byExercise, bests, records };
}

/**
 * 이 종목을 지난번에 어떻게 했는지.
 * @param before 이 날짜까지의 기록에서 찾는다 (지난 운동을 나중에 적을 때)
 * @param exceptId 고치는 중인 기록. 이 기록과, 같은 날 그 뒤에 한 운동은 빼고 찾는다
 */
export function lastSessionOf(
  history: GymHistory,
  exercise: string,
  before?: string,
  exceptId?: string,
): ExerciseSession | null {
  // 운동 목록은 최근 것이 먼저라서, 고치는 기록의 앞에 있는 것이 그 뒤에 한 운동이다.
  const at = history.workouts.findIndex((workout) => workout.id === exceptId);
  const later =
    at >= 0 && history.workouts[at].date === before
      ? history.workouts.slice(0, at).map((workout) => workout.id)
      : [];
  return (
    history.byExercise
      .get(exercise)
      ?.find(
        (session) =>
          session.workoutId !== exceptId &&
          !later.includes(session.workoutId) &&
          (before === undefined || session.date <= before),
      ) ?? null
  );
}

/**
 * 지난번 세트를 이번 세트 자리에 맞춘다. 워밍업은 워밍업끼리, 나머지는 나머지끼리 순서대로 짝짓는다.
 */
export function alignSets(
  previous: readonly GymSet[],
  kinds: readonly (SetKind | null)[],
): (GymSet | null)[] {
  const warmups = previous.filter((set) => !isWorkingSet(set));
  const working = previous.filter(isWorkingSet);
  let warmupIndex = 0;
  let workingIndex = 0;
  return kinds.map((kind) =>
    kind === 'warmup' ? (warmups[warmupIndex++] ?? null) : (working[workingIndex++] ?? null),
  );
}

// ───────────────────────── 기간별 합계 ─────────────────────────

/** 그 날짜가 들어 있는 주의 일요일 */
export function weekStartOf(iso: string): string {
  return addDays(iso, -parseISODate(iso).getDay());
}

export type PeriodStats = {
  /** 운동 횟수 */
  count: number;
  minutes: number;
  sets: number;
  reps: number;
  volume: number;
  records: number;
};

export function inPeriod(
  workouts: readonly GymWorkout[],
  from: string,
  to: string,
): GymWorkout[] {
  return workouts.filter((workout) => workout.date >= from && workout.date <= to);
}

export function periodStats(history: GymHistory, from: string, to: string): PeriodStats {
  const stats: PeriodStats = { count: 0, minutes: 0, sets: 0, reps: 0, volume: 0, records: 0 };
  for (const workout of inPeriod(history.workouts, from, to)) {
    const totals = sessionTotals(workout.exercises);
    stats.count += 1;
    stats.minutes += workout.minutes;
    stats.sets += totals.sets;
    stats.reps += totals.reps;
    stats.volume += totals.volume;
    stats.records += history.records.get(workout.id)?.length ?? 0;
  }
  return stats;
}

export type WeekStats = PeriodStats & { start: string; end: string };

/** 오늘이 들어 있는 주까지 최근 몇 주의 합계. 오래된 주가 먼저 온다. */
export function weeklyStats(history: GymHistory, weeks: number, today: string): WeekStats[] {
  const thisWeek = weekStartOf(today);
  return Array.from({ length: weeks }, (_, index) => {
    const start = addDays(thisWeek, (index - weeks + 1) * 7);
    const end = addDays(start, 6);
    return { start, end, ...periodStats(history, start, end) };
  });
}

/**
 * 목표 횟수를 채운 주가 몇 주째 이어지는지.
 * 이번 주는 아직 끝나지 않았으므로, 못 채웠어도 끊긴 것으로 치지 않는다.
 */
export function weekStreak(history: GymHistory, goal: number, today: string): number {
  const counts = new Map<string, number>();
  for (const workout of history.workouts) {
    const start = weekStartOf(workout.date);
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  let week = weekStartOf(today);
  let streak = (counts.get(week) ?? 0) >= goal ? 1 : 0;
  for (;;) {
    week = addDays(week, -7);
    if ((counts.get(week) ?? 0) < goal) return streak;
    streak += 1;
  }
}

/** 함께 쓰는 근육은 세트를 반으로 친다. */
const SECONDARY_SHARE = 0.5;

/** 근육마다 몇 세트를 했는지. 워밍업은 빼고, 함께 쓰는 근육은 0.5세트로 센다. */
export function muscleSets(
  exercises: readonly GymExercise[],
  catalog: ExerciseCatalog,
): Map<Muscle, number> {
  const result = new Map<Muscle, number>();
  const add = (muscle: Muscle, amount: number) =>
    result.set(muscle, (result.get(muscle) ?? 0) + amount);
  for (const entry of exercises) {
    const count = entry.sets.filter(isWorkingSet).length;
    if (count === 0) continue;
    const info = catalog.byKey.get(entry.exercise);
    if (info) {
      add(info.muscle, count);
      for (const muscle of info.secondary) add(muscle, count * SECONDARY_SHARE);
    } else if (isMuscle(entry.muscle)) {
      // 지운 "직접 만든 종목"은 기록에 남긴 근육으로 센다.
      add(entry.muscle, count);
    }
  }
  return result;
}

/**
 * 부위(가슴·등·어깨…)마다 몇 세트를 했는지. 한 종목이 같은 부위의 여러 근육을 써도 한 번만 센다.
 * 함께 쓰는 부위는 0.5세트로 센다.
 */
export function groupSets(
  exercises: readonly GymExercise[],
  catalog: ExerciseCatalog,
): Map<MuscleGroup, number> {
  const result = new Map<MuscleGroup, number>();
  for (const entry of exercises) {
    const count = entry.sets.filter(isWorkingSet).length;
    const muscle = mainMuscle(entry, catalog);
    if (count === 0 || !muscle) continue;
    const main = groupOf(muscle);
    result.set(main, (result.get(main) ?? 0) + count);
    const others = new Set((catalog.byKey.get(entry.exercise)?.secondary ?? []).map(groupOf));
    others.delete(main);
    for (const group of others) {
      result.set(group, (result.get(group) ?? 0) + count * SECONDARY_SHARE);
    }
  }
  return result;
}

/** 이 종목이 주로 쓰는 근육. 지운 "직접 만든 종목"은 기록에 남긴 근육을 쓴다. */
export function mainMuscle(
  entry: Pick<GymExercise, 'exercise' | 'muscle'>,
  catalog: ExerciseCatalog,
): Muscle | null {
  return (
    catalog.byKey.get(entry.exercise)?.muscle ?? (isMuscle(entry.muscle) ? entry.muscle : null)
  );
}

/** 이름을 짓지 않은 운동의 제목. 세트를 많이 한 부위 두 개로 짓는다. 예: "가슴·팔 운동" */
export function sessionTitle(exercises: readonly GymExercise[], catalog: ExerciseCatalog): string {
  const counts = new Map<MuscleGroup, number>();
  for (const entry of exercises) {
    const muscle = mainMuscle(entry, catalog);
    if (!muscle) continue;
    const group = groupOf(muscle);
    counts.set(group, (counts.get(group) ?? 0) + entry.sets.filter(isWorkingSet).length);
  }
  const names = [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([group]) => groupLabel(group));
  return names.length > 0 ? `${names.join('·')} 운동` : '헬스';
}

/** 어느 날의 기록을 그래프에 그릴 값 하나로. 그날 하지 않은 것이면 null */
export function sessionValue(entry: GymExercise, kind: RecordKind): number | null {
  return bestSets(entry.sets, trackingOf(entry)).get(kind)?.value ?? null;
}

/** 흔히 "3대 운동"이라고 부르는 종목 */
export const BIG_THREE = [
  { key: 'squat', label: '스쿼트' },
  { key: 'bench-press', label: '벤치프레스' },
  { key: 'deadlift', label: '데드리프트' },
] as const;

/** 3대 운동의 추정 1RM 합계(kg)가 늘어난 날들. 세 종목을 모두 해 본 뒤부터 센다. 오래된 것이 먼저 */
export function bigThreeTotals(history: GymHistory): { date: string; total: number }[] {
  const sessions = BIG_THREE.flatMap(({ key }) =>
    (history.byExercise.get(key) ?? []).map((session) => ({
      key,
      date: session.date,
      oneRm: sessionValue(session.entry, 'oneRm') ?? 0,
    })),
  ).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const best = new Map<string, number>();
  const totals = new Map<string, number>();
  for (const { key, date, oneRm } of sessions) {
    if (oneRm <= (best.get(key) ?? 0)) continue;
    best.set(key, oneRm);
    if (best.size === BIG_THREE.length) {
      totals.set(date, [...best.values()].reduce((sum, value) => sum + value, 0));
    }
  }
  return [...totals].map(([date, total]) => ({ date, total }));
}

/** 횟수마다 실제로 들어 본 가장 무거운 무게(kg). 8회를 들었으면 그보다 적은 횟수도 든 것으로 친다. */
export function heaviestByReps(
  sessions: readonly ExerciseSession[],
  maxReps: number,
): (number | null)[] {
  const result: (number | null)[] = Array.from({ length: maxReps }, () => null);
  for (const { entry } of sessions) {
    for (const set of entry.sets) {
      if (!isWorkingSet(set) || !set.weight || !set.reps) continue;
      for (let reps = 1; reps <= Math.min(maxReps, set.reps); reps += 1) {
        result[reps - 1] = Math.max(result[reps - 1] ?? 0, set.weight);
      }
    }
  }
  return result;
}

/** 그날 가장 잘한 세트. 무게가 있는 종목은 가장 무거운 세트, 나머지는 가장 많이(오래) 한 세트 */
export function topSet(entry: GymExercise): GymSet | null {
  const tracking = trackingOf(entry);
  const bests = bestSets(entry.sets, tracking);
  for (const kind of RECORD_KINDS[tracking]) {
    const index = bests.get(kind)?.setIndex;
    if (index !== undefined && index !== null) return entry.sets[index];
  }
  return entry.sets.find(isWorkingSet) ?? null;
}
