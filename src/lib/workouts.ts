import type { Tables } from './database.types';
import { formatVolume, sessionTotals, sessionUnit, type GymExercise } from './gym';
import { runLabel, runOf } from './running';

/**
 * 운동 기록 도우미: 운동 목록, 소모 칼로리·기초대사량 계산.
 *
 * 칼로리는 "운동으로 더 쓴 칼로리"(활동 칼로리)로 계산한다.
 * 가만히 있어도 쓰는 몫은 기초대사량에 이미 들어 있으므로 빼야 하루 합계가 두 번 세어지지 않는다.
 *   활동 칼로리 = (MET − 1) × 몸무게(kg) × 시간
 * MET 는 "가만히 있을 때의 몇 배로 힘든가"를 나타내는 수로, 2024 Compendium of Physical Activities
 * (https://pacompendium.com) 값을 쓴다. 딱 맞는 항목이 없는 칸은 가까운 항목으로 정했다.
 */

export type Workout = Tables<'workouts'>;
export type BodyProfile = Tables<'body_profiles'>;

export type WorkoutCategory = 'strength' | 'cardio' | 'sports' | 'other';
export type WorkoutIntensity = 'light' | 'moderate' | 'vigorous';
export type WorkoutSet = {
  /** 무게(kg). 맨몸 운동이면 null */
  weight: number | null;
  reps: number;
};

export const CATEGORY_LABELS: Record<WorkoutCategory, string> = {
  strength: '근력',
  cardio: '유산소',
  sports: '스포츠',
  other: '기타',
};

export const CATEGORY_OPTIONS: readonly { value: WorkoutCategory; label: string }[] = [
  { value: 'strength', label: '근력' },
  { value: 'cardio', label: '유산소' },
  { value: 'sports', label: '스포츠' },
  { value: 'other', label: '기타' },
];

export const INTENSITY_LABELS: Record<WorkoutIntensity, string> = {
  light: '가볍게',
  moderate: '보통',
  vigorous: '힘들게',
};

export const INTENSITY_OPTIONS: readonly { value: WorkoutIntensity; label: string }[] = [
  { value: 'light', label: '가볍게' },
  { value: 'moderate', label: '보통' },
  { value: 'vigorous', label: '힘들게' },
];

type Activity = {
  key: string;
  label: string;
  category: WorkoutCategory;
  /** [가볍게, 보통, 힘들게] 일 때의 MET */
  met: readonly [number, number, number];
  /** 거리와 시간을 알면 속도로 더 정확하게 계산하는 운동 */
  paceModel?: 'run' | 'walk';
};

/** 기구·중량 운동 */
const WEIGHTS = [3.5, 5, 6] as const;
/** 맨몸 운동 */
const BODYWEIGHT = [2.8, 3.8, 6.5] as const;

