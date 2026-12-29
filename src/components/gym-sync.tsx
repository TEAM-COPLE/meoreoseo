import { useQueryClient } from '@tanstack/react-query';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { restoreGymHistory, useGymPrefs } from '@/hooks/use-gym';
import { useAuth } from '@/lib/auth';
import { restAlarmOf } from '@/lib/gym-rest';
import {
  clearRest,
  flushGymStore,
  gymStore,
  openGymStore,
  useGymSlice,
  writeLiveNow,
  type LiveWorkout,
} from '@/lib/gym-store';
import {
  hasNotificationPermission,
  notificationsSupported,
  requestNotificationPermission,
  setRestAlarm,
} from '@/lib/notifications';
import { vibrateTimer } from '@/lib/timer-haptics';

const REST_BELL = require('@/assets/sounds/Rest_Bell.wav');

let bell: AudioPlayer | null = null;

/** 쉬는 시간이 끝났을 때의 종소리. 듣고 있던 음악은 멈추지 않는다. */
function playBell() {
  try {
    const player = (bell ??= createAudioPlayer(REST_BELL));
    void player
      .seekTo(0)
      .catch(() => {})
      .then(() => player.play());
  } catch {
    // 소리를 낼 수 없는 환경이면 진동만 쓴다.
  }
}

/** 이번에 앱을 켠 동안 알림 권한을 이미 물어봤는지 (거절하면 다시 묻지 않는다) */
let askedPermission = false;

/**
 * 화면에는 아무것도 그리지 않고, 헬스 기록을 뒤에서 돌봐 주는 부품. src/app/_layout.tsx 에 놓여 있다.
 *
 * - 앱을 열거나 계정이 바뀌면: 하던 운동을 되살리고, 못 보낸 기록을 서버로 보낸다.
 * - 앱을 벗어나면: 적던 내용을 바로 기기에 저장한다.
 * - 운동하는 동안: 쉬는 시간이 끝나면 소리·진동·알림으로 알려 준다.
 */
export function GymSync() {
  const { userId } = useAuth();
  const client = useQueryClient();
  const live = useGymSlice('live');

  useEffect(() => {
    void openGymStore(userId).then(() => flushGymStore());
    if (userId) void restoreGymHistory(client, userId);
  }, [client, userId]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof document === 'undefined') return;
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') void writeLiveNow();
        else void flushGymStore();
      };
      const onOnline = () => void flushGymStore();
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', writeLiveNow);
      window.addEventListener('online', onOnline);
      return () => {
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', writeLiveNow);
        window.removeEventListener('online', onOnline);
      };
    }
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void flushGymStore();
      else void writeLiveNow();
    });
    return () => subscription.remove();
  }, []);

  return live ? <RestAlarm live={live} /> : null;
}

function RestAlarm({ live }: { live: LiveWorkout }) {
  const { sound } = useGymPrefs();
  // 쉬는 중이 아니면 null 이다. 무게를 칠 때마다 알림을 다시 맞추지 않게 한다.
  const alarm = restAlarmOf(live);
  const endsAt = alarm?.endsAt ?? null;
  const body = alarm?.body ?? null;
  const url = alarm?.url ?? null;

  // 앱을 보고 있는 동안: 시간이 되면 소리와 진동을 낸다.
  useEffect(() => {
    if (endsAt === null) return;
    const left = endsAt - Date.now();
    const timer = setTimeout(
      () => {
        // 그사이 알림 버튼으로 더 쉬기로 했으면, 새로 잰 시간을 지우지 않는다.
        if (gymStore().live?.rest?.endsAt !== endsAt) return;
        clearRest();
        // 앱을 벗어난 사이에 이미 끝났으면(알림이 대신 울렸다) 조용히 치우기만 한다.
        if (Date.now() - endsAt > 3000) return;
        vibrateTimer('complete');
        if (sound) playBell();
      },
      Math.max(0, left),
    );
    return () => clearTimeout(timer);
  }, [endsAt, sound]);

  // 화면을 끄거나 다른 앱을 쓰는 동안: 휴대폰이 스스로 울리도록 알림을 예약해 둔다.
  useEffect(() => {
    if (!notificationsSupported) return;
    void setRestAlarm(
      endsAt === null || body === null || url === null ? null : { endsAt, body, url },
    );
  }, [endsAt, body, url]);

  useEffect(() => {
    if (!notificationsSupported) return;
    void (async () => {
      if (askedPermission || (await hasNotificationPermission())) return;
      askedPermission = true;
      await requestNotificationPermission();
    })().catch(() => {});
    return () => void setRestAlarm(null);
  }, []);

  return null;
}
