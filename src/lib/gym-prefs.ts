import type { WeightUnit } from './gym';

/**
 * 헬스 설정: 단위, 쉬는 시간, 즐겨찾기, 종목마다 다르게 정한 것.
 * 서버에는 gym_settings.prefs 한 칸에 통째로 저장한다.
 */

/** 종목마다 따로 정한 것. 정하지 않은 칸은 없다. */
export type ExercisePrefs = {
  /** 세트 사이 쉬는 시간(초). 0 이면 쉬는 시간을 재지 않는다 */
  rest?: number;
  unit?: WeightUnit;
  /** 원판을 끼우기 전 바의 무게(이 종목의 단위) */
  bar?: number;
  /** 늘 보고 싶은 메모. 예: "의자 높이 4칸, 손잡이 2번째" */
  memo?: string;
};

export type GymPrefs = {
  unit: WeightUnit;
  /** 기본 쉬는 시간(초) */
  rest: number;
  /** 세트를 끝내면 쉬는 시간을 저절로 재기 */
  autoRest: boolean;
  /** 힘든 정도(RPE) 칸 보이기 */
  rpe: boolean;
  /** 쉬는 시간이 끝나면 소리 내기 */
  sound: boolean;
  /** 운동하는 동안 화면 켜 두기 */
  keepAwake: boolean;
  /** 일주일에 몇 번 운동할지 */
  weeklyGoal: number;
  /** 즐겨찾기한 종목의 이름표 */
  favorites: readonly string[];
  exercises: Readonly<Record<string, ExercisePrefs>>;
};

export const DEFAULT_PREFS: GymPrefs = {
  unit: 'kg',
  rest: 90,
  autoRest: true,
  rpe: false,
  sound: true,
  keepAwake: true,
  weeklyGoal: 3,
  favorites: [],
  exercises: {},
};

/** 고를 수 있는 쉬는 시간(초) */
export const REST_CHOICES: readonly number[] = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
export const MAX_REST_SECONDS = 1800;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function intOr(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && value >= min && value <= max ? Math.round(value) : fallback;
}

function readExercisePrefs(raw: unknown): ExercisePrefs {
  if (!isObject(raw)) return {};
  const prefs: ExercisePrefs = {};
  if (typeof raw.rest === 'number') prefs.rest = intOr(raw.rest, 90, 0, MAX_REST_SECONDS);
  if (raw.unit === 'kg' || raw.unit === 'lb') prefs.unit = raw.unit;
  if (typeof raw.bar === 'number' && raw.bar >= 0 && raw.bar <= 100) prefs.bar = raw.bar;
  if (typeof raw.memo === 'string' && raw.memo) prefs.memo = raw.memo.slice(0, 300);
  return prefs;
}

/** 저장된 값을 읽는다. 비어 있거나 이상한 칸은 기본값으로 채운다. */
export function readPrefs(raw: unknown): GymPrefs {
  if (!isObject(raw)) return DEFAULT_PREFS;
  return {
    unit: raw.unit === 'lb' ? 'lb' : 'kg',
    rest: intOr(raw.rest, DEFAULT_PREFS.rest, 0, MAX_REST_SECONDS),
    autoRest: boolOr(raw.autoRest, DEFAULT_PREFS.autoRest),
    rpe: boolOr(raw.rpe, DEFAULT_PREFS.rpe),
    sound: boolOr(raw.sound, DEFAULT_PREFS.sound),
    keepAwake: boolOr(raw.keepAwake, DEFAULT_PREFS.keepAwake),
    weeklyGoal: intOr(raw.weeklyGoal, DEFAULT_PREFS.weeklyGoal, 1, 7),
    favorites: Array.isArray(raw.favorites)
      ? raw.favorites.filter((key): key is string => typeof key === 'string').slice(0, 200)
      : [],
    exercises: isObject(raw.exercises)
      ? Object.fromEntries(
          Object.entries(raw.exercises).map(([key, value]) => [key, readExercisePrefs(value)]),
        )
      : {},
  };
}

// ───────────────────────── 바뀐 것만 모아 두기 ─────────────────────────

/**
 * 설정에서 바뀐 칸만 적은 것.
 * 인터넷이 끊긴 헬스장에서 바꾼 설정도 나중에 서버의 최신 설정에 이 부분만 덮어써서,
 * 다른 기기에서 바꾼 것을 지우지 않는다.
 */
export type PrefsPatch = {
  set?: Partial<Omit<GymPrefs, 'favorites' | 'exercises'>>;
  /** 종목 이름표 → 즐겨찾기에 넣을지 뺄지 */
  favorites?: Readonly<Record<string, boolean>>;
  /** 종목 이름표 → 바뀐 칸. null 은 "따로 정한 것을 지우고 기본값으로" */
  exercises?: Readonly<Record<string, ExercisePrefsPatch>>;
};

export type ExercisePrefsPatch = {
  [Key in keyof ExercisePrefs]?: ExercisePrefs[Key] | null;
};

/** 먼저 바꾼 것(a) 위에 나중에 바꾼 것(b)을 합친다. */
export function mergePatches(a: PrefsPatch | null, b: PrefsPatch): PrefsPatch {
  if (!a) return b;
  const exercises: Record<string, ExercisePrefsPatch> = { ...a.exercises };
  for (const [key, patch] of Object.entries(b.exercises ?? {})) {
    exercises[key] = { ...exercises[key], ...patch };
  }
  return {
    set: { ...a.set, ...b.set },
    favorites: { ...a.favorites, ...b.favorites },
    exercises,
  };
}

/** 설정에 바뀐 칸을 반영한 새 설정을 만든다. */
export function applyPatch(prefs: GymPrefs, patch: PrefsPatch | null): GymPrefs {
  if (!patch) return prefs;
  const favorites = prefs.favorites.filter((key) => patch.favorites?.[key] !== false);
  for (const [key, on] of Object.entries(patch.favorites ?? {})) {
    if (on && !favorites.includes(key)) favorites.push(key);
  }
  const exercises: Record<string, ExercisePrefs> = { ...prefs.exercises };
  for (const [key, change] of Object.entries(patch.exercises ?? {})) {
    const cleaned = Object.fromEntries(
      Object.entries({ ...exercises[key], ...change }).filter(
        ([, value]) => value !== null && value !== undefined && value !== '',
      ),
    ) as ExercisePrefs;
    if (Object.keys(cleaned).length > 0) exercises[key] = cleaned;
    else delete exercises[key];
  }
  return { ...prefs, ...patch.set, favorites, exercises };
}
