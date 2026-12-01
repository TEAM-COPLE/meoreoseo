import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

const SPACE_SHIP_SOUND = require('@/assets/sounds/Space_Ship.wav');

const SETTINGS_KEY = 'meoreoseo:space-audio-settings';

export type SpaceAudioSettings = {
  /** 우주선 오디오 재생 ON/OFF */
  enabled: boolean;
  /** 우주선 엔진음 볼륨 (0.0 ~ 1.0) */
  volume: number;
};

export const DEFAULT_SPACE_AUDIO_SETTINGS: SpaceAudioSettings = {
  enabled: true,
  volume: 1,
};

/** 이륙(LIFTOFF) 후 Space_Ship.wav 페이드인 길이(ms) */
const FADE_IN_DURATION_MS = 3200;
/** 도착 몇 초 전부터 페이드아웃을 시작할지(초) */
const ARRIVAL_FADE_OUT_LEAD_SECONDS = 5;
/** 사용자가 직접 멈추거나 도착 직후 종료될 때 페이드아웃 길이(ms) */
const MANUAL_FADE_OUT_MS = 900;
const FADE_STEP_MS = 50;

function clampVolume(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

export function useSpaceAudioSettings() {
  const [settings, setSettings] = useState<SpaceAudioSettings>(DEFAULT_SPACE_AUDIO_SETTINGS);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(SETTINGS_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<SpaceAudioSettings>;
        setSettings({
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          volume: clampVolume(parsed.volume, 1),
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<SpaceAudioSettings>) => {
    setSettings((prev) => {
      const next: SpaceAudioSettings = {
        ...prev,
        ...patch,
        volume: clampVolume(patch.volume ?? prev.volume, prev.volume),
      };
      void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  return { settings, updateSettings };
}

type Params = {
  visible: boolean;
  running: boolean;
  arrived: boolean;
  remainingSeconds: number;
  arrivalKey: string;
  settings: SpaceAudioSettings;
};

/**
 * 우주선 타이머 오디오 제어 훅:
 * - 이륙(LIFTOFF) 후 Space_Ship.wav 페이드인 + 무한 반복 재생
 * - 도착 직전(남은 시간 5초 이내) 또는 사용자가 종료할 때 부드럽게 페이드아웃 후 정지
 */
export function useSpaceAudio({
  visible,
  running,
  arrived,
  remainingSeconds,
  arrivalKey,
  settings,
}: Params) {
  const allowed = settings.enabled;
  const targetVolume = settings.volume;

  const playerRef = useRef<AudioPlayer | null>(null);
  const allowedRef = useRef(allowed);
  const targetVolumeRef = useRef(targetVolume);

  useEffect(() => {
    allowedRef.current = allowed;
    targetVolumeRef.current = targetVolume;
  }, [allowed, targetVolume]);

  const fadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionTokenRef = useRef(0);
  const currentVolumeRef = useRef(0);
  const activeRef = useRef(false);
  const fadingOutKeyRef = useRef<string | null>(null);
  const manualStoppingRef = useRef(false);
  const startingPendingRef = useRef(false);

  const clearFadeTimer = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const setVolumeSafe = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    currentVolumeRef.current = clamped;
    const player = playerRef.current;
    if (!player) return;
    try {
      player.volume = clamped;
    } catch {
      // 플레이어가 아직 준비되지 않았거나 해제된 경우 무시한다.
    }
  }, []);

  const stopImmediate = useCallback(() => {
    sessionTokenRef.current += 1;
    clearFadeTimer();
    activeRef.current = false;
    setVolumeSafe(0);
    try {
      playerRef.current?.pause();
    } catch {
      // 무시
    }
  }, [clearFadeTimer, setVolumeSafe]);

  const fadeTo = useCallback(
    (
      fromVolume: number,
      toVolume: number,
      durationMs: number,
      curve: 'easeIn' | 'easeOut',
      onComplete?: () => void,
    ) => {
      clearFadeTimer();
      setVolumeSafe(fromVolume);
      if (durationMs <= 0 || Math.abs(toVolume - fromVolume) < 0.005) {
        setVolumeSafe(toVolume);
        onComplete?.();
        return;
      }
      const startedAt = Date.now();
      const token = sessionTokenRef.current;
      fadeTimerRef.current = setInterval(() => {
        if (sessionTokenRef.current !== token) {
          clearFadeTimer();
          return;
        }
        const raw = Math.min(1, (Date.now() - startedAt) / durationMs);
        const eased = curve === 'easeIn' ? raw * raw : 1 - (1 - raw) * (1 - raw);
        setVolumeSafe(fromVolume + (toVolume - fromVolume) * eased);
        if (raw >= 1) {
          clearFadeTimer();
          onComplete?.();
        }
      }, FADE_STEP_MS);
    },
    [clearFadeTimer, setVolumeSafe],
  );

  const startFadeIn = useCallback(() => {
    if (!allowedRef.current) return;
    const player = playerRef.current;
    if (!player) return;
    const token = sessionTokenRef.current;
    activeRef.current = true;
    void (async () => {
      try {
        player.loop = true;
        setVolumeSafe(0);
        if (player.currentTime > 0.1) {
          try {
            await player.seekTo(0);
          } catch {
            // 무시
          }
        }
        if (sessionTokenRef.current !== token || !allowedRef.current) return;
        setVolumeSafe(0);
        player.play();
        setVolumeSafe(0);
        fadeTo(0, targetVolumeRef.current, FADE_IN_DURATION_MS, 'easeIn');
      } catch {
        if (sessionTokenRef.current === token) {
          activeRef.current = false;
        }
      }
    })();
  }, [setVolumeSafe, fadeTo]);

  // 플레이어 생성 및 언마운트 시 정리
  useEffect(() => {
    let player: AudioPlayer | null = null;
    try {
      player = createAudioPlayer(SPACE_SHIP_SOUND);
      player.loop = true;
      player.volume = 0;
    } catch {
      // 오디오 모듈이 없는 환경에서는 조용히 무시한다.
    }
    playerRef.current = player;

    return () => {
      manualStoppingRef.current = false;
      startingPendingRef.current = false;
      stopImmediate();
      playerRef.current = null;
      try {
        player?.remove();
      } catch {
        // 무시
      }
    };
  }, [stopImmediate]);

  useEffect(() => {
    if (running) {
      startingPendingRef.current = false;
    }
  }, [running]);

  // 순항 중 오디오 ON/OFF 또는 볼륨 변경 즉시 반영
  useEffect(() => {
    if (!allowed) {
      if (activeRef.current) {
        stopImmediate();
      }
      return;
    }
    if (!visible || !running || arrived) return;
    if (remainingSeconds <= ARRIVAL_FADE_OUT_LEAD_SECONDS) return;

    if (activeRef.current && fadeTimerRef.current === null) {
      setVolumeSafe(targetVolume);
    } else if (!activeRef.current && !manualStoppingRef.current) {
      startFadeIn();
    }
  }, [
    allowed,
    targetVolume,
    visible,
    running,
    arrived,
    remainingSeconds,
    stopImmediate,
    setVolumeSafe,
    startFadeIn,
  ]);

  /** 이륙(LIFTOFF) 직후 호출: Space_Ship.wav를 페이드인하며 반복 재생 시작 */
  const onMissionStart = useCallback(() => {
    sessionTokenRef.current += 1;
    clearFadeTimer();
    manualStoppingRef.current = false;
    startingPendingRef.current = true;
    fadingOutKeyRef.current = null;
    activeRef.current = false;
    setVolumeSafe(0);
    try {
      playerRef.current?.pause();
    } catch {
      // 무시
    }
    if (!allowedRef.current) return;
    startFadeIn();
  }, [clearFadeTimer, setVolumeSafe, startFadeIn]);

  /** 사용자가 우주선 탐사를 저장/중단하거나 화면을 닫을 때 호출: 부드럽게 페이드아웃 후 정지 */
  const onMissionStop = useCallback(
    (onDone?: () => void) => {
      startingPendingRef.current = false;
      fadingOutKeyRef.current = arrivalKey;
      if (activeRef.current && currentVolumeRef.current > 0.01) {
        manualStoppingRef.current = true;
        fadeTo(currentVolumeRef.current, 0, MANUAL_FADE_OUT_MS, 'easeOut', () => {
          manualStoppingRef.current = false;
          activeRef.current = false;
          try {
            playerRef.current?.pause();
          } catch {
            // 무시
          }
          onDone?.();
        });
      } else {
        stopImmediate();
        onDone?.();
      }
    },
    [arrivalKey, fadeTo, stopImmediate],
  );

  // 도착 직전 구간에 진입하면 남은 시간에 맞춰 부드럽게 페이드아웃 후 정지한다.
  useEffect(() => {
    if (!visible || !running || arrived) return;
    if (remainingSeconds <= 0 || remainingSeconds > ARRIVAL_FADE_OUT_LEAD_SECONDS) return;
    if (fadingOutKeyRef.current === arrivalKey) return;
    fadingOutKeyRef.current = arrivalKey;
    if (!activeRef.current) return;

    const fadeMs = Math.max(400, (remainingSeconds - 0.15) * 1000);
    fadeTo(currentVolumeRef.current, 0, fadeMs, 'easeOut', () => {
      activeRef.current = false;
      try {
        playerRef.current?.pause();
      } catch {
        // 무시
      }
    });
  }, [visible, running, arrived, remainingSeconds, arrivalKey, fadeTo]);

  // 도착 직전 구간을 건너뛰고 바로 도착 상태가 되었을 때 부드럽게 페이드아웃 후 정지한다.
  useEffect(() => {
    if (!visible || !arrived) return;
    if (fadingOutKeyRef.current === arrivalKey) return;
    fadingOutKeyRef.current = arrivalKey;
    if (activeRef.current && currentVolumeRef.current > 0.01) {
      manualStoppingRef.current = true;
      fadeTo(currentVolumeRef.current, 0, MANUAL_FADE_OUT_MS, 'easeOut', () => {
        manualStoppingRef.current = false;
        activeRef.current = false;
        try {
          playerRef.current?.pause();
        } catch {
          // 무시
        }
      });
    } else {
      stopImmediate();
    }
  }, [visible, arrived, arrivalKey, fadeTo, stopImmediate]);

  // 외부에서 타이머가 멈췄거나 모달이 닫혔을 때 오디오를 정리한다.
  useEffect(() => {
    if (!visible) {
      manualStoppingRef.current = false;
      startingPendingRef.current = false;
      stopImmediate();
      return;
    }
    if (!running && !manualStoppingRef.current && !startingPendingRef.current) {
      stopImmediate();
    }
  }, [visible, running, stopImmediate]);

  return {
    onMissionStart,
    onMissionStop,
  };
}
