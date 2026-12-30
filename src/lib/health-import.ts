import type { LocalWorkoutValues } from './local-db';
import { RUNNING, wholeMinutes } from './running';
import { activityOf, CUSTOM_ACTIVITY, type Workout } from './workouts';

/**
 * 삼성 헬스에서 온 운동을 멀어서의 운동 기록으로 바꾼다. 휴대폰 기능을 쓰지 않는 순수한 계산만 있다.
 * 휴대폰에서 읽어 오는 일은 health-connect.ts 가 맡는다.
 */

/** 헬스 커넥트에서 읽은 운동 한 번 */
export type HealthSession = {
  /** 헬스 커넥트가 붙인 id */
  id: string;
  /** 기록한 앱의 이름표. 삼성 헬스는 com.sec.android.app.shealth */
  source: string;
  /** 헬스 커넥트의 운동 종류 번호 */
  type: number;
  title: string | null;
  startedAt: number;
  endedAt: number;
  /** 쉰 시간을 뺀 운동 시간(초) */
  seconds: number;
  km: number | null;
  kcal: number | null;
  avgHr: number | null;
  maxHr: number | null;
  laps: { km: number; seconds: number }[];
};

export const SAMSUNG_HEALTH = 'com.sec.android.app.shealth';

export function sourceLabel(source: string): string {
  return source === SAMSUNG_HEALTH ? '삼성 헬스' : '다른 건강 앱';
}

/** 헬스 커넥트의 운동 번호 → 우리 앱의 운동 이름표(lib/workouts.ts 의 ACTIVITIES) */
const ACTIVITY_BY_TYPE: Readonly<Record<number, string>> = {
  2: 'badminton',
  4: 'baseball',
  5: 'basketball',
  6: 'bench-press',
  8: 'cycling',
  9: 'indoor-bike',
  11: 'boxing',
  13: 'gym',
  15: 'crunch',
  16: 'dance',
  17: 'deadlift',
  25: 'elliptical',
  32: 'golf',
  37: 'hiking',
  39: 'skating',
  41: 'jump-rope',
  42: 'lat-pulldown',
  43: 'lunge',
  44: 'martial-arts',
  48: 'pilates',
  51: 'climbing',
  54: 'rowing',
  56: RUNNING,
  57: RUNNING,
  60: 'skating',
  61: 'skiing',
  62: 'skiing',
  64: 'soccer',
  67: 'squat',
  68: 'stair-climber',
  69: 'stair-climber',
  70: 'gym',
  71: 'stretching',
  73: 'swimming',
  74: 'swimming',
  75: 'table-tennis',
  76: 'tennis',
  78: 'volleyball',
  79: 'walking',
  81: 'gym',
  83: 'yoga',
};
const TREADMILL = 57;

/** 화면에 보여 줄 이름. 우리 앱에 없는 운동이면 삼성 헬스에 적힌 제목을 쓴다. */
export function sessionTitle(session: Pick<HealthSession, 'type' | 'title'>): string {
  const activity = activityOf(ACTIVITY_BY_TYPE[session.type] ?? '');
  return (activity?.label ?? session.title?.trim())?.slice(0, 60) || '운동';
}

const within = (value: number | null, min: number, max: number) =>
  value !== null && value >= min && value <= max ? Math.round(value) : null;

