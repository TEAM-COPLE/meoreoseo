import {
  CheckCircle2,
  ChevronRight,
  Compass,
  Globe2,
  LocateFixed,
  Minus,
  Plus,
  Radio,
  Rocket,
  RotateCcw,
  Save,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { dismissActiveConfirm } from '@/components/ui/confirm-modal';
import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from '@/components/ui/glass-surface';
import {
  AnimatedModalCard,
  MODAL_BACKDROP_ALPHA,
  MODAL_PADDING,
  MODAL_RADIUS,
} from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { confirm } from '@/lib/format';
import {
  ALL_PLANET_IDS,
  buildInterplanetaryRoute,
  computeSpacecraftVelocityKmS,
  routeKeyOf,
  SOLAR_BODIES,
  useSpaceMissionStore,
  type PlanetId,
} from '@/lib/space-mission';
import { formatClock } from '@/lib/study';
import { vibrateTimer } from '@/lib/timer-haptics';

import { ArrivalOverlay } from './arrival-overlay';
import { FadeSlideIn } from './common';
import { formatAtcTimestamp } from './flight-atc';
import { buildSpaceCommsTimeline } from './space-comms';
import { SpaceHarnessOverlay } from './space-harness-overlay';
import { SpacePlanetModal } from './space-planet-modal';
import { SpaceSolar, type SpaceSolarHandle } from './space-solar';
import type { SpaceCameraMode, SpaceSolarState } from './space-solar-html';
import { ThemeModalShell } from './theme-modal-shell';
import { useSpaceAudio, useSpaceAudioSettings } from './use-space-audio';

const PLANET_ORBIT_CODE: Record<PlanetId, string> = {
  mercury: 'MER',
  venus: 'VEN',
  earth: 'LEO',
  moon: 'LUN',
  mars: 'MAR',
  jupiter: 'JUP',
  saturn: 'SAT',
  uranus: 'URA',
  neptune: 'NEP',
};

function formatDaysLabel(sec: number): string {
  const days = sec / 86400;
  if (days < 0.1) return `${Math.max(1, Math.round(sec / 60))}분`;
  const rounded = Math.round(days * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}일` : `약 ${rounded}일`;
}

function formatSpaceKm(km: number): string {
  if (km >= 100_000_000) {
    return `${(km / 100_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}억 km`;
  }
  if (km >= 1_000_000) {
    return `${(km / 10_000).toLocaleString('ko-KR', { maximumFractionDigits: 0 })}만 km`;
  }
  return `${km.toLocaleString('ko-KR')} km`;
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
 * 3D 태양계 우주선 탐사 공부 타이머 모달 (비행기 모드 콕핏 템플릿 통합).
 * - 모바일: 세로 스크롤 콕핏 / 웹·넓은 화면(≥900px): 좌측 풀스크린 3D 태양계 + 우측 콕핏 사이드바
 * - 5점식 안전벨트 체결 출발 → 궤도 이탈 분사 & NASA 휴스턴 관제 교신 → 중간 저장 → 행성 궤도 진입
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
  const { resolvedScheme, isGlass } = useThemeMode();
  const { width, height } = useWindowDimensions();
  const isLandscape = width >= 900 || width > height;
  const solarRef = useRef<SpaceSolarHandle>(null);

  const {
    store,
    switchDestinationAndReset,
    setActiveSession,
    saveProgress,
    resetCurrentRoute,
    returnToEarthBase,
  } = useSpaceMissionStore();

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
  const [planetPickerOpen, setPlanetPickerOpen] = useState(false);
  const [harnessOpen, setHarnessOpen] = useState(false);
  const { settings: audioSettings, updateSettings: updateAudioSettings } = useSpaceAudioSettings();
  const [mapInteracting, setMapInteracting] = useState(false);
  const [exitGuardOpen, setExitGuardOpen] = useState(false);
  const [closingWithFade, setClosingWithFade] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [dismissedArrivalKey, setDismissedArrivalKey] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());
  const launchingRef = useRef(false);
  const stoppingRef = useRef(false);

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
      });
    }
  }, [
    running,
    startedAt,
    store.activeSession,
    store.currentBody,
    store.selectedDestination,
    setActiveSession,
  ]);

  const effectiveTargetSeconds = spec.targetSeconds;
  const effectiveSavedSeconds = saved.accumulatedSeconds;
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

  const { onMissionStart, onMissionStop, playSeatbeltClick } = useSpaceAudio({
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
    if (planetPickerOpen) {
      setPlanetPickerOpen(false);
      return;
    }
    if (harnessOpen) {
      setHarnessOpen(false);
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
    planetPickerOpen,
    harnessOpen,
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

  const flownKm = Math.round(spec.distanceKm * progress);
  const remainingKm = Math.max(0, spec.distanceKm - flownKm);
  const targetDaysLabel = formatDaysLabel(spec.targetSeconds);
  const percentText =
    progress >= 1
      ? '100'
      : progress > 0 && progress < 0.01
        ? (progress * 100).toFixed(2)
        : progress > 0 && progress < 0.1
          ? (progress * 100).toFixed(1)
          : Math.round(progress * 100).toString();
  const velocityKmS = computeSpacecraftVelocityKmS(spec, progress, running);

  // 궤도 출발 기준 현실적인 NASA 휴스턴·심우주 네트워크(DSN) 영문+한글 관제 교신
  const commsTimeline = useMemo(() => buildSpaceCommsTimeline(spec), [spec]);
  const receivedComms = useMemo(() => {
    if (!running && totalMissionSeconds === 0) return commsTimeline.slice(0, 1);
    const list = commsTimeline.filter((m) => m.atProgress <= progress + 0.0001);
    return (list.length > 0 ? list : commsTimeline.slice(0, 1)).slice().reverse();
  }, [commsTimeline, running, totalMissionSeconds, progress]);

  const commsBaseMs =
    running && startedAt ? startedAt - effectiveSavedSeconds * 1000 : openedAt;

  const livePhaseLabel = arrived
    ? `${spec.destBody.name} 궤도 진입`
    : running
      ? (receivedComms[0]?.stage.replace(/^\d단계 · /, '') ?? '심우주 순항')
      : saved.accumulatedSeconds > 0
        ? '심우주 정박 대기'
        : '궤도 출발 대기';

  const solarState = useMemo<SpaceSolarState>(
    () => ({
      origin: spec.origin,
      destination: spec.destination,
      progress,
      targetSeconds: effectiveTargetSeconds,
      remainingSeconds,
      running,
      arrived,
      cameraMode,
    }),
    [
      spec.origin,
      spec.destination,
      progress,
      effectiveTargetSeconds,
      remainingSeconds,
      running,
      arrived,
      cameraMode,
    ],
  );

  const handleLaunchPress = useCallback(() => {
    if (busy || running || arrived || harnessOpen) return;
    setPlanetPickerOpen(false);
    setSaveNotice(null);
    setHarnessOpen(true);
  }, [busy, running, arrived, harnessOpen]);

  const handleSaveAndStop = useCallback(
    (afterFadeOut?: () => void) => {
      if (!running || busy || stoppingRef.current) return;
      stoppingRef.current = true;
      const added = sessionElapsed;
      if (added > 0) {
        const { arrivedNow } = saveProgress(spec.origin, spec.destination, added);
        if (arrivedNow) {
          setSaveNotice(
            `${spec.destBody.name} 궤도에 도착했어요! 이제 ${spec.destBody.name} 궤도에서 다른 행성으로 바로 출발할 수 있어요.`,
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
    },
    [
      running,
      busy,
      sessionElapsed,
      saveProgress,
      spec.origin,
      spec.destination,
      spec.originBody.name,
      spec.destBody.name,
      spec.targetSeconds,
      saved.accumulatedSeconds,
      setActiveSession,
      onMissionStop,
      onStop,
    ],
  );

  const handleResetVoyage = useCallback(async () => {
    if (running) return;
    const ok = await confirm({
      title: `${spec.originBody.name} → ${spec.destBody.name} 항해를 초기화할까요?`,
      message: `현재 저장된 비행 위치가 ${spec.originBody.name} 궤도로 돌아갑니다. (방문 기록과 공부 기록은 유지돼요)`,
      confirmLabel: '초기화',
    });
    if (!ok) return;
    resetCurrentRoute(spec.origin, spec.destination);
    setSaveNotice(`${spec.originBody.name} 궤도에서 새 항해를 준비했어요.`);
  }, [running, spec.origin, spec.destination, spec.originBody.name, spec.destBody.name, resetCurrentRoute]);

  const handleReturnEarthBase = useCallback(async () => {
    if (running || origin === 'earth') return;
    const ok = await confirm({
      title: '지구 저궤도(LEO)로 복귀할까요?',
      message: '현재 정박 위치를 지구 저궤도(400km)로 옮깁니다. (행성 방문 기록과 공부 기록은 유지돼요)',
      confirmLabel: '지구 궤도로 복귀',
    });
    if (!ok) return;
    returnToEarthBase();
    setSaveNotice('지구 저궤도(LEO 400km)로 복귀했어요.');
  }, [running, origin, returnToEarthBase]);

  const isDark = resolvedScheme === 'dark';
  const cockpitBg = isDark ? '#090B10' : theme.backgroundElement;
  const cockpitBorder = isDark ? '#1F2430' : theme.border;
  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'card') : null;
  const glassPill = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'pill') : null;
  const glassModal = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;
  const accent = isDark ? '#FFFFFF' : theme.text;
  const accentMuted = isDark ? 'rgba(255, 255, 255, 0.62)' : theme.textSecondary;
  const pathAccent = arrived
    ? isDark
      ? '#4ADE80'
      : theme.success
    : isDark
      ? '#60A5FA'
      : theme.tint;

  const originCode = PLANET_ORBIT_CODE[spec.origin];
  const destCode = PLANET_ORBIT_CODE[spec.destination];
  const originLabel = spec.origin === 'earth' ? '지구 저궤도' : spec.originBody.name;
  const destLabel = spec.destination === 'earth' ? '지구 저궤도' : spec.destBody.name;

  const handleSelectDestination = useCallback(
    async (nextDest: PlanetId) => {
      if (running || nextDest === origin || nextDest === destination) return;
      const nextBody = SOLAR_BODIES.find((b) => b.id === nextDest);
      const nextName = nextBody?.name ?? nextDest;
      if (saved.accumulatedSeconds > 0 && !arrived) {
        const ok = await confirm({
          title: `${nextName}(으)로 목적지를 변경할까요?`,
          message: `현재까지 이동한 경로 데이터(${originLabel} → ${spec.destBody.name} ${percentText}%)가 초기화되고, ${originLabel}에서 ${nextName} 경로로 새로 출발합니다.\n(공부 기록과 행성 방문 기록은 유지돼요)`,
          confirmLabel: '초기화 후 변경',
        });
        if (!ok) return;
        switchDestinationAndReset(nextDest);
        setSaveNotice(
          `기존 이동 데이터를 초기화하고 ${originLabel} → ${nextName} 경로로 변경했어요.`,
        );
        return;
      }
      switchDestinationAndReset(nextDest);
      setSaveNotice(null);
    },
    [
      running,
      origin,
      destination,
      saved.accumulatedSeconds,
      arrived,
      originLabel,
      spec.destBody.name,
      percentText,
      switchDestinationAndReset,
    ],
  );

  const solarViewportNode = (
    <View style={[styles.solarArea, isLandscape && styles.solarAreaLandscape]}>
      <SpaceSolar
        ref={solarRef}
        state={solarState}
        height={isLandscape ? undefined : 296}
        onInteractChange={setMapInteracting}
      />

      {/* 상단 오버레이: 미션 코드 / 과목 + 현재 단계 */}
      <View pointerEvents="none" style={styles.topOverlay}>
        <View style={styles.overlayPill}>
          <Rocket size={12} color={arrived ? '#4ADE80' : '#93C5FD'} strokeWidth={2.2} />
          <ThemedText type="smallBold" style={{ color: '#FFFFFF', fontSize: 12 }}>
            {spec.missionCode}
          </ThemedText>
          {subjectName ? (
            <>
              <ThemedText
                type="small"
                style={{ color: 'rgba(255, 255, 255, 0.65)', fontSize: 12 }}>
                ·
              </ThemedText>
              <View style={[styles.subjectDot, { backgroundColor: subjectColor }]} />
              <ThemedText
                type="small"
                numberOfLines={1}
                style={{ color: '#FFFFFF', fontSize: 12 }}>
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
                  ? 'rgba(96, 165, 250, 0.5)'
                  : 'rgba(255, 255, 255, 0.16)',
            },
          ]}>
          {arrived ? <CheckCircle2 size={12} color="#4ADE80" strokeWidth={2.2} /> : null}
          <ThemedText
            type="smallBold"
            style={{
              color: arrived ? '#4ADE80' : running ? '#93C5FD' : 'rgba(255, 255, 255, 0.78)',
              fontSize: 11,
            }}>
            {livePhaseLabel}
          </ThemedText>
        </View>
      </View>

      {/* 좌측 하단 오버레이: 3D 우주선 확대 전환 + 시점 프리셋 (비행기 모드와 동일 스타일) */}
      <View style={styles.viewControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            cameraMode === 'shuttle3d' ? '태양계 전체 뷰로 돌아가기' : '3D 우주선 시점으로 확대'
          }
          hitSlop={6}
          onPress={() => {
            const nextMode: SpaceCameraMode = cameraMode === 'shuttle3d' ? 'ship' : 'shuttle3d';
            setCameraMode(nextMode);
            solarRef.current?.focusMode(nextMode);
          }}
          style={({ pressed }) => [
            styles.viewToggleBtn,
            cameraMode === 'shuttle3d' && {
              borderColor: 'rgba(96, 165, 250, 0.78)',
              backgroundColor: 'rgba(20, 42, 78, 0.90)',
            },
            { opacity: pressed ? 0.72 : 1 },
          ]}>
          {cameraMode === 'shuttle3d' ? (
            <Globe2 size={13} color="#93C5FD" strokeWidth={2.1} />
          ) : (
            <Rocket size={13} color="#FFFFFF" strokeWidth={2.1} />
          )}
          <ThemedText
            type="smallBold"
            style={{
              color: cameraMode === 'shuttle3d' ? '#BFDBFE' : '#FFFFFF',
              fontSize: 11,
            }}>
            {cameraMode === 'shuttle3d' ? '태양계' : '3D 우주선'}
          </ThemedText>
        </Pressable>

        {cameraMode === 'shuttle3d' ? (
          <View style={styles.presetRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="우주선 후방 추적 시점"
              hitSlop={4}
              onPress={() => solarRef.current?.setShuttlePreset('chase')}
              style={({ pressed }) => [styles.presetPill, { opacity: pressed ? 0.7 : 1 }]}>
              <ThemedText type="smallBold" style={styles.presetText}>
                후방
              </ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="우주선 측면 시점"
              hitSlop={4}
              onPress={() => solarRef.current?.setShuttlePreset('side')}
              style={({ pressed }) => [styles.presetPill, { opacity: pressed ? 0.7 : 1 }]}>
              <ThemedText type="smallBold" style={styles.presetText}>
                측면
              </ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="우주선 상단 시점"
              hitSlop={4}
              onPress={() => solarRef.current?.setShuttlePreset('top')}
              style={({ pressed }) => [styles.presetPill, { opacity: pressed ? 0.7 : 1 }]}>
              <ThemedText type="smallBold" style={styles.presetText}>
                상단
              </ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* 우측 하단 줌/초점 컨트롤 */}
      <View style={styles.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="태양계 확대"
          hitSlop={6}
          onPress={() => solarRef.current?.zoomIn()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <Plus size={15} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="태양계 축소"
          hitSlop={6}
          onPress={() => solarRef.current?.zoomOut()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <Minus size={15} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="우주선 중심으로 이동"
          hitSlop={6}
          onPress={() => {
            const targetMode: SpaceCameraMode = cameraMode === 'shuttle3d' ? 'shuttle3d' : 'ship';
            setCameraMode(targetMode);
            solarRef.current?.focusMode(targetMode);
          }}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <LocateFixed size={14} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );

  // 비행기 모드와 동일한 콕핏 텔레메트리 카드 (출발 ── 진행률 ── 도착 + 2줄 계기판)
  const telemetryBlock = (
    <View style={[styles.cardFooter, { borderTopColor: cockpitBorder }]}>
      <View style={styles.orbitsRow}>
        <View style={styles.orbitCol}>
          <ThemedText style={[styles.orbitCode, { color: accent }]}>{originCode}</ThemedText>
          <ThemedText type="small" style={{ color: accentMuted }}>
            {originLabel}
          </ThemedText>
        </View>

        <View style={styles.orbitMidLineWrap}>
          <View style={styles.orbitLineRow}>
            <View style={[styles.solidLine, { backgroundColor: pathAccent }]} />
            <Rocket size={15} color={pathAccent} strokeWidth={2} />
            <View
              style={[
                styles.solidLine,
                {
                  backgroundColor: arrived
                    ? theme.success
                    : isDark
                      ? 'rgba(255,255,255,0.28)'
                      : 'rgba(17,19,24,0.16)',
                },
              ]}
            />
          </View>
          <ThemedText type="smallBold" style={{ color: pathAccent, fontSize: 12 }}>
            {percentText}% · {targetDaysLabel}
          </ThemedText>
        </View>

        <View style={[styles.orbitCol, styles.orbitRight]}>
          <ThemedText style={[styles.orbitCode, { color: accent }]}>{destCode}</ThemedText>
          <ThemedText type="small" style={{ color: accentMuted }}>
            {destLabel}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.telemetryRow, { borderTopColor: cockpitBorder }]}>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            누적 시간
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: accent }]}>
            {formatClock(totalMissionSeconds)}
          </ThemedText>
        </View>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            남은 시간
          </ThemedText>
          <ThemedText
            style={[
              styles.telemetryValue,
              { color: arrived ? theme.success : accent },
            ]}>
            {arrived ? '00:00:00' : `-${formatClock(remainingSeconds)}`}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.telemetryRow, { borderTopColor: cockpitBorder }]}>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            현재 속도
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: accent }]}>
            {velocityKmS.toFixed(1)} km/s
          </ThemedText>
        </View>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            남은 거리
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: pathAccent }]}>
            {formatSpaceKm(remainingKm)}
          </ThemedText>
        </View>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            이동 거리
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: accentMuted }]}>
            {formatSpaceKm(flownKm)}
          </ThemedText>
        </View>
      </View>
    </View>
  );

  // 비행기 모드와 동일한 관제 교신 시뮬레이션 카드 (영문 원문 + 한글 번역 + 수신 시각)
  const commsPanel = showComms ? (
    <View
      style={[
        styles.atcCard,
        glassCard,
        { backgroundColor: cockpitBg, borderColor: cockpitBorder },
      ]}>
      <View style={styles.atcHeader}>
        <View style={styles.atcHeaderLeft}>
          <Radio size={14} color={pathAccent} strokeWidth={2.2} />
          <ThemedText type="smallBold" style={{ color: accent }}>
            관제 교신 시뮬레이션
          </ThemedText>
        </View>
        <ThemedText type="small" style={{ color: accentMuted }}>
          {running
            ? `${receivedComms.length} / ${commsTimeline.length}`
            : '궤도 출발 대기'}
        </ThemedText>
      </View>

      <View style={styles.atcList}>
        {receivedComms.slice(0, 5).map((msg, idx) => {
          const isLatest = idx === 0;
          const msgTimestamp = formatAtcTimestamp(
            running
              ? commsBaseMs + Math.round(msg.atProgress * effectiveTargetSeconds * 1000)
              : commsBaseMs,
          );
          return (
            <FadeSlideIn key={`${currentKey}:${msg.id}`}>
              <View
                style={[
                  styles.atcItem,
                  {
                    backgroundColor: isLatest
                      ? isDark
                        ? 'rgba(96, 165, 250, 0.11)'
                        : 'rgba(37, 99, 235, 0.08)'
                      : isDark
                        ? 'rgba(255, 255, 255, 0.03)'
                        : isGlass
                          ? 'rgba(17, 19, 24, 0.035)'
                          : '#F6F7FA',
                    borderColor: isLatest
                      ? isDark
                        ? 'rgba(96, 165, 250, 0.35)'
                        : 'rgba(37, 99, 235, 0.24)'
                      : isDark
                        ? 'rgba(255, 255, 255, 0.08)'
                        : theme.border,
                  },
                ]}>
                <View style={styles.atcMetaRow}>
                  <ThemedText
                    type="smallBold"
                    style={{
                      color: isLatest ? (isDark ? '#93C5FD' : '#2563EB') : accentMuted,
                      fontSize: 11,
                    }}>
                    {msg.stage}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: accentMuted, fontSize: 11 }}>
                    {msg.speaker}
                  </ThemedText>
                </View>
                <ThemedText
                  type="small"
                  style={[styles.atcTimestamp, { color: accentMuted }]}>
                  {msgTimestamp}
                </ThemedText>
                <ThemedText
                  type="smallBold"
                  style={{
                    color: isDark
                      ? msg.highlight && isLatest
                        ? '#FFFFFF'
                        : '#E2E8F0'
                      : theme.text,
                    lineHeight: 19,
                  }}>
                  &ldquo;{msg.en}&rdquo;
                </ThemedText>
                <ThemedText type="small" style={{ color: accentMuted, lineHeight: 18 }}>
                  {msg.ko}
                </ThemedText>
              </View>
            </FadeSlideIn>
          );
        })}
      </View>
    </View>
  ) : null;

  // 비행기 모드와 동일한 목적지 팝업 버튼 + 출발/중단 컨트롤 영역
  const controlsSection = useMemo(
    () => (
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

        {/* 목적지 행성 선택 팝업 열기 (비행 중에는 변경 불가 및 숨김) */}
        {!running ? (
          <View style={styles.selectorSection}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="목적지 행성 선택 열기"
              onPress={() => setPlanetPickerOpen(true)}
              style={({ pressed }) => [
                styles.selectorRow,
                glassCard,
                {
                  backgroundColor: glassCard?.backgroundColor ?? theme.backgroundElement,
                  borderColor: planetPickerOpen
                    ? theme.tint
                    : (glassCard?.borderColor ?? theme.border),
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              <View style={styles.selectorLeft}>
                <Compass size={16} color={theme.textSecondary} strokeWidth={1.9} />
                <ThemedText type="smallBold">목적지</ThemedText>
                <View
                  style={[
                    styles.selectorPlanetDot,
                    { backgroundColor: spec.destBody.accentColor },
                  ]}
                />
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  style={{ flexShrink: 1 }}>
                  {destCode} · {spec.destBody.name} ({targetDaysLabel}
                  {saved.accumulatedSeconds > 0 ? ` · ${percentText}% 진행` : ''})
                </ThemedText>
              </View>
              <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </View>
        ) : null}

        {running ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => handleSaveAndStop()}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: arrived ? theme.success : theme.backgroundElement,
                borderColor: arrived ? theme.success : theme.border,
                opacity: busy ? 0.55 : pressed ? 0.8 : 1,
              },
            ]}>
            <Save
              size={18}
              color={arrived ? theme.onTint : theme.text}
              strokeWidth={2}
            />
            <ThemedText
              type="default"
              style={[
                styles.actionText,
                { color: arrived ? theme.onTint : theme.text },
              ]}>
              {arrived
                ? `${spec.destBody.name} 궤도 도착 · 기록 저장하기`
                : `비행 중단하고 위치(${percentText}%) 저장하기`}
            </ThemedText>
          </Pressable>
        ) : arrived ? (
          <Pressable
            accessibilityRole="button"
            onPress={handleResetVoyage}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: theme.tint,
                borderColor: theme.tint,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <RotateCcw size={18} color={theme.onTint} strokeWidth={2} />
            <ThemedText type="default" style={[styles.actionText, { color: theme.onTint }]}>
              {spec.destBody.name} 완주 완료! 새 탐사 시작하기
            </ThemedText>
          </Pressable>
        ) : (
          <View style={styles.launchActions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy || harnessOpen}
              onPress={handleLaunchPress}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: theme.tint,
                  borderColor: theme.tint,
                  opacity: busy || harnessOpen ? 0.55 : pressed ? 0.8 : 1,
                },
              ]}>
              <Rocket size={18} color={theme.onTint} strokeWidth={2} />
              <ThemedText type="default" style={[styles.actionText, { color: theme.onTint }]}>
                {saved.accumulatedSeconds > 0
                  ? `안전벨트 체결 · ${spec.destBody.name} ${percentText}% 이어서 비행`
                  : `안전벨트 체결 · ${spec.destBody.name} 출발`}
              </ThemedText>
            </Pressable>

            {saved.accumulatedSeconds > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleResetVoyage}
                style={({ pressed }) => [
                  styles.actionBtn,
                  {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}>
                <RotateCcw size={16} color={theme.text} strokeWidth={2} />
                <ThemedText type="default" style={[styles.actionText, { color: theme.text }]}>
                  처음부터 다시 탐사하기
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
        )}
      </>
    ),
    [
      saveNotice,
      running,
      planetPickerOpen,
      spec.destBody.accentColor,
      spec.destBody.name,
      destCode,
      targetDaysLabel,
      saved.accumulatedSeconds,
      percentText,
      busy,
      arrived,
      harnessOpen,
      theme,
      glassCard,
      handleSaveAndStop,
      handleResetVoyage,
      handleLaunchPress,
    ],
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
              !active && glassPill,
              {
                backgroundColor: active
                  ? theme.tint
                  : (glassPill?.backgroundColor ?? theme.backgroundElement),
                borderColor: active
                  ? theme.tint
                  : (glassPill?.borderColor ?? theme.border),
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
              numberOfLines={1}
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
          !audioSettings.enabled && glassPill,
          {
            backgroundColor: audioSettings.enabled
              ? theme.tint
              : (glassPill?.backgroundColor ?? theme.backgroundElement),
            borderColor: audioSettings.enabled
              ? theme.tint
              : (glassPill?.borderColor ?? theme.border),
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
          numberOfLines={1}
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
          !showComms && glassPill,
          {
            backgroundColor: showComms
              ? theme.tint
              : (glassPill?.backgroundColor ?? theme.backgroundElement),
            borderColor: showComms
              ? theme.tint
              : (glassPill?.borderColor ?? theme.border),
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
          numberOfLines={1}
          style={{ color: showComms ? theme.onTint : theme.text, fontSize: 12 }}>
          {showComms ? '교신 ON' : '교신 OFF'}
        </ThemedText>
      </Pressable>
    </>
  );

  const modelCreditNode = (
    <View style={styles.creditRow}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.creditText}>
        &quot;Orbiter Space Shuttle OV-103 Discovery&quot; (
        <ThemedText
          type="small"
          themeColor="tint"
          style={styles.creditLink}
          onPress={() =>
            Linking.openURL(
              'https://sketchfab.com/3d-models/orbiter-space-shuttle-ov-103-discovery-5f7176a2ae284d6b99fc970c9d265c04',
            )
          }>
          Smithsonian 3D
        </ThemedText>
        ) is licensed under CC0 Public Domain.
      </ThemedText>
    </View>
  );

  return (
    <ThemeModalShell
      visible={visible}
      title="우주선 탐사"
      Icon={Rocket}
      toolbar={toolbarNode}
      wide={isLandscape}
      scrollEnabled={!mapInteracting}
      leftPane={solarViewportNode}
      leftPaneCardStyle={{ backgroundColor: '#070A12', borderColor: cockpitBorder }}
      rightPane={
        <>
          <View
            style={[
              styles.flightCard,
              glassCard,
              { backgroundColor: cockpitBg, borderColor: cockpitBorder },
            ]}>
            {telemetryBlock}
          </View>
          {commsPanel}
          {controlsSection}
          {modelCreditNode}
        </>
      }
      portraitBody={
        <>
          <View
            style={[
              styles.flightCard,
              glassCard,
              { backgroundColor: cockpitBg, borderColor: cockpitBorder },
            ]}>
            {solarViewportNode}
            {telemetryBlock}
          </View>

          {commsPanel}
          {controlsSection}

          <ThemedText type="small" themeColor="textSecondary" style={styles.footerHint}>
            {cameraMode === 'shuttle3d'
              ? '화면을 상하좌우로 스와이프해 3D 디스커버리 우주선 주변을 자유롭게 둘러보세요.'
              : '3D 태양계를 드래그해 회전하거나 두 손가락(휠)으로 확대·축소할 수 있어요.'}
          </ThemedText>

          {modelCreditNode}
        </>
      }
      overlays={
        <>
          <SpacePlanetModal
            visible={planetPickerOpen && !running}
            origin={origin}
            selectedDestination={destination}
            store={store}
            totalVisitedCount={totalVisitedCount}
            onSelectDestination={(nextDest) => {
              void handleSelectDestination(nextDest);
            }}
            onReturnEarthBase={origin !== 'earth' ? handleReturnEarthBase : undefined}
            onClose={() => setPlanetPickerOpen(false)}
          />

          <SpaceHarnessOverlay
            visible={harnessOpen}
            spec={spec}
            isResume={saved.accumulatedSeconds > 0}
            subjectName={subjectName}
            onBuckleLock={playSeatbeltClick}
            onComplete={() => {
              setHarnessOpen(false);
              vibrateTimer('start');
              launchingRef.current = true;
              setActiveSession({
                startedAt: null,
                origin: spec.origin,
                destination: spec.destination,
              });
              onMissionStart();
              void onStart();
            }}
          />

          <ArrivalOverlay
            visible={showArrivalOverlay}
            backgroundColor={spec.arrivalBg}
            icon={Rocket}
            badge={spec.missionCode}
            destination={`${originLabel} → ${spec.destBody.name} (${spec.landingSite})`}
            saving={busy}
            onSave={() => {
              setDismissedArrivalKey(arrivalKey);
              handleSaveAndStop();
            }}
            onDismiss={() => setDismissedArrivalKey(arrivalKey)}
          />

          {exitGuardOpen ? (
            <View
              style={[
                styles.exitGuardBackdrop,
                {
                  backgroundColor: getModalBackdropColor(
                    resolvedScheme,
                    isGlass,
                    MODAL_BACKDROP_ALPHA,
                  ),
                },
              ]}>
              <GlassModalBackdrop />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="계속 비행하기"
                onPress={() => setExitGuardOpen(false)}
                style={StyleSheet.absoluteFill}
              />
              <AnimatedModalCard
                style={[
                  styles.exitGuardCard,
                  glassModal,
                  !isGlass && {
                    backgroundColor: theme.backgroundElement,
                    borderColor: theme.border,
                  },
                  !isGlass &&
                    !isDark && {
                      shadowColor: '#0F172A',
                      shadowOpacity: 0.14,
                      shadowRadius: 24,
                      shadowOffset: { width: 0, height: 10 },
                      elevation: 10,
                    },
                ]}>
                <GlassEffectLayer borderRadius={MODAL_RADIUS} variant="modal" />
                <View style={[styles.exitGuardIconWrap, { backgroundColor: theme.tintSoft }]}>
                  <Rocket size={22} color={theme.tint} strokeWidth={2} />
                </View>

                <View style={styles.exitGuardTextWrap}>
                  <ThemedText type="default" style={styles.exitGuardTitle}>
                    {arrived ? '궤도 도착 기록을 저장할까요?' : '우주선이 비행 중이에요'}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={styles.exitGuardDesc}>
                    {arrived
                      ? `${spec.destBody.name} 궤도에 도착했어요. 지금 나가면 도착 위치가 저장되지 않아요.`
                      : `뒤로가면 우주선 화면이 닫히고 엔진음이 서서히 꺼져요. (${originLabel}→${spec.destBody.name} ${percentText}%)`}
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
                      {arrived ? '도착 기록 저장하고 나가기' : '현재 위치 저장하고 종료'}
                    </ThemedText>
                  </Pressable>

                  {!arrived ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={closingWithFade}
                      onPress={() => {
                        setExitGuardOpen(false);
                        setClosingWithFade(true);
                        onMissionStop(
                          () => {
                            setClosingWithFade(false);
                            onClose();
                          },
                          { playEndSound: false },
                        );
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
              </AnimatedModalCard>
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
  topPillBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    gap: 5,
  },
  flightCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  solarArea: {
    position: 'relative',
    width: '100%',
  },
  solarAreaLandscape: {
    flex: 1,
  },
  topOverlay: {
    position: 'absolute',
    top: Spacing.two + 2,
    left: Spacing.two + 2,
    right: Spacing.two + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  overlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(10, 14, 24, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  subjectDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  viewControls: {
    position: 'absolute',
    left: Spacing.two + 2,
    bottom: Spacing.two + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewToggleBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: Radius.small + 2,
    backgroundColor: 'rgba(10, 14, 24, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  presetPill: {
    height: 32,
    paddingHorizontal: 9,
    borderRadius: Radius.small + 2,
    backgroundColor: 'rgba(10, 14, 24, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 11,
  },
  zoomControls: {
    position: 'absolute',
    right: Spacing.two + 2,
    bottom: Spacing.two + 2,
    gap: 6,
  },
  zoomBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.small + 2,
    backgroundColor: 'rgba(10, 14, 24, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardFooter: {
    padding: Spacing.three,
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  orbitsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  orbitCol: {
    gap: 2,
  },
  orbitRight: {
    alignItems: 'flex-end',
  },
  orbitMidLineWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  orbitLineRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  solidLine: {
    flex: 1,
    height: 2,
    borderRadius: Radius.full,
  },
  orbitCode: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
    letterSpacing: 1,
  },
  telemetryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three - 2,
    gap: Spacing.two,
  },
  telemetryItem: {
    flex: 1,
    gap: 2,
  },
  telemetryValue: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  atcCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  atcHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  atcHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  atcList: {
    gap: Spacing.two,
  },
  atcItem: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.two + 2,
    gap: 4,
  },
  atcMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  atcTimestamp: {
    fontSize: 11,
    lineHeight: 15,
    fontVariant: ['tabular-nums'],
  },
  noticeBox: {
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  selectorSection: {
    gap: Spacing.two,
  },
  selectorRow: {
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
  },
  selectorPlanetDot: {
    width: 8,
    height: 8,
    borderRadius: Radius.full,
  },
  launchActions: {
    gap: Spacing.two,
  },
  actionBtn: {
    minHeight: 50,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  actionText: {
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'center',
  },
  footerHint: {
    textAlign: 'center',
  },
  creditRow: {
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
  },
  creditText: {
    fontSize: 10,
    lineHeight: 15,
    textAlign: 'center',
    opacity: 0.72,
  },
  creditLink: {
    fontSize: 10,
    lineHeight: 15,
    textDecorationLine: 'underline',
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
    borderRadius: MODAL_RADIUS,
    borderWidth: 1,
    paddingHorizontal: MODAL_PADDING,
    paddingTop: MODAL_PADDING + 2,
    paddingBottom: MODAL_PADDING - 2,
    alignItems: 'center',
    gap: Spacing.three,
    overflow: 'hidden',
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
