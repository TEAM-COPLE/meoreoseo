import { router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

/** 지금 하고 있는 운동을 적는 화면의 주소 */
export const LIVE_SESSION_URL = '/gym/session';

/** 지금 보고 있는 "운동 중" 화면. 다른 화면을 보고 있으면 null */
let watching: object | null = null;

/** "운동 중" 화면이 자기를 보고 있는 동안을 알려 둔다. */
export function useWatchingLive() {
  useFocusEffect(
    useCallback(() => {
      const me = {};
      watching = me;
      return () => {
        if (watching === me) watching = null;
      };
    }, []),
  );
}

/**
 * 하고 있는 운동 화면을 연다. 이미 보고 있으면 같은 화면을 또 쌓지 않는다.
 * 쉬는 동안 다른 앱을 보다가 "휴식 끝!" 알림을 눌러 돌아오는 경우가 그렇다.
 */
export function openLiveSession() {
  if (!watching) router.push(LIVE_SESSION_URL);
}
