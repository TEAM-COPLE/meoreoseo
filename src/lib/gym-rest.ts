import { setLine, upNext } from './gym-draft';
import type { LiveWorkout } from './gym-store';

/** 지금 하고 있는 운동을 적는 화면의 주소 */
export const LIVE_SESSION_URL = '/gym/session';

/** 쉬는 시간이 끝나면 울릴 알림. url 은 알림을 누르면 열 화면 */
export type RestAlarm = { endsAt: number; body: string; url: string };

/** 지금 쉬는 중이면 끝날 때 울릴 알림을 만든다. 예: "다음: 벤치프레스 3세트 · 60kg × 10" */
export function restAlarmOf(live: LiveWorkout): RestAlarm | null {
  if (!live.rest) return null;
  const next = upNext(live.draft);
  return {
    endsAt: live.rest.endsAt,
    body: next ? `다음: ${setLine(next, undefined)}` : '모든 세트를 끝냈어요.',
    url: LIVE_SESSION_URL,
  };
}
