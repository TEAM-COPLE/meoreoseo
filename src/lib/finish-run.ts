import { activeUserId } from './auth';
import { toISODate } from './dates';
import { saveToOutbox } from './gym-store';
import { activeSeconds, clearRun, type LiveRun } from './live-run';
import type { LocalWorkoutValues } from './local-db';
import { stopLocation } from './run-location';
import { saveRoute } from './run-routes';
import { kilometerMarks, routeOf } from './run-track';
import { MAX_SPLITS, RUNNING, wholeMinutes } from './running';

/** 하루(24시간)를 넘는 기록은 서버가 받지 않는다. */
const MAX_SECONDS = 86400;

/** 재고 있던 러닝을 운동 기록의 모양으로 바꾼다. */
export function runValues(run: LiveRun, now: number, weight: number | null): LocalWorkoutValues {
  const seconds = Math.min(MAX_SECONDS, Math.max(1, Math.round(activeSeconds(run, now))));
  const km = Math.round(run.track.km * 100) / 100;
  const splits = kilometerMarks(run.track, seconds);
  const endedAt = Math.max(run.startedAt, run.leg.to ?? now);
  return {
    workout_date: toISODate(new Date(run.startedAt)),
    category: 'cardio',
    activity: RUNNING,
    title: '러닝',
    intensity: 'moderate',
    duration_minutes: wholeMinutes(seconds),
    distance_km: km > 0 ? Math.min(1000, km) : null,
    sets: [],
    weight_kg: weight,
    calories: null,
    memo: null,
    started_at: new Date(run.startedAt).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    run: {
      seconds,
      place: 'outdoor',
      ...(splits.length > 1 && splits.length <= MAX_SPLITS ? { splits } : null),
    },
  };
}

/**
 * 러닝을 끝내고 저장한다. 기기에 먼저 적고 서버에는 뒤에서 보내므로, 인터넷이 없는 곳에서 끝내도 된다.
 * @returns 저장한 기록의 id
 */
export async function finishRun(run: LiveRun, weight: number | null): Promise<string> {
  if (!activeUserId()) throw new Error('로그인이 필요합니다.');
  await saveToOutbox([{ kind: 'workout', id: run.id, values: runValues(run, Date.now(), weight) }]);
  // 길 그림은 덤이라서, 저장하지 못해도 기록은 남긴다.
  await saveRoute(run.id, routeOf(run.track)).catch(() => {});
  await stopLocation().catch(() => {});
  await clearRun();
  return run.id;
}

export async function discardRun(): Promise<void> {
  await stopLocation().catch(() => {});
  await clearRun();
}