export const ACTIVITIES: readonly Activity[] = [
  { key: 'gym', label: '헬스(전체)', category: 'strength', met: WEIGHTS },
  { key: 'bench-press', label: '벤치프레스', category: 'strength', met: WEIGHTS },
  { key: 'squat', label: '스쿼트', category: 'strength', met: WEIGHTS },
  { key: 'deadlift', label: '데드리프트', category: 'strength', met: WEIGHTS },
  { key: 'shoulder-press', label: '숄더프레스', category: 'strength', met: WEIGHTS },
  { key: 'lat-pulldown', label: '랫풀다운', category: 'strength', met: WEIGHTS },
  { key: 'row', label: '로우', category: 'strength', met: WEIGHTS },
  { key: 'leg-press', label: '레그프레스', category: 'strength', met: WEIGHTS },
  { key: 'curl', label: '컬', category: 'strength', met: WEIGHTS },
  { key: 'pull-up', label: '턱걸이', category: 'strength', met: BODYWEIGHT },
  { key: 'push-up', label: '팔굽혀펴기', category: 'strength', met: BODYWEIGHT },
  { key: 'dips', label: '딥스', category: 'strength', met: BODYWEIGHT },
  { key: 'lunge', label: '런지', category: 'strength', met: BODYWEIGHT },
  { key: 'crunch', label: '윗몸일으키기', category: 'strength', met: BODYWEIGHT },

  { key: 'running', label: '러닝', category: 'cardio', met: [7.5, 9.3, 11], paceModel: 'run' },
  { key: 'walking', label: '걷기', category: 'cardio', met: [3, 3.8, 4.8], paceModel: 'walk' },
  { key: 'cycling', label: '자전거', category: 'cardio', met: [4, 6.8, 10] },
  { key: 'indoor-bike', label: '실내 자전거', category: 'cardio', met: [4, 6.8, 9] },
  { key: 'swimming', label: '수영', category: 'cardio', met: [5.8, 8, 9.8] },
  { key: 'stair-climber', label: '천국의 계단', category: 'cardio', met: [6.8, 9.3, 9.3] },
  { key: 'elliptical', label: '일립티컬', category: 'cardio', met: [5, 5, 9] },
  { key: 'rowing', label: '로잉머신', category: 'cardio', met: [5, 7.3, 11] },
  { key: 'jump-rope', label: '줄넘기', category: 'cardio', met: [8.3, 11.8, 12.3] },
  { key: 'hiking', label: '등산', category: 'cardio', met: [3.8, 5.3, 6] },

  { key: 'soccer', label: '축구·풋살', category: 'sports', met: [7, 7, 9.5] },
  { key: 'basketball', label: '농구', category: 'sports', met: [5, 7.5, 8] },
  { key: 'badminton', label: '배드민턴', category: 'sports', met: [5.5, 7, 9] },
  { key: 'tennis', label: '테니스', category: 'sports', met: [4.5, 6.8, 8] },
  { key: 'table-tennis', label: '탁구', category: 'sports', met: [4, 4, 4] },
  { key: 'baseball', label: '야구', category: 'sports', met: [4, 5, 6] },
  { key: 'volleyball', label: '배구', category: 'sports', met: [3, 4, 6] },
  { key: 'golf', label: '골프', category: 'sports', met: [3.5, 4.5, 4.5] },
  { key: 'bowling', label: '볼링', category: 'sports', met: [3, 3.8, 3.8] },
  { key: 'climbing', label: '클라이밍', category: 'sports', met: [5.8, 7.3, 8.8] },
  { key: 'boxing', label: '복싱', category: 'sports', met: [5.8, 7.8, 12.3] },
  { key: 'martial-arts', label: '태권도·무술', category: 'sports', met: [5.3, 5.3, 10.3] },
  { key: 'skiing', label: '스키·보드', category: 'sports', met: [4.3, 6.3, 8] },
  { key: 'skating', label: '스케이트', category: 'sports', met: [5.5, 7, 9] },

  { key: 'yoga', label: '요가', category: 'other', met: [2.3, 4, 8] },
  { key: 'pilates', label: '필라테스', category: 'other', met: [1.8, 2.8, 2.8] },
  { key: 'stretching', label: '스트레칭', category: 'other', met: [2.3, 2.3, 2.3] },
  { key: 'aerobics', label: '에어로빅', category: 'other', met: [4.8, 4.8, 8] },
  { key: 'dance', label: '댄스', category: 'other', met: [3.8, 5.5, 9.8] },
];

/** 목록에 없어서 이름을 직접 쓴 운동 */
export const CUSTOM_ACTIVITY = 'custom';
/** 가벼운(3 미만)·중간(3~6)·힘든(6 이상) 운동의 대표값 */
const CUSTOM_MET = [2.5, 4.5, 7] as const;

const ACTIVITY_BY_KEY = new Map(ACTIVITIES.map((a) => [a.key, a]));

export function activityOf(key: string): Activity | null {
  return ACTIVITY_BY_KEY.get(key) ?? null;
}

export function activitiesOf(category: WorkoutCategory): Activity[] {
  return ACTIVITIES.filter((a) => a.category === category);
}

/** 세트 하나에 걸리는 시간(분, 쉬는 시간 포함). 근력 운동에서 시간을 안 적었을 때 어림잡는 데 쓴다. */
const MINUTES_PER_SET = 3;

/** 종목별로 자세히 적은 헬스 기록이면 exercises 가, 자세히 적은 러닝이면 run 이 있다. */
type GymPart = Partial<Pick<Workout, 'exercises' | 'run'>>;

type CalorieInput = Pick<
  Workout,
  'activity' | 'intensity' | 'duration_minutes' | 'distance_km' | 'sets' | 'weight_kg' | 'calories'
> &
  GymPart;

/** 적은 시간. 근력 운동에서 비워 두면 세트 수로 어림잡는다. 알 수 없으면 null */
export function effectiveMinutes(
  w: Pick<Workout, 'duration_minutes' | 'sets'> & GymPart,
): number | null {
  if (w.duration_minutes) return w.duration_minutes;
  if (w.exercises) {
    const cardio = cardioParts(w.exercises, 'moderate');
    const cardioSets = cardio.length;
    const allSets = w.exercises.reduce((sum, entry) => sum + entry.sets.length, 0);
    const minutes =
      cardio.reduce((sum, part) => sum + part.minutes, 0) +
      (allSets - cardioSets) * MINUTES_PER_SET;
    return minutes > 0 ? Math.max(1, Math.round(minutes)) : null;
  }
  return w.sets.length > 0 ? w.sets.length * MINUTES_PER_SET : null;
}

