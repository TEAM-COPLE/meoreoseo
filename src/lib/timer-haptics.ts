import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Platform, Vibration } from 'react-native';

const STORAGE_KEY = 'meoreoseo:timer_vibration_v1';

export type TimerVibrationKind = 'start' | 'stop' | 'complete';

const listeners = new Set<(enabled: boolean) => void>();
let cachedEnabled = true;
let loaded = false;

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      if (raw === '0' || raw === 'false') {
        cachedEnabled = false;
        listeners.forEach((fn) => fn(false));
      } else if (raw === '1' || raw === 'true') {
        cachedEnabled = true;
        listeners.forEach((fn) => fn(true));
      }
    })
    .catch(() => {});
}

export function useTimerVibration(): [boolean, (next: boolean) => void] {
  const [enabled, setEnabledState] = useState(cachedEnabled);

  useEffect(() => {
    listeners.add(setEnabledState);
    ensureLoaded();
    return () => {
      listeners.delete(setEnabledState);
    };
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    cachedEnabled = next;
    listeners.forEach((fn) => fn(next));
    AsyncStorage.setItem(STORAGE_KEY, next ? '1' : '0').catch(() => {});
  }, []);

  return [enabled, setEnabled];
}

/**
 * 타이머 이벤트에 맞는 진동을 울린다.
 * 설정이 꺼져 있으면 아무 동작도 하지 않으며, 웹에서는 지원하는 모바일 브라우저에서만 동작한다.
 */
export function vibrateTimer(kind: TimerVibrationKind) {
  if (!cachedEnabled) return;

  const pattern: number[] =
    kind === 'start'
      ? [0, 45]
      : kind === 'stop'
        ? [0, 35, 65, 35]
        : [0, 220, 120, 220, 120, 300];

  if (Platform.OS === 'web') {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(kind === 'start' ? 45 : pattern.slice(1));
      } catch {
        // ignore unsupported web vibration
      }
    }
    return;
  }

  try {
    if (Platform.OS === 'ios') {
      // iOS Vibration.vibrate는 고정 길이 진동이므로 완료 시에만 패턴으로 울린다.
      if (kind === 'complete') {
        Vibration.vibrate([0, 400, 200, 400]);
      } else {
        Vibration.vibrate();
      }
    } else {
      Vibration.vibrate(pattern);
    }
  } catch {
    // ignore hardware vibration errors
  }
}
