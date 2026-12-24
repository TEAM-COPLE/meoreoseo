import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

const SPACE_SHIP_SOUND = require('@/assets/sounds/Space_Ship.wav');
const SEATBELT_CLICK_SOUND = require('@/assets/sounds/Seatbelt_Click.mp3');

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
  const bucklePlayerRef = useRef<AudioPlayer | null>(null);
  const allowedRef = useRef(allowed);
  const targetVolumeRef = useRef(targetVolume);

  useEffect(() => {
    allowedRef.current = allowed;
    targetVolumeRef.current = targetVolume;
  }, [allowed, targetVolume]);

  const fadeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const buckleResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionTokenRef = useRef(0);
  const currentVolumeRef = useRef(0);
  const activeRef = useRef(false);
  const fadingOutKeyRef = useRef<string | null>(null);
  const endedKeyRef = useRef<string | null>(null);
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
    let buckle: AudioPlayer | null = null;
    try {
      player = createAudioPlayer(SPACE_SHIP_SOUND);
      buckle = createAudioPlayer(SEATBELT_CLICK_SOUND);
      player.loop = true;
      player.volume = 0;
    } catch {
      // 오디오 모듈이 없는 환경에서는 조용히 무시한다.
    }
    playerRef.current = player;
    bucklePlayerRef.current = buckle;

    return () => {
      manualStoppingRef.current = false;
      startingPendingRef.current = false;
      if (buckleResetTimerRef.current !== null) {
        clearTimeout(buckleResetTimerRef.current);
        buckleResetTimerRef.current = null;
      }
      stopImmediate();
      playerRef.current = null;
      bucklePlayerRef.current = null;
      try {
        player?.remove();
      } catch {
        // 무시
      }
      try {
        buckle?.remove();
      } catch {
        // 무시
      }
    };
  }, [stopImmediate]);

  /**
   * 5점식 안전벨트 버클 체결/해제 찰칵 효과음을 즉시 재생한다.
   * 재생 종료 후 0초 위치로 미리 되감아 두어 다음 재생 시 await seekTo 지연 없이 애니메이션과 정확히 맞물린다.
   */
  const playSeatbeltClick = useCallback(() => {
    if (!allowedRef.current) return;
    const player = bucklePlayerRef.current;
    if (!player) return;
    const targetVol = targetVolumeRef.current > 0 ? targetVolumeRef.current : 0.9;
    try {
      player.volume = targetVol;
    } catch {
      // 무시
    }

    const startPlayback = () => {
      try {
        player.play();
      } catch {
        // 오디오 재생이 실패해도 애니메이션/타이머는 계속한다.
      }
      if (buckleResetTimerRef.current !== null) {
        clearTimeout(buckleResetTimerRef.current);
      }
      buckleResetTimerRef.current = setTimeout(() => {
        buckleResetTimerRef.current = null;
        const p = bucklePlayerRef.current;
        if (!p) return;
        try {
          p.pause();
          void p.seekTo(0).catch(() => undefined);
        } catch {
          // 무시
        }
      }, 880);
    };

    if (player.currentTime < 0.05) {
      startPlayback();
      return;
    }
    void (async () => {
      try {
        await player.seekTo(0);
      } catch {
        // seekTo 실패해도 재생 시도
      }
      startPlayback();
    })();
  }, []);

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

  /** 출발 직후 호출: Space_Ship.wav를 페이드인하며 반복 재생 시작 */
  const onMissionStart = useCallback(() => {
    sessionTokenRef.current += 1;
    clearFadeTimer();
    manualStoppingRef.current = false;
    startingPendingRef.current = true;
    fadingOutKeyRef.current = null;
    endedKeyRef.current = null;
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

  /**
   * 사용자가 우주선 탐사를 저장/중단하거나 화면을 닫을 때 호출:
   * - 엔진음을 부드럽게 페이드아웃 후 정지
   * - playEndSound(기본 true)일 때 비행기 모드 종료 사인처럼 안전벨트 해제 찰칵 소리를 재생한다.
   */
  const onMissionStop = useCallback(
    (onDone?: () => void, options?: { playEndSound?: boolean }) => {
      const shouldPlayEndSound = options?.playEndSound ?? true;
      startingPendingRef.current = false;
      const alreadyEnded = endedKeyRef.current === arrivalKey;
      if (shouldPlayEndSound && !alreadyEnded) {
        endedKeyRef.current = arrivalKey;
      }
      fadingOutKeyRef.current = arrivalKey;

      const finishStop = () => {
        if (shouldPlayEndSound && !alreadyEnded) {
          playSeatbeltClick();
        }
        onDone?.();
      };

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
          finishStop();
        });
      } else {
        stopImmediate();
        finishStop();
      }
    },
    [arrivalKey, fadeTo, playSeatbeltClick, stopImmediate],
  );

  // 도착 직전 구간에 진입하면 남은 시간에 맞춰 엔진음을 부드럽게 페이드아웃 후 정지한다.
  useEffect(() => {
    if (!visible || !running || arrived) return;
    if (remainingSeconds <= 0 || remainingSeconds > ARRIVAL_FADE_OUT_LEAD_SECONDS) return;
    if (fadingOutKeyRef.current === arrivalKey) return;
    fadingOutKeyRef.current = arrivalKey;
    if (!activeRef.current) return;

    const fadeMs = Math.max(400, (remainingSeconds - 0.8) * 1000);
    fadeTo(currentVolumeRef.current, 0, fadeMs, 'easeOut', () => {
      activeRef.current = false;
      try {
        playerRef.current?.pause();
      } catch {
        // 무시
      }
    });
  }, [visible, running, arrived, remainingSeconds, arrivalKey, fadeTo]);

  // 목적지 궤도에 도착하면 엔진음을 정리하고 안전벨트 해제 찰칵 소리를 1회 재생한다.
  useEffect(() => {
    if (!visible || !arrived) return;
    const shouldPlay = endedKeyRef.current !== arrivalKey;
    if (shouldPlay) {
      endedKeyRef.current = arrivalKey;
    }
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
        if (shouldPlay) playSeatbeltClick();
      });
    } else {
      stopImmediate();
      if (shouldPlay) playSeatbeltClick();
    }
  }, [visible, arrived, arrivalKey, fadeTo, playSeatbeltClick, stopImmediate]);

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
    playSeatbeltClick,
  };
}