/** 걷기·달리기는 속도로 MET 를 구한다(미국스포츠의학회 ACSM 의 평지 공식). 속도가 이상하면 null */
function metFromPace(model: 'run' | 'walk', km: number, minutes: number): number | null {
  const metersPerMinute = (km * 1000) / minutes;
  const kmh = (km / minutes) * 60;
  if (model === 'walk') {
    return kmh >= 2 && kmh <= 7.5 ? (0.1 * metersPerMinute + 3.5) / 3.5 : null;
  }
  return kmh >= 6 && kmh <= 25 ? (0.2 * metersPerMinute + 3.5) / 3.5 : null;
}

function metOf(
  w: Pick<Workout, 'activity' | 'intensity' | 'duration_minutes' | 'distance_km'>,
): number {
  const activity = activityOf(w.activity);
  if (activity?.paceModel && w.distance_km && w.duration_minutes) {
    const met = metFromPace(activity.paceModel, w.distance_km, w.duration_minutes);
    if (met !== null) return met;
  }
  const table = activity?.met ?? CUSTOM_MET;
  return w.intensity === 'light' ? table[0] : w.intensity === 'vigorous' ? table[2] : table[1];
}

/** 헬스 종목 사전에는 있지만 위 목록에는 없는 유산소 기구. 비슷한 운동의 값으로 계산한다. */
const CARDIO_ALIASES: Readonly<Record<string, string>> = {
  'assault-bike': 'indoor-bike',
  'ski-erg': 'rowing',
};

/** 헬스 기록에 섞여 있는 유산소(러닝머신 등)의 시간과 MET. 시간을 적은 세트만 센다. */
function cardioParts(
  exercises: readonly GymExercise[],
  intensity: WorkoutIntensity,
): { minutes: number; met: number }[] {
  return exercises.flatMap((entry) => {
    const activity = CARDIO_ALIASES[entry.exercise] ?? entry.exercise;
    if (activityOf(activity)?.category !== 'cardio' && entry.tracking !== 'cardio') return [];
    return entry.sets.flatMap((set) => {
      if (!set.seconds) return [];
      const minutes = set.seconds / 60;
      const met = metOf({
        activity,
        intensity,
        duration_minutes: minutes,
        distance_km: set.distance ?? null,
      });
      return [{ minutes, met }];
    });
  });
}

/**
 * 운동으로 더 쓴 칼로리(kcal). 직접 적은 값이 있으면 그 값을 쓴다.
 * 몸무게나 시간을 몰라 계산할 수 없으면 null
 * @param fallbackWeight 기록에 몸무게가 없을 때 대신 쓸 지금 몸무게
 */
export function workoutCalories(w: CalorieInput, fallbackWeight: number | null): number | null {
  if (w.calories !== null) return w.calories;
  const weight = w.weight_kg ?? fallbackWeight;
  // 러닝은 초까지 적은 시간으로 계산해야 페이스가 정확하다.
  const run = runOf(w);
  const minutes = run ? run.seconds / 60 : effectiveMinutes(w);
  if (!weight || !minutes) return null;
  // 헬스 기록 안의 유산소는 따로 계산하고, 남은 시간을 근력 운동으로 본다.
  const cardio = w.exercises ? cardioParts(w.exercises, w.intensity) : [];
  const cardioMinutes = cardio.reduce((sum, part) => sum + part.minutes, 0);
  const metMinutes =
    cardio.reduce((sum, part) => sum + (part.met - 1) * part.minutes, 0) +
    (metOf(run ? { ...w, duration_minutes: minutes } : w) - 1) *
      Math.max(0, minutes - cardioMinutes);
  return Math.round((metMinutes * weight) / 60);
}

export type WorkoutTotals = {
  count: number;
  minutes: number;
  calories: number;
  /** 몸무게를 몰라 칼로리를 계산하지 못한 기록 수 */
  unknown: number;
};

/** 여러 기록의 시간·칼로리 합계 */
export function sumWorkouts(list: readonly Workout[], weight: number | null): WorkoutTotals {
  const totals: WorkoutTotals = { count: list.length, minutes: 0, calories: 0, unknown: 0 };
  for (const w of list) {
    totals.minutes += effectiveMinutes(w) ?? 0;
    const kcal = workoutCalories(w, weight);
    if (kcal === null) totals.unknown += 1;
    else totals.calories += kcal;
  }
  return totals;
}

