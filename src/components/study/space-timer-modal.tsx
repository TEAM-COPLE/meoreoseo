import * as ScreenOrientation from 'expo-screen-orientation';
import {
  CheckCircle2,
  Columns2,
  Compass,
  Globe2,
  LocateFixed,
  Minus,
  Plus,
  Radio,
  Rocket,
  RotateCcw,
  Rows2,
  Save,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { dismissActiveConfirm } from '@/components/ui/confirm-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { confirm } from '@/lib/format';
import {
  ALL_PLANET_IDS,
  buildInterplanetaryRoute,
  computeSpacecraftVelocityKmS,
  currentMilestoneFor,
  routeKeyOf,
  SOLAR_BODIES,
  useSpaceMissionStore,
  type PlanetId,
} from '@/lib/space-mission';
import { formatClock, formatDuration } from '@/lib/study';
import { vibrateTimer } from '@/lib/timer-haptics';

import { ArrivalOverlay } from './arrival-overlay';
import { FadeSlideIn } from './common';
import { SpaceSolar, type SpaceSolarHandle } from './space-solar';
import type { SpaceCameraMode, SpaceSolarState } from './space-solar-html';
import { ThemeModalShell } from './theme-modal-shell';
import { useSpaceAudio, useSpaceAudioSettings } from './use-space-audio';

const SECRET_TEST_ORDER: readonly PlanetId[] = [
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
];
const SECRET_TEST_SEQUENCE: readonly PlanetId[] = [...SECRET_TEST_ORDER, ...SECRET_TEST_ORDER];
const TEST_MODE_SECONDS = 10;

// 모달을 닫았다가 다시 열어도 테스트 모드 해금 여부를 유지한다.
const persistedSpaceTestUi = {
  testModeUnlocked: false,
  testModeEnabled: false,
};

function setPersistedTestModeUnlocked(value: boolean) {
  persistedSpaceTestUi.testModeUnlocked = value;
}

function setPersistedTestModeEnabled(value: boolean) {
  persistedSpaceTestUi.testModeEnabled = value;
}

type Props = {
  visible: boolean;
  running: boolean;
  startedAt?: number | null;
  elapsedSeconds: number;
  subjectName: string | null;
  subjectColor: string;
  busy?: boolean;
  onStart: () => void | Promise<void>;
  onStop: () => void | Promise<void>;
  onClose: () => void;
};

/**
 * 3D 태양계 우주선 탐사 공부 타이머 모달.
 * - 모바일: 세로 스크롤 콕핏 / 웹·넓은 화면(≥900px): 좌측 풀스크린 3D 태양계 + 우측 미션 관제 사이드바
 * - 발사 카운트다운(T-5 / 재점화 T-3) → 순항 텔레메트리 → 중간 저장 → 착륙 성취
 */
export function SpaceTimerModal({
  visible,
  running,
  startedAt = null,
  elapsedSeconds,
  subjectName,
  subjectColor,
  busy = false,
  onStart,
  onStop,
  onClose,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme } = useThemeMode();
  const { width, height } = useWindowDimensions();
  const [landscapeOverride, setLandscapeOverride] = useState<boolean | null>(null);
  const isLandscape = landscapeOverride ?? (width >= 900 || width > height);
  const isWide = isLandscape;
  const solarRef = useRef<SpaceSolarHandle>(null);

  // 우주선 타이머가 열려 있는 동안 모바일 가로/세로 회전을 허용하고, 닫으면 세로로 복원한다.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (visible) {
      ScreenOrientation.unlockAsync().catch(() => {});
      return () => {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      };
    }
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, [visible]);

  function handleToggleOrientation() {
    const nextLandscape = !isLandscape;
    if (Platform.OS !== 'web') {
      setLandscapeOverride(null);
      ScreenOrientation.lockAsync(
        nextLandscape
          ? ScreenOrientation.OrientationLock.LANDSCAPE
          : ScreenOrientation.OrientationLock.PORTRAIT_UP,
      ).catch(() => {
        // 기기에서 방향 잠금을 지원하지 않으면 레이아웃만 전환한다.
        setLandscapeOverride(nextLandscape);
      });
      return;
    }
    setLandscapeOverride(nextLandscape);
  }

  const {
    store,
    setSelectedDestination,
    setActiveSession,
    saveProgress,
    resetCurrentRoute,
    returnToEarthBase,
  } = useSpaceMissionStore();

  // 진행 중인 비행 세션이 있으면 모달을 닫았다 다시 열거나 앱을 재시작해도 출발·도착 행성과 테스트 모드를 그대로 유지한다.
  const activeSession =
    running &&
    store.activeSession &&
    (store.activeSession.startedAt === null || store.activeSession.startedAt === startedAt)
      ? store.activeSession
      : null;
  const origin: PlanetId = activeSession ? activeSession.origin : store.currentBody;
  const destination: PlanetId = activeSession
    ? activeSession.destination
    : store.selectedDestination;
  const spec = useMemo(
    () => buildInterplanetaryRoute(origin, destination),
    [origin, destination],
  );
  const currentKey = routeKeyOf(spec.origin, spec.destination);
  const saved = store.routes[currentKey] ?? {
    accumulatedSeconds: 0,
    sessionsCount: 0,
    lastSavedAt: null,
  };
  const totalVisitedCount = useMemo(
    () => ALL_PLANET_IDS.reduce((sum, id) => sum + (store.visitedCounts[id] ?? 0), 0),
    [store.visitedCounts],
  );

  const [cameraMode, setCameraMode] = useState<SpaceCameraMode>('ship');
  const [showComms, setShowComms] = useState(true);
  const { settings: audioSettings, updateSettings: updateAudioSettings } = useSpaceAudioSettings();
  const [mapInteracting, setMapInteracting] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [exitGuardOpen, setExitGuardOpen] = useState(false);
  const [closingWithFade, setClosingWithFade] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [lockedNotice, setLockedNotice] = useState<string | null>(null);
  const [dismissedArrivalKey, setDismissedArrivalKey] = useState<string | null>(null);
  const [testModeUnlocked, setTestModeUnlocked] = useState(
    () => persistedSpaceTestUi.testModeUnlocked,
  );
  const [testModeEnabled, setTestModeEnabled] = useState(
    () => persistedSpaceTestUi.testModeEnabled,
  );
  const secretStepRef = useRef(0);
  const launchingRef = useRef(false);
  const stoppingRef = useRef(false);

  const effectiveTestMode = activeSession ? activeSession.testMode : testModeEnabled;

  useEffect(() => {
    if (!running) {
      if (!launchingRef.current && store.activeSession) {
        setActiveSession(null);
      }
      stoppingRef.current = false;
      return;
    }
    launchingRef.current = false;
    const existing = store.activeSession;
    if (existing && existing.startedAt === null && startedAt !== null) {
      setActiveSession({ ...existing, startedAt });
    } else if (!existing) {
      setActiveSession({
        startedAt,
        origin: store.currentBody,
        destination: store.selectedDestination,
        testMode: testModeEnabled,
      });
    }
  }, [
    running,
    startedAt,
    store.activeSession,
    store.currentBody,
    store.selectedDestination,
    testModeEnabled,
    setActiveSession,
  ]);

  const effectiveTargetSeconds = effectiveTestMode ? TEST_MODE_SECONDS : spec.targetSeconds;
  const effectiveSavedSeconds = effectiveTestMode ? 0 : saved.accumulatedSeconds;
  const sessionElapsed = running ? elapsedSeconds : 0;
  const totalMissionSeconds = Math.min(
    effectiveTargetSeconds,
    effectiveSavedSeconds + sessionElapsed,
  );
  const progress =
    effectiveTargetSeconds > 0 ? Math.min(1, totalMissionSeconds / effectiveTargetSeconds) : 0;
  const remainingSeconds = Math.max(0, effectiveTargetSeconds - totalMissionSeconds);
  const arrived = totalMissionSeconds >= effectiveTargetSeconds;
  const arrivalKey = `${startedAt ?? 0}:${spec.origin}:${spec.destination}:${totalVisitedCount}`;
  const showArrivalOverlay = running && arrived && dismissedArrivalKey !== arrivalKey;

  const vibratedArrivalRef = useRef<string | null>(null);
  useEffect(() => {
    if (!running || !arrived || vibratedArrivalRef.current === arrivalKey) return;
    vibratedArrivalRef.current = arrivalKey;
    vibrateTimer('complete');
  }, [running, arrived, arrivalKey]);

  const { onMissionStart, onMissionStop } = useSpaceAudio({
    visible,
    running,
    arrived,
    remainingSeconds,
    arrivalKey,
    settings: audioSettings,
  });

  const handleBackRequest = useCallback(() => {
    if (closingWithFade) return;
    if (dismissActiveConfirm()) return;
    if (exitGuardOpen) {
      setExitGuardOpen(false);
      return;
    }
    if (countdown !== null) {
      setCountdown(null);
      return;
    }
    if (showArrivalOverlay) {
      setDismissedArrivalKey(arrivalKey);
      return;
    }
    if (running) {
      setExitGuardOpen(true);
      return;
    }
    onClose();
  }, [
    closingWithFade,
    exitGuardOpen,
    countdown,
    showArrivalOverlay,
    arrivalKey,
    running,
    onClose,
  ]);

  // Android 하드웨어 뒤로가기 버튼·제스처 및 웹 ESC 키 대비책
  useEffect(() => {
    if (!visible) return;
    if (Platform.OS === 'android') {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBackRequest();
        return true;
      });
      return () => sub.remove();
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        handleBackRequest();
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
    return undefined;
  }, [visible, handleBackRequest]);

  // 발사 카운트다운 타이머
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const doneTimer = setTimeout(() => {
        setCountdown(null);
        vibrateTimer('complete');
        launchingRef.current = true;
        setActiveSession({
          startedAt: null,
          origin: spec.origin,
          destination: spec.destination,
          testMode: testModeEnabled,
        });
        onMissionStart();
        void onStart();
      }, 450);
      return () => clearTimeout(doneTimer);
    }
    vibrateTimer('start');
    const tick = setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 850);
    return () => clearTimeout(tick);
  }, [countdown, spec.origin, spec.destination, testModeEnabled, setActiveSession, onMissionStart, onStart]);

  const flownKm = Math.round(spec.distanceKm * progress);
  const remainingKm = Math.max(0, spec.distanceKm - flownKm);
  const formatDaysLabel = (sec: number) => {
    const days = sec / 86400;
    if (days < 0.1) return `${Math.max(1, Math.round(sec / 60))}분`;
    const rounded = Math.round(days * 10) / 10;
    return Number.isInteger(rounded) ? `${rounded}일` : `약 ${rounded}일`;
  };
  const targetDaysLabel = effectiveTestMode ? '10초 테스트' : formatDaysLabel(spec.targetSeconds);
  const remainingDaysLabel = effectiveTestMode
    ? `${remainingSeconds}초`
    : formatDaysLabel(remainingSeconds);
  const percentText =
    progress >= 1
      ? '100'
      : progress > 0 && progress < 0.01
        ? (progress * 100).toFixed(2)
        : progress > 0 && progress < 0.1
          ? (progress * 100).toFixed(1)
          : Math.round(progress * 100).toString();
  const velocityKmS = computeSpacecraftVelocityKmS(spec, progress, running);
  const activeMilestone = useMemo(() => currentMilestoneFor(spec, progress), [spec, progress]);

  // T-5 카운트다운 → 이륙 직후 실시간 초 단위 관제 → 심우주 진행률 마일스톤을 하나로 자연스럽게 연결
  const liveComms = useMemo(() => {
    type CommEntry = { key: string; callsign: string; phase: string; tag: string; message: string };
    const entries: CommEntry[] = [];

    if (!running && totalMissionSeconds === 0) {
      entries.push({
        key: 'standby',
        callsign: 'HOUSTON',
        phase: '발사 대기',
        tag: 'T-00:00:05',
        message: `${spec.originBody.name} 기지 최종 점검 완료(GO). 발사 버튼을 누르면 ${spec.destBody.name}행 T-5 카운트다운이 시작됩니다.`,
      });
      return entries;
    }

    // 이륙 직후 실제 경과 시간(MET) 기준 발사 시퀀스 교신
    const launchSteps: readonly { atSec: number; callsign: string; phase: string; tag: string; message: string }[] = [
      {
        atSec: 0,
        callsign: 'HOUSTON',
        phase: '이륙 (LIFTOFF)',
        tag: 'T+00:00',
        message: `LIFTOFF! ${spec.originBody.name} 기지 이탈 확인. ${spec.destBody.name}을(를) 향해 상승을 시작합니다.`,
      },
      {
        atSec: 15,
        callsign: 'FIDO',
        phase: '피치·롤 기동',
        tag: 'T+00:15',
        message: '피치·롤 프로그램 완료. 목표 궤도 방위각으로 안정적으로 상승 중입니다.',
      },
      {
        atSec: 60,
        callsign: 'FLIGHT',
        phase: 'MAX-Q 통과',
        tag: 'T+01:00',
        message: '음속 돌파 및 최대 동압 구간(MAX-Q) 통과! 기체 구조 및 추력 모두 정상입니다.',
      },
      {
        atSec: 150,
        callsign: 'PROP',
        phase: '1단 분리 (MECO)',
        tag: 'T+02:30',
        message: '1단 부스터 엔진 정지(MECO) 및 단 분리 성공! 2단 상단 엔진 점화 확인.',
      },
      {
        atSec: 300,
        callsign: 'CAPCOM',
        phase: '저궤도 진입',
        tag: 'T+05:00',
        message: `${spec.originBody.name} 저궤도 진입 완료. ${spec.destBody.name} 전이 궤도 순항에 들어갑니다.`,
      },
    ];

    for (const step of launchSteps) {
      if (totalMissionSeconds >= step.atSec) {
        entries.push({
          key: `met:${step.atSec}`,
          callsign: step.callsign,
          phase: step.phase,
          tag: step.tag,
          message: step.message,
        });
      }
    }

    // 심우주 진행률 마일스톤 (10% 이상 구간부터 자연스럽게 이어짐)
    for (const m of spec.milestones) {
      if (m.at >= 0.1 && progress + 0.0001 >= m.at) {
        entries.push({
          key: `pct:${m.at}`,
          callsign: m.callsign,
          phase: m.phase,
          tag: `${Math.round(m.at * 100)}%`,
          message: m.message,
        });
      }
    }

    return entries.reverse();
  }, [running, totalMissionSeconds, spec, progress]);

  const livePhaseLabel = liveComms[0]?.phase ?? activeMilestone.phase;

  const countdownCallout = useMemo(() => {
    if (countdown === null) return null;
    const isResume = saved.accumulatedSeconds > 0;
    if (isResume) {
      switch (countdown) {
        case 3: return { callsign: 'PROP', text: '심우주 추진기 예열 및 자세 정렬 확인' };
        case 2: return { callsign: 'NAV', text: '항법 컴퓨터 전이 궤도 벡터 고정' };
        case 1: return { callsign: 'CAPCOM', text: '추진기 재점화 1초 전 · 전 계통 GO' };
        default: return { callsign: 'HOUSTON', text: 'IGNITION! 저장 위치에서 순항을 재개합니다!' };
      }
    }
    switch (countdown) {
      case 5: return { callsign: 'FLIGHT', text: '주 엔진 점화 시퀀스 개시 (Main Engine Start)' };
      case 4: return { callsign: 'PROP', text: '추진제 점화 확인 · 추력 상승 중' };
      case 3: return { callsign: 'FIDO', text: '주 엔진 100% 추력 도달 · 자세 제어 정상' };
      case 2: return { callsign: 'HOUSTON', text: '발사대 고정 클램프 해제 준비' };
      case 1: return { callsign: 'CAPCOM', text: '전 계통 GO! 이륙 1초 전' };
      default: return { callsign: 'HOUSTON', text: `LIFTOFF! ${spec.originBody.name}에서 ${spec.destBody.name}으로 이륙합니다!` };
    }
  }, [countdown, saved.accumulatedSeconds, spec.originBody.name, spec.destBody.name]);

  const solarState = useMemo<SpaceSolarState>(
    () => ({
      origin: spec.origin,
      destination: spec.destination,
      progress,
      remainingSeconds,
      running,
      arrived,
      cameraMode,
    }),
    [spec.origin, spec.destination, progress, remainingSeconds, running, arrived, cameraMode],
  );

  function handleLaunchPress() {
    if (busy || running || arrived || countdown !== null) return;
    setSaveNotice(null);
    setLockedNotice(null);
    setCountdown(saved.accumulatedSeconds > 0 ? 3 : 5);
  }

  function handleSecretPlanetTap(planetId: PlanetId) {
    if (testModeUnlocked) return;
    const expected = SECRET_TEST_SEQUENCE[secretStepRef.current];
    if (planetId === expected) {
      secretStepRef.current += 1;
      if (secretStepRef.current >= SECRET_TEST_SEQUENCE.length) {
        secretStepRef.current = 0;
        setPersistedTestModeUnlocked(true);
        setTestModeUnlocked(true);
        vibrateTimer('complete');
        setSaveNotice('⚡ 10초 도착 테스트 모드 버튼이 상단에 해금되었어요!');
      }
    } else {
      secretStepRef.current = planetId === SECRET_TEST_SEQUENCE[0] ? 1 : 0;
    }
  }

  function handleSaveAndStop(afterFadeOut?: () => void) {
    if (!running || busy || stoppingRef.current) return;
    stoppingRef.current = true;
    const added = sessionElapsed;
    vibrateTimer('stop');
    if (added > 0) {
      const saveAmount = effectiveTestMode && arrived ? spec.targetSeconds : added;
      const { arrivedNow } = saveProgress(spec.origin, spec.destination, saveAmount);
      if (arrivedNow) {
        setSaveNotice(
          `${spec.destBody.name}에 도착했어요! 이제 ${spec.destBody.name}에서 다른 행성으로 바로 출발할 수 있어요.`,
        );
      } else {
        const nextPct = Math.min(
          100,
          Math.round(((saved.accumulatedSeconds + added) / spec.targetSeconds) * 100),
        );
        setSaveNotice(
          `현재 우주선 위치(${spec.originBody.name}→${spec.destBody.name} ${nextPct}%)와 공부 기록을 저장했어요.`,
        );
      }
    }
    setActiveSession(null);
    const fadeDone = new Promise<void>((resolve) => {
      onMissionStop(resolve);
    });
    const stopDone = Promise.resolve(onStop());
    void Promise.all([fadeDone, stopDone]).finally(() => {
      stoppingRef.current = false;
      afterFadeOut?.();
    });
  }

  async function handleResetVoyage() {
    if (running) return;
    const ok = await confirm({
      title: `${spec.originBody.name} → ${spec.destBody.name} 항해를 초기화할까요?`,
      message: `현재 저장된 비행 위치가 ${spec.originBody.name} 출발 기지로 돌아갑니다. (방문 기록과 공부 기록은 유지돼요)`,
      confirmLabel: '초기화',
    });
    if (!ok) return;
    resetCurrentRoute(spec.origin, spec.destination);
    setSaveNotice(`${spec.originBody.name} 출발 기지에서 새 항해를 준비했어요.`);
  }

  async function handleReturnEarthBase() {
    if (running || origin === 'earth') return;
    const ok = await confirm({
      title: '지구 본부 기지로 복귀할까요?',
      message: '현재 정박 위치를 지구(LC-39A)로 옮깁니다. (행성 방문 기록과 공부 기록은 유지돼요)',
      confirmLabel: '지구로 복귀',
    });
    if (!ok) return;
    returnToEarthBase();
    setSaveNotice('지구 본부 기지로 복귀했어요.');
  }

  const isDark = resolvedScheme === 'dark';
  const cockpitBg = isDark ? '#070A12' : '#0D1220';
  const cockpitBorder = isDark ? '#1B2336' : '#1E293B';
  const accent = '#FFFFFF';
  const accentMuted = 'rgba(255, 255, 255, 0.62)';
  const pathAccent = arrived ? '#4ADE80' : spec.accentColor;

  const solarViewportNode = (
    <View style={[styles.solarArea, isWide && styles.solarAreaWide]}>
      <SpaceSolar
        ref={solarRef}
        state={solarState}
        height={isWide ? undefined : 296}
        onInteractChange={setMapInteracting}
      />

      {/* 상단 오버레이: 미션 코드 / 과목 + 현재 단계 */}
      <View pointerEvents="none" style={styles.topOverlay}>
        <View style={styles.overlayPill}>
          <Rocket size={12} color={pathAccent} strokeWidth={2.2} />
          <ThemedText type="smallBold" style={{ color: accent, fontSize: 12 }}>
            {spec.missionCode}
          </ThemedText>
          {subjectName ? (
            <>
              <ThemedText type="small" style={{ color: accentMuted, fontSize: 12 }}>
                ·
              </ThemedText>
              <View style={[styles.subjectDot, { backgroundColor: subjectColor }]} />
              <ThemedText
                type="small"
                numberOfLines={1}
                style={{ color: accent, fontSize: 12 }}>
                {subjectName}
              </ThemedText>
            </>
          ) : null}
        </View>

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: arrived
                ? 'rgba(16, 40, 26, 0.88)'
                : running
                  ? 'rgba(14, 34, 62, 0.88)'
                  : 'rgba(10, 14, 24, 0.82)',
              borderColor: arrived
                ? 'rgba(74, 222, 128, 0.5)'
                : running
                  ? 'rgba(56, 189, 248, 0.5)'
                  : 'rgba(255, 255, 255, 0.16)',
            },
          ]}>
          {arrived ? <CheckCircle2 size={12} color="#4ADE80" strokeWidth={2.2} /> : null}
          <ThemedText
            type="smallBold"
            style={{
              color: arrived ? '#4ADE80' : running ? '#7DD3FC' : accentMuted,
              fontSize: 11,
            }}>
            {livePhaseLabel}
          </ThemedText>
        </View>
      </View>

      {/* 우측 하단 줌/초점 컨트롤 */}
      <View style={styles.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="태양계 확대"
          onPress={() => solarRef.current?.zoomIn()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <Plus size={15} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="태양계 축소"
          onPress={() => solarRef.current?.zoomOut()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <Minus size={15} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="우주선 중심으로 이동"
          onPress={() => {
            setCameraMode('ship');
            solarRef.current?.focusMode('ship');
          }}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <LocateFixed size={14} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );

  const telemetryNode = (
    <View
      style={[
        styles.telemetryFooter,
        isWide
          ? {
              backgroundColor: cockpitBg,
              borderColor: cockpitBorder,
              borderWidth: 1,
              borderRadius: Radius.large,
            }
          : { borderTopWidth: 1, borderTopColor: cockpitBorder },
      ]}>
      <View style={styles.routeHeader}>
        <View>
          <ThemedText type="smallBold" style={{ color: accent, fontSize: 17 }}>
            {spec.originBody.name}
          </ThemedText>
          <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
            출발 · {spec.originBody.nameEn}
          </ThemedText>
        </View>
        <View style={styles.progressCenter}>
          <ThemedText type="smallBold" style={{ color: pathAccent, fontSize: 14 }}>
            {percentText}% 달성
          </ThemedText>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${Math.min(100, progress * 100)}%`, backgroundColor: pathAccent },
              ]}
            />
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <ThemedText type="smallBold" style={{ color: accent, fontSize: 17 }}>
            {spec.destBody.name}
          </ThemedText>
          <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
            도착 · {spec.destBody.nameEn}
          </ThemedText>
        </View>
      </View>

      <View style={styles.achievementBanner}>
        <Sparkles size={14} color={pathAccent} strokeWidth={2} />
        <ThemedText type="small" style={{ color: '#E2E8F0', flex: 1, fontSize: 12 }}>
          {totalMissionSeconds > 0
            ? `지금까지 ${saved.sessionsCount + (running ? 1 : 0)}번의 공부(${formatDuration(totalMissionSeconds)})로 ${flownKm.toLocaleString('ko-KR')} km까지 왔어요!`
            : `${spec.originBody.name} → ${spec.destBody.name} ${spec.distanceKm.toLocaleString('ko-KR')} km · 누적 ${formatDuration(spec.targetSeconds)} (${targetDaysLabel}) 공부로 완주해요.`}
        </ThemedText>
      </View>

      <View style={styles.metricsGrid}>
        <View style={styles.metricCell}>
          <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
            누적 공부
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: accent, fontVariant: ['tabular-nums'] }}>
            {formatClock(totalMissionSeconds)}
          </ThemedText>
        </View>
        <View style={styles.metricCell}>
          <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
            남은 공부 ({remainingDaysLabel})
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: accent, fontVariant: ['tabular-nums'] }}>
            {formatClock(remainingSeconds)}
          </ThemedText>
        </View>
        <View style={styles.metricCell}>
          <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
            현재 속도
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: pathAccent, fontVariant: ['tabular-nums'] }}>
            {velocityKmS.toFixed(1)} km/s
          </ThemedText>
        </View>
        <View style={styles.metricCell}>
          <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
            남은 거리
          </ThemedText>
          <ThemedText type="smallBold" style={{ color: accent, fontVariant: ['tabular-nums'] }}>
            {remainingKm >= 1_000_000
              ? `${(remainingKm / 10_000).toLocaleString('ko-KR', { maximumFractionDigits: 0 })}만 km`
              : `${remainingKm.toLocaleString('ko-KR')} km`}
          </ThemedText>
        </View>
      </View>
    </View>
  );

  const controlsAndLogsNode = (
    <>
      {saveNotice ? (
        <View
          style={[
            styles.noticeBox,
            { backgroundColor: theme.tintSoft, borderColor: theme.tint },
          ]}>
          <ThemedText type="small" themeColor="tint">
            {saveNotice}
          </ThemedText>
        </View>
      ) : null}

      {/* 발사 / 중간 저장 / 새 탐사 액션 버튼 */}
      <View style={styles.actionRow}>
        {running ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => handleSaveAndStop()}
            style={({ pressed }) => [
              styles.mainActionBtn,
              {
                backgroundColor: arrived ? theme.success : theme.tint,
                opacity: busy ? 0.55 : pressed ? 0.8 : 1,
              },
            ]}>
            <Save size={18} color={theme.onTint} strokeWidth={2} />
            <ThemedText type="default" style={[styles.mainActionText, { color: theme.onTint }]}>
              {arrived
                ? `${spec.destBody.name} 착륙 완료 · 기록 저장 & 정박하기`
                : `현재 위치(${percentText}%) 저장하고 멈추기`}
            </ThemedText>
          </Pressable>
        ) : arrived ? (
          <Pressable
            accessibilityRole="button"
            onPress={handleResetVoyage}
            style={({ pressed }) => [
              styles.mainActionBtn,
              {
                backgroundColor: theme.tint,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <RotateCcw size={18} color={theme.onTint} strokeWidth={2} />
            <ThemedText type="default" style={[styles.mainActionText, { color: theme.onTint }]}>
              {spec.destBody.name} 완주 완료! 새 탐사 시작하기
            </ThemedText>
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={busy || countdown !== null}
              onPress={handleLaunchPress}
              style={({ pressed }) => [
                styles.mainActionBtn,
                {
                  backgroundColor: theme.tint,
                  opacity: busy || countdown !== null ? 0.55 : pressed ? 0.8 : 1,
                },
              ]}>
              <Rocket size={18} color={theme.onTint} strokeWidth={2} />
              <ThemedText type="default" style={[styles.mainActionText, { color: theme.onTint }]}>
                {saved.accumulatedSeconds > 0
                  ? `${spec.originBody.name} → ${spec.destBody.name} ${percentText}% 이어서 비행`
                  : `${spec.originBody.name}에서 ${spec.destBody.name}으로 발사하기`}
              </ThemedText>
            </Pressable>
            {saved.accumulatedSeconds > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleResetVoyage}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}>
                <RotateCcw size={15} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText type="smallBold" themeColor="textSecondary">
                  처음부터 다시
                </ThemedText>
              </Pressable>
            ) : null}
          </>
        )}
      </View>

      {/* 태양계 행성 도감 & 행성 간 연쇄 탐사 선택 */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <View style={styles.sectionHeader}>
          <ThemedText type="smallBold">
            현재 정박: {spec.originBody.name} → 다음 목적지
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            총 완주 {totalVisitedCount}회
          </ThemedText>
        </View>

        <View style={styles.planetGrid}>
          {SOLAR_BODIES.map((body) => {
            const isCurrentOrigin = body.id === spec.origin;
            const isSelected = !isCurrentOrigin && body.id === spec.destination;
            const visited = store.visitedCounts[body.id] ?? 0;
            const legSpec = isCurrentOrigin
              ? null
              : buildInterplanetaryRoute(spec.origin, body.id);
            const legSaved = legSpec
              ? store.routes[routeKeyOf(spec.origin, body.id)]
              : undefined;
            const legPct =
              legSpec && legSaved
                ? Math.min(
                    100,
                    Math.round((legSaved.accumulatedSeconds / legSpec.targetSeconds) * 100),
                  )
                : 0;

            return (
              <Pressable
                key={body.id}
                accessibilityRole="button"
                disabled={running && !isSelected}
                onPress={() => {
                  handleSecretPlanetTap(body.id);
                  if (isCurrentOrigin) {
                    setLockedNotice(
                      `현재 ${body.name}에 정박 중이에요. 다른 행성을 선택해 출발하세요!`,
                    );
                    return;
                  }
                  if (running) return;
                  setLockedNotice(null);
                  setSaveNotice(null);
                  setSelectedDestination(body.id);
                }}
                style={({ pressed }) => [
                  styles.planetChip,
                  {
                    backgroundColor: isSelected
                      ? theme.tint
                      : isCurrentOrigin
                        ? theme.tintSoft
                        : theme.background,
                    borderColor: isSelected || isCurrentOrigin ? theme.tint : theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}>
                <View style={styles.planetChipTop}>
                  <View style={[styles.planetDot, { backgroundColor: body.accentColor }]} />
                  <ThemedText
                    type="smallBold"
                    numberOfLines={1}
                    style={{
                      color: isSelected ? theme.onTint : theme.text,
                      flex: 1,
                    }}>
                    {body.name}
                  </ThemedText>
                  {isCurrentOrigin ? (
                    <ThemedText type="smallBold" style={{ fontSize: 10, color: theme.tint }}>
                      현재
                    </ThemedText>
                  ) : legPct > 0 ? (
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 11,
                        color: isSelected ? theme.onTint : theme.tint,
                      }}>
                      {legPct}%
                    </ThemedText>
                  ) : visited > 0 ? (
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 10,
                        color: isSelected ? theme.onTint : theme.success,
                      }}>
                      ✓{visited}
                    </ThemedText>
                  ) : null}
                </View>
                <ThemedText
                  type="small"
                  numberOfLines={1}
                  style={{
                    fontSize: 10,
                    color: isSelected ? theme.onTint : theme.textSecondary,
                    opacity: isSelected ? 0.85 : 1,
                  }}>
                  {isCurrentOrigin
                    ? '현재 정박 위치'
                    : legSpec
                      ? `${formatDaysLabel(legSpec.targetSeconds)} 소요`
                      : body.distanceLabel}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        {origin !== 'earth' && !running ? (
          <Pressable
            accessibilityRole="button"
            onPress={handleReturnEarthBase}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                backgroundColor: theme.background,
                borderColor: theme.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}>
            <Globe2 size={14} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="smallBold" themeColor="textSecondary">
              지구 본부 기지로 즉시 복귀
            </ThemedText>
          </Pressable>
        ) : null}

        {lockedNotice ? (
          <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12 }}>
            {lockedNotice}
          </ThemedText>
        ) : null}
      </View>

      {/* 휴스턴 관제 교신 로그 */}
      {showComms ? (
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: cockpitBg, borderColor: cockpitBorder },
          ]}>
          <View style={styles.sectionHeader}>
            <View style={styles.topTitleRow}>
              <Radio size={14} color={pathAccent} strokeWidth={2} />
              <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
                미션 관제 교신 ({spec.missionCode})
              </ThemedText>
            </View>
            <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
              수신 {liveComms.length}건
            </ThemedText>
          </View>

          <View style={styles.commsList}>
            {liveComms.map((m) => (
              <FadeSlideIn key={`${currentKey}:${m.key}`}>
                <View style={[styles.commsRow, { borderLeftColor: pathAccent }]}>
                  <View style={styles.commsMeta}>
                    <ThemedText type="smallBold" style={{ color: pathAccent, fontSize: 11 }}>
                      {m.callsign}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
                      {m.phase} · {m.tag}
                    </ThemedText>
                  </View>
                  <ThemedText type="small" style={{ color: '#E2E8F0', fontSize: 12 }}>
                    {m.message}
                  </ThemedText>
                </View>
              </FadeSlideIn>
            ))}
          </View>
        </View>
      ) : null}
    </>
  );

  const toolbarNode = (
    <>
      {(
        [
          { id: 'ship', label: '우주선 추적', Icon: Rocket },
          { id: 'solar', label: '태양계 전체', Icon: Globe2 },
          { id: 'target', label: `${spec.destBody.name} 보기`, Icon: Compass },
        ] as const
      ).map(({ id, label, Icon }) => {
        const active = cameraMode === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            onPress={() => {
              setCameraMode(id);
              solarRef.current?.focusMode(id);
            }}
            style={({ pressed }) => [
              styles.topPillBtn,
              {
                backgroundColor: active ? theme.tint : theme.backgroundElement,
                borderColor: active ? theme.tint : theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}>
            <Icon
              size={13}
              color={active ? theme.onTint : theme.textSecondary}
              strokeWidth={2}
            />
            <ThemedText
              type="smallBold"
              style={{ color: active ? theme.onTint : theme.text, fontSize: 12 }}>
              {label}
            </ThemedText>
          </Pressable>
        );
      })}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={audioSettings.enabled ? '우주선 소리 끄기' : '우주선 소리 켜기'}
        accessibilityState={{ selected: audioSettings.enabled }}
        onPress={() => updateAudioSettings({ enabled: !audioSettings.enabled })}
        style={({ pressed }) => [
          styles.topPillBtn,
          {
            backgroundColor: audioSettings.enabled ? theme.tint : theme.backgroundElement,
            borderColor: audioSettings.enabled ? theme.tint : theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}>
        {audioSettings.enabled ? (
          <Volume2 size={13} color={theme.onTint} strokeWidth={2} />
        ) : (
          <VolumeX size={13} color={theme.textSecondary} strokeWidth={2} />
        )}
        <ThemedText
          type="smallBold"
          style={{ color: audioSettings.enabled ? theme.onTint : theme.text, fontSize: 12 }}>
          {audioSettings.enabled ? '소리 ON' : '소리 OFF'}
        </ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: showComms }}
        onPress={() => setShowComms((prev) => !prev)}
        style={({ pressed }) => [
          styles.topPillBtn,
          {
            backgroundColor: showComms ? theme.tint : theme.backgroundElement,
            borderColor: showComms ? theme.tint : theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}>
        <Radio
          size={13}
          color={showComms ? theme.onTint : theme.textSecondary}
          strokeWidth={2}
        />
        <ThemedText
          type="smallBold"
          style={{ color: showComms ? theme.onTint : theme.text, fontSize: 12 }}>
          {showComms ? '관제 ON' : '관제 OFF'}
        </ThemedText>
      </Pressable>
      {Platform.OS !== 'web' ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isLandscape ? '세로 모드로 전환' : '가로 모드로 전환'}
          hitSlop={6}
          onPress={handleToggleOrientation}
          style={({ pressed }) => [
            styles.topPillBtn,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}>
          {isLandscape ? (
            <Rows2 size={13} color={theme.textSecondary} strokeWidth={2} />
          ) : (
            <Columns2 size={13} color={theme.textSecondary} strokeWidth={2} />
          )}
          <ThemedText type="smallBold" style={{ fontSize: 12 }}>
            {isLandscape ? '세로' : '가로'}
          </ThemedText>
        </Pressable>
      ) : null}
      {testModeUnlocked ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: testModeEnabled }}
          disabled={running}
          onPress={() => {
            const nextEnabled = !testModeEnabled;
            setPersistedTestModeEnabled(nextEnabled);
            setTestModeEnabled(nextEnabled);
            setSaveNotice(
              nextEnabled
                ? '⚡ 테스트 모드 ON: 모든 행성에 10초 만에 도착합니다.'
                : '테스트 모드를 끄고 현실 속도로 복귀했어요.',
            );
          }}
          style={({ pressed }) => [
            styles.topPillBtn,
            {
              backgroundColor: testModeEnabled ? '#EAB308' : theme.backgroundElement,
              borderColor: testModeEnabled ? '#EAB308' : theme.border,
              opacity: running ? 0.5 : pressed ? 0.75 : 1,
            },
          ]}>
          <Zap
            size={13}
            color={testModeEnabled ? '#09090B' : '#EAB308'}
            strokeWidth={2.2}
          />
          <ThemedText
            type="smallBold"
            style={{ color: testModeEnabled ? '#09090B' : theme.text, fontSize: 12 }}>
            {testModeEnabled ? '테스트 10초 ON' : '테스트 10초'}
          </ThemedText>
        </Pressable>
      ) : null}
    </>
  );

  return (
    <ThemeModalShell
      visible={visible}
      title="우주선 탐사"
      Icon={Rocket}
      toolbar={toolbarNode}
      wide={isWide}
      scrollEnabled={!mapInteracting}
      leftPane={solarViewportNode}
      leftPaneCardStyle={{ backgroundColor: cockpitBg, borderColor: cockpitBorder }}
      rightPane={
        <>
          {telemetryNode}
          {controlsAndLogsNode}
        </>
      }
      portraitBody={
        <>
          <View
            style={[
              styles.cockpitCard,
              { backgroundColor: cockpitBg, borderColor: cockpitBorder },
            ]}>
            {solarViewportNode}
            {telemetryNode}
          </View>
          {controlsAndLogsNode}
          <ThemedText type="small" themeColor="textSecondary" style={styles.footerHint}>
            3D 태양계를 드래그해 회전하거나 두 손가락(휠)으로 확대·축소할 수 있어요.
          </ThemedText>
        </>
      }
      overlays={
        <>
          {countdown !== null ? (
            <View style={styles.countdownOverlay}>
              <View style={styles.countdownCard}>
                <Rocket size={36} color="#38BDF8" strokeWidth={1.8} />
                <ThemedText
                  type="smallBold"
                  style={styles.countdownMissionLabel}>
                  {saved.accumulatedSeconds > 0
                    ? `${spec.missionCode} · 추진기 재점화`
                    : `${spec.missionCode} · 발사 시퀀스`}
                </ThemedText>
                <ThemedText
                  type="default"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={styles.countdownNumber}>
                  {countdown > 0 ? `T - ${countdown}` : saved.accumulatedSeconds > 0 ? 'IGNITION!' : 'LIFTOFF!'}
                </ThemedText>
                {countdownCallout ? (
                  <View style={styles.countdownCalloutWrap}>
                    <ThemedText type="smallBold" style={styles.countdownCallsign}>
                      {countdownCallout.callsign}
                    </ThemedText>
                    <ThemedText type="small" style={styles.countdownCalloutText}>
                      {countdownCallout.text}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          <ArrivalOverlay
            visible={showArrivalOverlay}
            backgroundColor={spec.arrivalBg}
            icon={Rocket}
            badge={spec.missionCode}
            destination={`${spec.originBody.name} → ${spec.destBody.name} (${spec.landingSite})`}
            saving={busy}
            onSave={() => {
              setDismissedArrivalKey(arrivalKey);
              handleSaveAndStop();
            }}
            onDismiss={() => setDismissedArrivalKey(arrivalKey)}
          />

          {exitGuardOpen ? (
            <View style={styles.exitGuardBackdrop}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="계속 비행하기"
                onPress={() => setExitGuardOpen(false)}
                style={StyleSheet.absoluteFill}
              />
              <View
                style={[
                  styles.exitGuardCard,
                  { backgroundColor: theme.backgroundElement, borderColor: theme.border },
                ]}>
                <View style={[styles.exitGuardIconWrap, { backgroundColor: theme.tintSoft }]}>
                  <Rocket size={22} color={theme.tint} strokeWidth={2} />
                </View>

                <View style={styles.exitGuardTextWrap}>
                  <ThemedText type="default" style={styles.exitGuardTitle}>
                    {arrived ? '착륙 기록을 저장할까요?' : '우주선이 비행 중이에요'}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={styles.exitGuardDesc}>
                    {arrived
                      ? `${spec.destBody.name}에 도착했어요. 지금 나가면 착륙 위치가 저장되지 않아요.`
                      : `뒤로가면 우주선 화면이 닫히고 엔진음이 서서히 꺼져요. (${spec.originBody.name}→${spec.destBody.name} ${percentText}%)`}
                  </ThemedText>
                </View>

                <View style={styles.exitGuardActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setExitGuardOpen(false)}
                    style={({ pressed }) => [
                      styles.exitGuardBtn,
                      { backgroundColor: theme.tint, opacity: pressed ? 0.82 : 1 },
                    ]}>
                    <ThemedText
                      type="smallBold"
                      style={{ color: theme.onTint, fontSize: 14 }}>
                      {arrived ? '화면에 남기' : '계속 비행하기'}
                    </ThemedText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    disabled={busy || closingWithFade}
                    onPress={() => {
                      setExitGuardOpen(false);
                      setClosingWithFade(true);
                      handleSaveAndStop(() => {
                        setClosingWithFade(false);
                        onClose();
                      });
                    }}
                    style={({ pressed }) => [
                      styles.exitGuardBtn,
                      styles.exitGuardSecondaryBtn,
                      {
                        backgroundColor: theme.backgroundSelected,
                        borderColor: theme.border,
                        opacity: busy || closingWithFade ? 0.55 : pressed ? 0.78 : 1,
                      },
                    ]}>
                    <ThemedText type="smallBold" style={{ color: theme.text, fontSize: 14 }}>
                      {arrived ? '착륙 기록 저장하고 나가기' : '현재 위치 저장하고 종료'}
                    </ThemedText>
                  </Pressable>

                  {!arrived ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={closingWithFade}
                      onPress={() => {
                        setExitGuardOpen(false);
                        setClosingWithFade(true);
                        onMissionStop(() => {
                          setClosingWithFade(false);
                          onClose();
                        });
                      }}
                      style={({ pressed }) => [
                        styles.exitGuardTextBtn,
                        { opacity: closingWithFade ? 0.5 : pressed ? 0.65 : 1 },
                      ]}>
                      <ThemedText type="small" themeColor="textSecondary">
                        타이머 유지하고 화면만 닫기
                      </ThemedText>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          ) : null}
        </>
      }
      onRequestClose={handleBackRequest}
      onClose={onClose}
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
    gap: 8,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  wideTopTools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
    marginRight: Spacing.two,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topPillBtn: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  wideLayout: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  wideSolarCard: {
    flex: 1,
    borderRadius: Radius.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  wideSidebar: {
    width: 410,
    maxWidth: '42%',
  },
  wideSidebarContent: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  cockpitCard: {
    borderRadius: Radius.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  solarArea: {
    width: '100%',
    position: 'relative',
  },
  solarAreaWide: {
    flex: 1,
  },
  topOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  overlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(6, 10, 22, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    maxWidth: '58%',
  },
  subjectDot: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  zoomControls: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    gap: 6,
  },
  zoomBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(9, 13, 24, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  telemetryFooter: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  routeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  progressCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  progressTrack: {
    width: '100%',
    height: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(148, 163, 184, 0.22)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  achievementBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.medium,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  metricCell: {
    width: '47%',
    gap: 2,
  },
  noticeBox: {
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  actionRow: {
    gap: Spacing.two,
  },
  mainActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.full,
  },
  mainActionText: {
    fontWeight: '700',
    fontSize: 15,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  sectionCard: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  planetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  planetChip: {
    width: '31%',
    minWidth: 96,
    flexGrow: 1,
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: 9,
    gap: 3,
  },
  planetChipTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  planetDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  commsList: {
    gap: Spacing.two,
  },
  commsRow: {
    borderLeftWidth: 2,
    paddingLeft: 10,
    gap: 2,
  },
  commsMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  footerHint: {
    textAlign: 'center',
    fontSize: 12,
  },
  countdownOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(2, 4, 10, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  countdownCard: {
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.five,
    borderRadius: Radius.large,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    width: '100%',
    maxWidth: 340,
  },
  countdownMissionLabel: {
    width: '100%',
    color: '#93C5FD',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  countdownNumber: {
    width: '100%',
    fontSize: 48,
    lineHeight: 56,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 2,
    textAlign: 'center',
  },
  countdownCalloutWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 4,
  },
  countdownCallsign: {
    color: '#38BDF8',
    fontSize: 11,
    letterSpacing: 1,
    textAlign: 'center',
  },
  countdownCalloutText: {
    color: 'rgba(255,255,255,0.86)',
    textAlign: 'center',
  },
  exitGuardBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 70,
    backgroundColor: 'rgba(2, 6, 16, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  exitGuardCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: 'center',
    gap: Spacing.three,
  },
  exitGuardIconWrap: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitGuardTextWrap: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
  },
  exitGuardTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  exitGuardDesc: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  exitGuardActions: {
    width: '100%',
    gap: 8,
  },
  exitGuardBtn: {
    minHeight: 44,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exitGuardSecondaryBtn: {
    borderWidth: 1,
  },
  exitGuardTextBtn: {
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