export function importValues(
  session: HealthSession,
  workoutDate: string,
  weight: number | null,
): LocalWorkoutValues {
  const key = ACTIVITY_BY_TYPE[session.type];
  const activity = activityOf(key ?? '');
  const seconds = Math.min(86400, Math.max(1, Math.round(session.seconds)));
  const km = session.km === null ? 0 : Math.round(session.km * 100) / 100;
  const avgHr = within(session.avgHr, 30, 250);
  const maxHr = within(session.maxHr, 30, 250);
  const running = key === RUNNING;
  const heart = [avgHr && `평균 심박수 ${avgHr}bpm`, maxHr && `최고 ${maxHr}bpm`].filter(Boolean);
  return {
    workout_date: workoutDate,
    category: activity?.category ?? 'other',
    activity: activity ? key : CUSTOM_ACTIVITY,
    title: sessionTitle(session),
    intensity: 'moderate',
    duration_minutes: wholeMinutes(seconds),
    distance_km: km > 0 && km <= 1000 ? km : null,
    sets: [],
    weight_kg: weight,
    calories: session.kcal ? within(session.kcal, 1, 20000) : null,
    // 러닝이 아닌 운동에는 심박수 칸이 없어서 메모에 남긴다.
    memo: running || heart.length === 0 ? null : heart.join(' · '),
    started_at: new Date(session.startedAt).toISOString(),
    ended_at: new Date(session.endedAt).toISOString(),
    run: running
      ? {
          seconds,
          place: session.type === TREADMILL ? 'treadmill' : 'outdoor',
          ...(session.laps.length > 1 && session.laps.length <= 100
            ? { splits: session.laps }
            : null),
          ...(avgHr ? { avgHr } : null),
          ...(maxHr ? { maxHr } : null),
        }
      : null,
  };
}

/** 글자를 32자리 16진수로 바꾼다. 이미 그런 모양(UUID)이면 그대로 쓴다. */
function hex32(text: string): string {
  const hex = text.replace(/-/g, '').toLowerCase();
  if (/^[0-9a-f]{32}$/.test(hex)) return hex;
  // FNV-1a 라는 간단한 섞기 방법을 시작값만 바꿔 네 번 쓴다.
  return [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b]
    .map((seed) => {
      let hash = seed;
      for (let i = 0; i < text.length; i += 1) {
        hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
      }
      return (hash >>> 0).toString(16).padStart(8, '0');
    })
    .join('');
}

/**
 * 가져온 운동에 붙일 id. 같은 사람이 같은 운동을 다시 가져오면 늘 같은 id 가 나와서 두 번 저장되지 않는다.
 * 한 휴대폰에서 계정을 바꿔 가져와도 서로 부딪치지 않도록 사용자 id 를 섞는다.
 */
export function importId(userId: string, sessionId: string): string {
  const [a, b] = [hex32(userId), hex32(sessionId)];
  const mixed = Array.from(a, (digit, i) =>
    (parseInt(digit, 16) ^ parseInt(b[i], 16)).toString(16),
  );
  // UUID 규칙의 버전(8: 직접 만든 것)과 종류 자리
  mixed[12] = '8';
  mixed[16] = '8';
  const hex = mixed.join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/** 'saved': 이미 가져왔다, 'similar': 같은 운동을 이미 적은 것 같다, 'new': 새 운동이다 */
export type ImportState = 'saved' | 'similar' | 'new';

export function importState(
  id: string,
  values: LocalWorkoutValues,
  existing: readonly Workout[],
): ImportState {
  if (existing.some((row) => row.id === id)) return 'saved';
  const start = Date.parse(values.started_at ?? '');
  const end = Date.parse(values.ended_at ?? '');
  const similar = existing.some((row) => {
    if (row.started_at && row.ended_at) {
      // 시각을 알면 절반 넘게 겹치는지 본다. 워치와 휴대폰으로 함께 잰 경우다.
      const overlap =
        Math.min(end, Date.parse(row.ended_at)) - Math.max(start, Date.parse(row.started_at));
      const shorter = Math.min(end - start, Date.parse(row.ended_at) - Date.parse(row.started_at));
      return overlap > 0 && overlap >= shorter / 2;
    }
    // 손으로 적은 기록은 시각을 모르므로, 같은 날 같은 운동이고 시간이 비슷한지 본다.
    return (
      row.workout_date === values.workout_date &&
      row.activity === values.activity &&
      Math.abs((row.duration_minutes ?? 0) - (values.duration_minutes ?? 0)) <=
        Math.max(3, (values.duration_minutes ?? 0) * 0.15)
    );
  });
  return similar ? 'similar' : 'new';
}