/** 든 무게의 합(kg × 횟수) */
export function totalVolume(sets: readonly WorkoutSet[]): number {
  return sets.reduce((sum, set) => sum + (set.weight ?? 0) * set.reps, 0);
}

// ───────────────────────── 기초대사량 ─────────────────────────

export type ActivityLevel = 'low' | 'medium' | 'high';

/** 운동을 뺀 평소 생활의 활동량. factor 는 기초대사량에 곱하는 수 */
export const ACTIVITY_LEVELS: readonly { value: ActivityLevel; label: string; factor: number }[] = [
  { value: 'low', label: '주로 앉음', factor: 1.2 },
  { value: 'medium', label: '자주 걸음', factor: 1.35 },
  { value: 'high', label: '몸 쓰는 일', factor: 1.5 },
];

type BmrInput = Pick<BodyProfile, 'sex' | 'birth_year' | 'height_cm' | 'weight_kg'>;

/**
 * 기초대사량(하루 동안 가만히 있어도 쓰는 칼로리).
 * 19세 이상은 Mifflin-St Jeor 공식, 그보다 어리면 청소년용 Schofield 공식을 쓴다.
 * 성별을 고르지 않았으면 두 값의 가운데를 쓴다.
 */
export function basalMetabolicRate(p: BmrInput, year: number): number {
  const age = Math.max(0, year - p.birth_year);
  const kg = p.weight_kg;
  const cm = p.height_cm;
  const m = cm / 100;
  const base = 10 * kg + 6.25 * cm - 5 * age;
  const male = age >= 19 ? base + 5 : 16.25 * kg + 137.2 * m + 515.5;
  const female = age >= 19 ? base - 161 : 8.365 * kg + 465 * m + 200;
  return Math.round(p.sex === 'male' ? male : p.sex === 'female' ? female : (male + female) / 2);
}

export type DailyEnergy = {
  /** 기초대사량 */
  basal: number;
  /** 운동을 뺀 평소 활동 */
  living: number;
  /** 운동 */
  workout: number;
  total: number;
};

/** 하루에 쓰는 칼로리. 나중에 식단(먹은 칼로리)과 비교할 때도 이 값을 쓴다. */
export function dailyEnergy(
  profile: BodyProfile,
  workoutKcal: number,
  year: number,
): DailyEnergy {
  const basal = basalMetabolicRate(profile, year);
  const factor =
    ACTIVITY_LEVELS.find((level) => level.value === profile.activity_level)?.factor ?? 1.2;
  const living = Math.round(basal * (factor - 1));
  return { basal, living, workout: workoutKcal, total: basal + living + workoutKcal };
}

// ───────────────────────── 화면에 보여 줄 글 ─────────────────────────

export function formatKcal(value: number): string {
  return `${Math.round(value).toLocaleString('ko-KR')} kcal`;
}

/** 예: 45분, 1시간 10분 */
export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 예: "60kg×10 · 60kg×8", "15회 · 12회" */
export function setsLabel(sets: readonly WorkoutSet[]): string {
  return sets
    .map((set) => (set.weight ? `${set.weight}kg×${set.reps}` : `${set.reps}회`))
    .join(' · ');
}

/** 목록에 보이는 한 줄 요약. 예: "30분 · 5km · 보통", "3세트 · 1,500kg", "5종목 · 18세트 · 1시간" */
export function workoutSummary(w: Workout): string {
  const run = runOf(w);
  if (run && w.distance_km) return runLabel(run, w.distance_km);
  const parts: string[] = [];
  if (w.exercises) {
    const totals = sessionTotals(w.exercises);
    parts.push(`${totals.exercises}종목`, `${totals.sets}세트`);
    if (totals.volume > 0) {
      parts.push(`총 ${formatVolume(totals.volume, sessionUnit(w.exercises))}`);
    }
  }
  if (w.sets.length > 0) {
    parts.push(`${w.sets.length}세트`);
    const volume = totalVolume(w.sets);
    if (volume > 0) parts.push(`총 ${Math.round(volume).toLocaleString('ko-KR')}kg`);
  }
  if (w.duration_minutes) parts.push(formatMinutes(w.duration_minutes));
  if (w.distance_km) parts.push(`${w.distance_km}km`);
  parts.push(INTENSITY_LABELS[w.intensity]);
  return parts.join(' · ');
}

/**
 * 입력 칸의 글자를 숫자로 바꾼다. 비어 있으면 null, 숫자가 아니거나 범위를 벗어나면 undefined
 */
export function parseNumber(text: string, min: number, max: number): number | null | undefined {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return value >= min && value <= max ? value : undefined;
}
