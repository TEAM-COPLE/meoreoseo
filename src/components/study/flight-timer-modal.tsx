import {
  Armchair,
  Award,
  CheckCircle2,
  ChevronRight,
  Globe2,
  Layers,
  LocateFixed,
  MapPin,
  Minus,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Radio,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { formatClock } from '@/lib/study';
import { useFlightMapStyle, useFlightPassport } from '@/lib/flight-passport';
import { vibrateTimer } from '@/lib/timer-haptics';

import { ArrivalOverlay } from './arrival-overlay';
import { FadeSlideIn } from './common';
import { FlightPassportModal } from './flight-passport-modal';
import {
  BoardingPassTearOverlay,
  seatClassLabel,
  seatPositionLabel,
} from './flight-boarding';
import { FlightRouteModal } from './flight-route-modal';
import { FlightSeatModal } from './flight-seat-modal';
import {
  buildAtcTimeline,
  formatAtcTimestamp,
  getTakeoffStabilizeSeconds,
  LANDING_APPROACH_AIR_PROGRESS,
  TAXI_IN_SECONDS,
  TAXI_OUT_SECONDS,
  type AtcMessage,
} from './flight-atc';
import { FlightGlobe, type FlightGlobeHandle } from './flight-globe';
import type { FlightGlobeState, FlightPhase3D, FlightViewMode } from './flight-globe-html';
import {
  FLIGHT_ROUTES,
  formatFlightMinutes,
} from './flight-routes';
import { FlightAudioPopup } from './flight-audio-popup';
import { ThemeModalShell } from './theme-modal-shell';
import { useFlightAudio, useFlightAudioSettings } from './use-flight-audio';

type Props = {
  visible: boolean;
  running: boolean;
  startedAt?: number | null;
  elapsedSeconds: number;
  subjectName: string | null;
  subjectColor: string;
  busy?: boolean;
  onStart: () => void;
  onStop: () => void;
  onClose: () => void;
};

/**
 * Focus Flight 스타일 3D 지구본(WebView + Globe.gl) 비행 경로 타이머 모달.
 * - 세로/가로 모드 지원 (기기 회전 자동 대응 + 상단 전환 버튼)
 * - 실시간 ATC 항공 관제 교신 시뮬레이션 보이기/숨기기 토글
 * - 지도는 카드 블럭에 여백 없이 밀착되며 확대/축소/회전 가능
 */
/** 모달을 닫았다 다시 열어도 진행 중인 비행의 노선·좌석·모드·도착 기록 중복 방지가 유지되도록 모듈 범위에서 보관한다. */
const persistedFlightSession: {
  startedAt: number | null;
  routeId: string;
  flightMode: 'with-taxi' | 'immediate';
  selectedSeat: string;
  recordedArrivalKey: string | null;
  dismissedArrivalKey: string | null;
} = {
  startedAt: null,
  routeId: 'cju',
  flightMode: 'with-taxi',
  selectedSeat: '7A',
  recordedArrivalKey: null,
  dismissedArrivalKey: null,
};

export function FlightTimerModal({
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
  const globeRef = useRef<FlightGlobeHandle>(null);

  const [routeId, setRouteIdState] = useState<string>(() => persistedFlightSession.routeId);
  const [routePickerOpen, setRoutePickerOpen] = useState(false);
  const [mapInteracting, setMapInteracting] = useState(false);
  const [mapStyle, setMapStyle] = useFlightMapStyle();
  const [plane3dKey, setPlane3dKey] = useState<string | null>(null);
  const [plane3dStyle, setPlane3dStyle] = useState<'satellite' | 'dark'>('satellite');
  const [plane3dLockNotice, setPlane3dLockNotice] = useState<string | null>(null);
  const lockNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { passport, recordFlight } = useFlightPassport();
  const [passportOpen, setPassportOpen] = useState(false);
  const recordedArrivalKeyRef = useRef<string | null>(persistedFlightSession.recordedArrivalKey);
  const [showAtc, setShowAtc] = useState(true);
  const [audioPanelOpen, setAudioPanelOpen] = useState(false);
  const { settings: audioSettings, updateSettings: updateAudioSettings } = useFlightAudioSettings();
  const [flightMode, setFlightModeState] = useState<'with-taxi' | 'immediate'>(
    () => persistedFlightSession.flightMode,
  );
  const [selectedSeat, setSelectedSeatState] = useState<string>(
    () => persistedFlightSession.selectedSeat,
  );
  const [seatPickerOpen, setSeatPickerOpen] = useState(false);
  const [tearingMode, setTearingMode] = useState<'with-taxi' | 'immediate' | null>(null);
  const [dismissedArrivalKey, setDismissedArrivalKeyState] = useState<string | null>(
    () => persistedFlightSession.dismissedArrivalKey,
  );

  const setRouteId = (next: string) => {
    persistedFlightSession.routeId = next;
    setRouteIdState(next);
  };
  const setFlightMode = (next: 'with-taxi' | 'immediate') => {
    persistedFlightSession.flightMode = next;
    setFlightModeState(next);
  };
  const setSelectedSeat = (next: string) => {
    persistedFlightSession.selectedSeat = next;
    setSelectedSeatState(next);
  };
  const setDismissedArrivalKey = (next: string | null) => {
    persistedFlightSession.dismissedArrivalKey = next;
    setDismissedArrivalKeyState(next);
  };

  useEffect(() => {
    if (running && startedAt !== null) {
      persistedFlightSession.startedAt = startedAt;
    } else if (!running && persistedFlightSession.startedAt !== null) {
      persistedFlightSession.startedAt = null;
      persistedFlightSession.recordedArrivalKey = null;
      persistedFlightSession.dismissedArrivalKey = null;
      recordedArrivalKeyRef.current = null;
    }
  }, [running, startedAt]);

  const isLandscape = width >= 900 || width > height;

  const route = useMemo(
    () => FLIGHT_ROUTES.find((r) => r.id === routeId) ?? FLIGHT_ROUTES[0],
    [routeId],
  );

  const includeTaxiing = flightMode === 'with-taxi';
  const flightSeconds = route.minutes * 60;
  const totalWithTaxiSeconds = flightSeconds + TAXI_OUT_SECONDS + TAXI_IN_SECONDS;
  const targetSeconds = includeTaxiing ? totalWithTaxiSeconds : flightSeconds;
  const taxiOutEnd = includeTaxiing ? TAXI_OUT_SECONDS / targetSeconds : 0;
  const taxiInStart = includeTaxiing
    ? (TAXI_OUT_SECONDS + flightSeconds) / targetSeconds
    : 1;

  const activeElapsed = running ? elapsedSeconds : 0;
  const progress = targetSeconds > 0 ? Math.min(1, activeElapsed / targetSeconds) : 0;
  const remaining = Math.max(0, targetSeconds - activeElapsed);
  const arrived = running && activeElapsed >= targetSeconds;
  const displayedElapsed = arrived ? targetSeconds : activeElapsed;
  const arrivalKey = `${startedAt ?? 0}:${routeId}`;
  const showArrivalOverlay = arrived && dismissedArrivalKey !== arrivalKey;

  useEffect(() => {
    if (!arrived) return;
    if (recordedArrivalKeyRef.current === arrivalKey) return;
    recordedArrivalKeyRef.current = arrivalKey;
    persistedFlightSession.recordedArrivalKey = arrivalKey;
    vibrateTimer('complete');
    recordFlight(route, targetSeconds);
  }, [arrived, arrivalKey, recordFlight, route, targetSeconds]);

  const {
    onFlightStart,
    onFlightStop,
    playPaperTear,
    previewSignVolume,
    previewSignPlay,
    previewFlyVolume,
    previewFlyRelease,
    stopAudioPreview,
  } = useFlightAudio({
    visible,
    running,
    arrived,
    remainingSeconds: remaining,
    arrivalKey,
    settings: audioSettings,
  });

  const anyAudioActive =
    audioSettings.enabled && (audioSettings.signEnabled || audioSettings.flyEnabled);

  const handleStop = useCallback(() => {
    onFlightStop();
    onStop();
  }, [onFlightStop, onStop]);

  // 택싱 포함 시: 이륙 전 지상 활주(TAXI_OUT_SECONDS) 동안 비행거리는 0km로 고정되고,
  // 착륙 후 게이트 이동(TAXI_IN_SECONDS) 동안에도 총 비행거리에서 더 늘어나지 않는다.
  const airProgress = useMemo(() => {
    if (!includeTaxiing) return progress;
    if (activeElapsed <= TAXI_OUT_SECONDS) return 0;
    if (activeElapsed >= TAXI_OUT_SECONDS + flightSeconds) return 1;
    return (activeElapsed - TAXI_OUT_SECONDS) / flightSeconds;
  }, [includeTaxiing, progress, activeElapsed, flightSeconds]);

  const flownKm = Math.round(route.distanceKm * airProgress);
  const remainingKm = Math.max(0, route.distanceKm - flownKm);
  const percent = Math.min(100, Math.round(progress * 100));

  // 전 비행 과정 단계 계산 (택싱·이륙 안정화·착륙 단계에서는 3D 비행기 뷰 잠금 -> 순항 안정화 이후에만 표시)
  const flightPhaseInfo = useMemo<{ phase: FlightPhase3D; phaseProgress: number }>(() => {
    if (!running) {
      return { phase: 'boarding', phaseProgress: 0 };
    }
    if (arrived) {
      return { phase: 'arrived', phaseProgress: 1 };
    }
    if (includeTaxiing && activeElapsed < TAXI_OUT_SECONDS) {
      const taxiOutP = Math.max(0, Math.min(1, activeElapsed / TAXI_OUT_SECONDS));
      return { phase: 'taxi-out', phaseProgress: taxiOutP };
    }
    if (includeTaxiing && activeElapsed >= TAXI_OUT_SECONDS + flightSeconds) {
      const taxiInP = Math.max(
        0,
        Math.min(1, (activeElapsed - (TAXI_OUT_SECONDS + flightSeconds)) / TAXI_IN_SECONDS),
      );
      return { phase: 'taxi-in', phaseProgress: taxiInP };
    }
    const airElapsed = includeTaxiing
      ? Math.max(0, activeElapsed - TAXI_OUT_SECONDS)
      : activeElapsed;
    const stabilizeSeconds = getTakeoffStabilizeSeconds(flightSeconds, includeTaxiing);
    if (airElapsed < stabilizeSeconds) {
      return {
        phase: 'takeoff',
        phaseProgress: Math.max(0, Math.min(1, airElapsed / stabilizeSeconds)),
      };
    }
    if (airProgress >= LANDING_APPROACH_AIR_PROGRESS) {
      return {
        phase: 'landing',
        phaseProgress: Math.max(
          0,
          Math.min(
            1,
            (airProgress - LANDING_APPROACH_AIR_PROGRESS) /
              (1 - LANDING_APPROACH_AIR_PROGRESS),
          ),
        ),
      };
    }
    return {
      phase: 'cruise',
      phaseProgress: Math.max(0, Math.min(1, airProgress)),
    };
  }, [running, arrived, includeTaxiing, activeElapsed, flightSeconds, airProgress]);

  const canViewPlane3d = running && !arrived && flightPhaseInfo.phase === 'cruise';
  const effectiveViewMode: FlightViewMode =
    canViewPlane3d && plane3dKey === arrivalKey ? 'plane3d' : 'globe';

  useEffect(() => {
    return () => {
      if (lockNoticeTimerRef.current) clearTimeout(lockNoticeTimerRef.current);
    };
  }, []);

  const showLockNotice = useCallback((msg: string) => {
    setPlane3dLockNotice(msg);
    if (lockNoticeTimerRef.current) clearTimeout(lockNoticeTimerRef.current);
    lockNoticeTimerRef.current = setTimeout(() => setPlane3dLockNotice(null), 2600);
  }, []);

  const activeMapStyle = effectiveViewMode === 'plane3d' ? plane3dStyle : mapStyle;

  const globeState = useMemo<FlightGlobeState>(
    () => ({
      fromLat: route.fromLat,
      fromLng: route.fromLng,
      toLat: route.toLat,
      toLng: route.toLng,
      codeFrom: route.codeFrom,
      codeTo: route.codeTo,
      progress: airProgress,
      flightSeconds,
      arrived,
      running,
      routeId: route.id,
      mapStyle: activeMapStyle,
      viewMode: effectiveViewMode,
      phase: flightPhaseInfo.phase,
      phaseProgress: flightPhaseInfo.phaseProgress,
    }),
    [route, airProgress, flightSeconds, arrived, running, activeMapStyle, effectiveViewMode, flightPhaseInfo],
  );

  const [openedAt] = useState(() => Date.now());
  const atcBaseMs = running && startedAt ? startedAt : openedAt;

  const atcTimeline = useMemo(
    () => buildAtcTimeline(route, includeTaxiing, taxiOutEnd, taxiInStart),
    [route, includeTaxiing, taxiOutEnd, taxiInStart],
  );
  const receivedAtc = useMemo<AtcMessage[]>(() => {
    if (!running) return atcTimeline.slice(0, 1);
    const list = atcTimeline.filter((msg) => msg.atProgress <= progress + 0.0001);
    return (list.length > 0 ? list : atcTimeline.slice(0, 1)).slice().reverse();
  }, [atcTimeline, running, progress]);

  const isDark = resolvedScheme === 'dark';
  const cockpitBg = isDark
    ? isGlass
      ? 'rgba(14, 14, 18, 0.60)'
      : '#090B10'
    : theme.backgroundElement;
  const cockpitBorder = isDark
    ? isGlass
      ? 'rgba(255, 255, 255, 0.16)'
      : '#1F2430'
    : theme.border;
  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'card') : null;
  const glassPill = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'pill') : null;
  const accent = isDark ? '#FFFFFF' : theme.text;
  const accentMuted = isDark ? 'rgba(255, 255, 255, 0.58)' : theme.textSecondary;
  const pathAccent = arrived ? theme.success : isDark ? '#60A5FA' : '#2563EB';

  const statusText =
    flightPhaseInfo.phase === 'arrived'
      ? '목적지 도착'
      : flightPhaseInfo.phase === 'boarding'
        ? '탑승 준비'
        : flightPhaseInfo.phase === 'taxi-out'
          ? '지상 활주 중'
          : flightPhaseInfo.phase === 'takeoff'
            ? '이륙 상승 중'
            : flightPhaseInfo.phase === 'landing'
              ? '착륙 접근 중'
              : flightPhaseInfo.phase === 'taxi-in'
                ? '게이트 이동 중'
                : '순항 중';

  const globeNode = (
    <View style={[styles.globeArea, isLandscape && styles.globeAreaLandscape]}>
      <FlightGlobe
        ref={globeRef}
        state={globeState}
        height={isLandscape ? undefined : 284}
        onInteractChange={setMapInteracting}
      />

      {/* 상단 오버레이: 편명/과목 + 비행 상태 */}
      <View pointerEvents="none" style={styles.globeTopOverlay}>
        <View style={styles.overlayPill}>
          <Plane size={12} color={arrived ? '#4ADE80' : '#60A5FA'} strokeWidth={2.2} />
          <ThemedText type="smallBold" numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 12 }}>
            {route.flightNo} · {selectedSeat}
          </ThemedText>
          {subjectName ? (
            <>
              <ThemedText type="small" style={{ color: 'rgba(255, 255, 255, 0.65)', fontSize: 12 }}>
                ·
              </ThemedText>
              <View style={[styles.subjectDot, { backgroundColor: subjectColor }]} />
              <ThemedText
                type="small"
                numberOfLines={1}
                style={{ color: '#FFFFFF', fontSize: 12, flexShrink: 1 }}>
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
                ? 'rgba(16, 40, 26, 0.85)'
                : running
                  ? 'rgba(16, 30, 56, 0.85)'
                  : 'rgba(10, 14, 24, 0.78)',
              borderColor: arrived
                ? 'rgba(74, 222, 128, 0.45)'
                : running
                  ? 'rgba(96, 165, 250, 0.45)'
                  : 'rgba(255, 255, 255, 0.16)',
            },
          ]}>
          {arrived ? (
            <CheckCircle2 size={12} color="#4ADE80" strokeWidth={2.2} />
          ) : null}
          <ThemedText
            type="smallBold"
            numberOfLines={1}
            style={{
              color: arrived ? '#4ADE80' : running ? '#93C5FD' : 'rgba(255, 255, 255, 0.78)',
              fontSize: 12,
            }}>
            {statusText}
          </ThemedText>
        </View>
      </View>

      {/* 순항 전/착륙 중 3D 비행기 잠금 안내 토스트 */}
      {plane3dLockNotice ? (
        <View pointerEvents="none" style={styles.lockNoticeWrap}>
          <View style={styles.lockNoticePill}>
            <ThemedText type="small" style={styles.lockNoticeText}>
              {plane3dLockNotice}
            </ThemedText>
          </View>
        </View>
      ) : null}

      {/* 좌측 하단 오버레이: 지구본 ↔ 3D 비행기 자유 시점 전환 + 프리셋 */}
      <View style={styles.viewControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            effectiveViewMode === 'plane3d'
              ? '3D 지구본 시점으로 전환'
              : canViewPlane3d
                ? '3D 비행기 시점으로 전환'
                : '순항 안정화 후 3D 비행기 시점 이용 가능'
          }
          hitSlop={6}
          onPress={() => {
            if (!canViewPlane3d) {
              const reason =
                flightPhaseInfo.phase === 'landing' ||
                flightPhaseInfo.phase === 'taxi-in' ||
                flightPhaseInfo.phase === 'arrived'
                  ? '착륙 및 지상 이동 중에는 3D 지구본으로 표시돼요.'
                  : '이륙 후 고도가 안정되면 3D 비행기 시점이 열려요.';
              showLockNotice(reason);
              return;
            }
            setPlane3dKey((prev) => (prev === arrivalKey ? null : arrivalKey));
          }}
          style={({ pressed }) => [
            styles.viewToggleBtn,
            effectiveViewMode === 'plane3d' && {
              borderColor: 'rgba(96, 165, 250, 0.78)',
              backgroundColor: 'rgba(20, 42, 78, 0.90)',
            },
            !canViewPlane3d && {
              opacity: pressed ? 0.55 : 0.62,
            },
            canViewPlane3d && { opacity: pressed ? 0.72 : 1 },
          ]}>
          {effectiveViewMode === 'plane3d' ? (
            <Globe2 size={13} color="#93C5FD" strokeWidth={2.1} />
          ) : (
            <Plane
              size={13}
              color={canViewPlane3d ? '#FFFFFF' : 'rgba(255, 255, 255, 0.68)'}
              strokeWidth={2.1}
            />
          )}
          <ThemedText
            type="smallBold"
            style={{
              color:
                effectiveViewMode === 'plane3d'
                  ? '#BFDBFE'
                  : canViewPlane3d
                    ? '#FFFFFF'
                    : 'rgba(255, 255, 255, 0.72)',
              fontSize: 11,
            }}>
            {effectiveViewMode === 'plane3d'
              ? '지구본'
              : canViewPlane3d
                ? '3D 비행기'
                : '순항 시 3D'}
          </ThemedText>
        </Pressable>

        {effectiveViewMode === 'plane3d' ? (
          <View style={styles.presetRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="수직 항공 시점"
              hitSlop={4}
              onPress={() => globeRef.current?.setCameraPreset('topdown')}
              style={({ pressed }) => [styles.presetPill, { opacity: pressed ? 0.7 : 1 }]}>
              <ThemedText type="smallBold" style={styles.presetText}>
                수직
              </ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="하늘 지평선 시점"
              hitSlop={4}
              onPress={() => globeRef.current?.setCameraPreset('horizon')}
              style={({ pressed }) => [styles.presetPill, { opacity: pressed ? 0.7 : 1 }]}>
              <ThemedText type="smallBold" style={styles.presetText}>
                하늘
              </ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* 우측 하단 오버레이: 지도 스타일 / 확대 / 축소 / 경로 초점 버튼 */}
      <View style={styles.zoomControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            effectiveViewMode === 'plane3d'
              ? plane3dStyle === 'dark'
                ? '주간 하늘 · 위성 지형으로 전환'
                : '야간 밤하늘 · 다크 지형으로 전환'
              : mapStyle === 'dark'
                ? '위성 지도로 전환'
                : '다크 지도로 전환'
          }
          hitSlop={6}
          onPress={() => {
            if (effectiveViewMode === 'plane3d') {
              setPlane3dStyle((prev) => (prev === 'dark' ? 'satellite' : 'dark'));
            } else {
              setMapStyle((prev) => (prev === 'dark' ? 'satellite' : 'dark'));
            }
          }}
          style={({ pressed }) => [
            styles.zoomBtn,
            activeMapStyle === 'satellite' && {
              borderColor: 'rgba(96, 165, 250, 0.7)',
              backgroundColor: 'rgba(20, 38, 68, 0.88)',
            },
            { opacity: pressed ? 0.65 : 1 },
          ]}>
          <Layers
            size={14}
            color={activeMapStyle === 'satellite' ? '#93C5FD' : '#FFFFFF'}
            strokeWidth={2}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="지도 확대"
          hitSlop={6}
          onPress={() => globeRef.current?.zoomIn()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <Plus size={15} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="지도 축소"
          hitSlop={6}
          onPress={() => globeRef.current?.zoomOut()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <Minus size={15} color="#FFFFFF" strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={effectiveViewMode === 'plane3d' ? '시점 초기화' : '경로 중심으로 이동'}
          hitSlop={6}
          onPress={() => globeRef.current?.reset()}
          style={({ pressed }) => [styles.zoomBtn, { opacity: pressed ? 0.65 : 1 }]}>
          <LocateFixed size={14} color="#FFFFFF" strokeWidth={2} />
        </Pressable>
      </View>
    </View>
  );

  const telemetryBlock = (
    <View style={[styles.cardFooter, { borderTopColor: cockpitBorder }]}>
      <View style={styles.airportsRow}>
        <View style={styles.airportCol}>
          <ThemedText style={[styles.airportCode, { color: accent }]}>
            {route.codeFrom}
          </ThemedText>
          <ThemedText type="small" style={{ color: accentMuted }}>
            {route.cityFrom}
          </ThemedText>
        </View>

        <View style={styles.airportMidLineWrap}>
          <View style={styles.airportLineRow}>
            <View style={[styles.solidLine, { backgroundColor: pathAccent }]} />
            <Plane size={15} color={pathAccent} strokeWidth={2} />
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
            {percent}% · {formatFlightMinutes(Math.round(targetSeconds / 60))}
          </ThemedText>
        </View>

        <View style={[styles.airportCol, styles.airportRight]}>
          <ThemedText style={[styles.airportCode, { color: accent }]}>
            {route.codeTo}
          </ThemedText>
          <ThemedText type="small" style={{ color: accentMuted }}>
            {route.cityTo}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.telemetryRow, { borderTopColor: cockpitBorder }]}>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            경과 시간
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: accent }]}>
            {formatClock(displayedElapsed)}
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
            {arrived ? '00:00:00' : `-${formatClock(remaining)}`}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.telemetryRow, { borderTopColor: cockpitBorder }]}>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            비행거리
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: accent }]}>
            {flownKm.toLocaleString()} km
          </ThemedText>
        </View>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            남은 비행거리
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: pathAccent }]}>
            {remainingKm.toLocaleString()} km
          </ThemedText>
        </View>
        <View style={styles.telemetryItem}>
          <ThemedText type="small" style={{ color: accentMuted }}>
            총 비행거리
          </ThemedText>
          <ThemedText style={[styles.telemetryValue, { color: accentMuted }]}>
            {route.distanceKm.toLocaleString()} km
          </ThemedText>
        </View>
      </View>
    </View>
  );

  const atcPanel = showAtc ? (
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
            ? `${receivedAtc.length} / ${atcTimeline.length}`
            : '이륙 대기 중'}
        </ThemedText>
      </View>

      <View style={styles.atcList}>
        {receivedAtc.slice(0, 5).map((msg, idx) => {
          const isLatest = idx === 0;
          const msgTimestamp = formatAtcTimestamp(
            atcBaseMs + Math.round(msg.atProgress * targetSeconds * 1000),
          );
          return (
            <FadeSlideIn key={msg.id}>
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
                  <ThemedText
                    type="small"
                    style={{ color: accentMuted, fontSize: 11 }}>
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
                <ThemedText
                  type="small"
                  style={{ color: accentMuted, lineHeight: 18 }}>
                  {msg.ko}
                </ThemedText>
              </View>
            </FadeSlideIn>
          );
        })}
      </View>
    </View>
  ) : null;

  const controlsSection = useMemo(
    () => (
      <>
        {/* 목적지 · 좌석 선택 팝업 열기 (비행 중에는 변경 불가 및 숨김) */}
        {!running ? (
          <View style={styles.seatSection}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="목적지 노선 선택 열기"
              onPress={() => setRoutePickerOpen(true)}
              style={({ pressed }) => [
                styles.seatToggleRow,
                glassCard,
                {
                  backgroundColor: glassCard?.backgroundColor ?? theme.backgroundElement,
                  borderColor: routePickerOpen
                    ? theme.tint
                    : (glassCard?.borderColor ?? theme.border),
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              <View style={styles.seatToggleLeft}>
                <MapPin size={16} color={theme.textSecondary} strokeWidth={1.9} />
                <ThemedText type="smallBold">목적지</ThemedText>
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  style={{ flexShrink: 1 }}>
                  {route.codeTo} · {route.cityTo} ({formatFlightMinutes(route.minutes)})
                </ThemedText>
              </View>
              <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="비행기 좌석 선택 열기"
              onPress={() => setSeatPickerOpen(true)}
              style={({ pressed }) => [
                styles.seatToggleRow,
                glassCard,
                {
                  backgroundColor: glassCard?.backgroundColor ?? theme.backgroundElement,
                  borderColor: seatPickerOpen
                    ? theme.tint
                    : (glassCard?.borderColor ?? theme.border),
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              <View style={styles.seatToggleLeft}>
                <Armchair size={16} color={theme.textSecondary} strokeWidth={1.9} />
                <ThemedText type="smallBold">좌석</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {selectedSeat} ({seatClassLabel(selectedSeat)} · {seatPositionLabel(selectedSeat)})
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
          onPress={handleStop}
          style={({ pressed }) => [
            styles.actionBtn,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
              opacity: busy ? 0.55 : pressed ? 0.8 : 1,
            },
          ]}>
          <PlaneLanding size={19} color={theme.text} strokeWidth={2} />
          <ThemedText type="default" style={[styles.actionText, { color: theme.text }]}>
            {arrived ? '착륙하고 기록 저장하기' : '비행 중단하고 기록하기'}
          </ThemedText>
        </Pressable>
      ) : (
        <View style={styles.launchActions}>
          <Pressable
            accessibilityRole="button"
            disabled={busy || tearingMode !== null}
            onPress={() => {
              setRoutePickerOpen(false);
              setSeatPickerOpen(false);
              setFlightMode('with-taxi');
              setTearingMode('with-taxi');
            }}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: theme.tint,
                borderColor: theme.tint,
                opacity: busy || tearingMode !== null ? 0.55 : pressed ? 0.8 : 1,
              },
            ]}>
            <PlaneTakeoff size={19} color={theme.onTint} strokeWidth={2} />
            <ThemedText type="default" style={[styles.actionText, { color: theme.onTint }]}>
              {`${route.codeTo} 출발 · 택싱 포함 (${formatFlightMinutes(Math.round(totalWithTaxiSeconds / 60))})`}
            </ThemedText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={busy || tearingMode !== null}
            onPress={() => {
              setRoutePickerOpen(false);
              setSeatPickerOpen(false);
              setFlightMode('immediate');
              setTearingMode('immediate');
            }}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
                opacity: busy || tearingMode !== null ? 0.55 : pressed ? 0.8 : 1,
              },
            ]}>
            <Zap size={17} color={theme.text} strokeWidth={2} />
            <ThemedText type="default" style={[styles.actionText, { color: theme.text }]}>
              {`바로 이륙 (${formatFlightMinutes(route.minutes)})`}
            </ThemedText>
          </Pressable>
        </View>
      )}
    </>
    ),
    [
      route,
      routePickerOpen,
      running,
      arrived,
      busy,
      tearingMode,
      seatPickerOpen,
      selectedSeat,
      totalWithTaxiSeconds,
      theme,
      glassCard,
      handleStop,
    ],
  );

  const toolbarNode = (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="비행 여권 및 마일리지 보기"
        hitSlop={6}
        onPress={() => setPassportOpen(true)}
        style={({ pressed }) => [
          styles.topPillBtn,
          glassPill,
          {
            backgroundColor: glassPill?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassPill?.borderColor ?? theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}>
        <Award size={13} color={theme.tint} strokeWidth={2} />
        <ThemedText type="smallBold" numberOfLines={1} style={{ fontSize: 12 }}>
          여권 {Object.keys(passport.stamps).length}
        </ThemedText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="비행 오디오 설정 열기"
        accessibilityState={{ expanded: audioPanelOpen, selected: anyAudioActive }}
        hitSlop={6}
        onPress={() => setAudioPanelOpen((prev) => !prev)}
        style={({ pressed }) => [
          styles.topPillBtn,
          !anyAudioActive && glassPill,
          {
            backgroundColor: anyAudioActive
              ? theme.tint
              : (glassPill?.backgroundColor ?? theme.backgroundElement),
            borderColor: anyAudioActive
              ? theme.tint
              : (glassPill?.borderColor ?? theme.border),
            opacity: pressed ? 0.75 : 1,
          },
        ]}>
        {anyAudioActive ? (
          <Volume2 size={13} color={theme.onTint} strokeWidth={2} />
        ) : (
          <VolumeX size={13} color={theme.textSecondary} strokeWidth={2} />
        )}
        <ThemedText
          type="smallBold"
          numberOfLines={1}
          style={{
            color: anyAudioActive ? theme.onTint : theme.text,
            fontSize: 12,
          }}>
          {anyAudioActive ? '소리 ON' : '소리 OFF'}
        </ThemedText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={showAtc ? '비행기 교신 숨기기' : '비행기 교신 보이기'}
        accessibilityState={{ selected: showAtc }}
        hitSlop={6}
        onPress={() => setShowAtc((prev) => !prev)}
        style={({ pressed }) => [
          styles.topPillBtn,
          !showAtc && glassPill,
          {
            backgroundColor: showAtc
              ? theme.tint
              : (glassPill?.backgroundColor ?? theme.backgroundElement),
            borderColor: showAtc
              ? theme.tint
              : (glassPill?.borderColor ?? theme.border),
            opacity: pressed ? 0.75 : 1,
          },
        ]}>
        <Radio
          size={13}
          color={showAtc ? theme.onTint : theme.textSecondary}
          strokeWidth={2}
        />
        <ThemedText
          type="smallBold"
          numberOfLines={1}
          style={{
            color: showAtc ? theme.onTint : theme.text,
            fontSize: 12,
          }}>
          {showAtc ? '교신 ON' : '교신 OFF'}
        </ThemedText>
      </Pressable>
    </>
  );

  const modelCreditNode = (
    <View style={styles.creditRow}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.creditText}>
        &quot;Boeing 777-300ER Model&quot; (
        <ThemedText
          type="small"
          themeColor="tint"
          style={styles.creditLink}
          onPress={() => Linking.openURL('https://skfb.ly/oSUMt')}>
          https://skfb.ly/oSUMt
        </ThemedText>
        ) by hakai315 is licensed under{' '}
        <ThemedText
          type="small"
          themeColor="tint"
          style={styles.creditLink}
          onPress={() => Linking.openURL('http://creativecommons.org/licenses/by/4.0/')}>
          Creative Commons Attribution (http://creativecommons.org/licenses/by/4.0/)
        </ThemedText>
        .
      </ThemedText>
    </View>
  );

  return (
    <ThemeModalShell
      visible={visible}
      title="비행 타이머"
      Icon={Plane}
      toolbar={toolbarNode}
      wide={isLandscape}
      scrollEnabled={!mapInteracting}
      leftPane={globeNode}
      leftPaneCardStyle={{ backgroundColor: '#090B10', borderColor: cockpitBorder }}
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
          {atcPanel}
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
            {globeNode}
            {telemetryBlock}
          </View>

          {atcPanel}
          {controlsSection}

          <ThemedText type="small" themeColor="textSecondary" style={styles.footerHint}>
            {effectiveViewMode === 'plane3d'
              ? '화면을 상하좌우로 스와이프해 하늘·지형·수직 항공 시점을 자유롭게 둘러보세요.'
              : '지구본을 드래그하거나 두 손가락으로 확대·축소할 수 있어요.'}
          </ThemedText>

          {modelCreditNode}
        </>
      }
      overlays={
        <>
          <FlightPassportModal
            visible={passportOpen}
            passport={passport}
            onClose={() => setPassportOpen(false)}
          />

          <FlightRouteModal
            visible={routePickerOpen && !running}
            selectedRouteId={routeId}
            onSelectRoute={(nextId) => {
              if (!running) setRouteId(nextId);
            }}
            onClose={() => setRoutePickerOpen(false)}
          />

          <FlightSeatModal
            visible={seatPickerOpen && !running}
            selectedSeat={selectedSeat}
            onSelectSeat={(nextSeat) => {
              if (!running) setSelectedSeat(nextSeat);
            }}
            onClose={() => setSeatPickerOpen(false)}
          />

          <FlightAudioPopup
            visible={audioPanelOpen}
            settings={audioSettings}
            onUpdate={updateAudioSettings}
            onPreviewSignVolume={previewSignVolume}
            onPreviewSignPlay={previewSignPlay}
            onPreviewFlyVolume={previewFlyVolume}
            onPreviewFlyRelease={previewFlyRelease}
            onClose={() => {
              stopAudioPreview();
              setAudioPanelOpen(false);
            }}
          />

          <BoardingPassTearOverlay
            visible={tearingMode !== null}
            route={route}
            seat={selectedSeat}
            subjectName={subjectName}
            totalMinutes={
              tearingMode === 'immediate'
                ? route.minutes
                : Math.round(totalWithTaxiSeconds / 60)
            }
            modeLabel={tearingMode === 'immediate' ? '바로 이륙' : '택싱 포함'}
            onTearStart={playPaperTear}
            onComplete={() => {
              setTearingMode(null);
              vibrateTimer('start');
              onFlightStart();
              onStart();
            }}
          />

          <ArrivalOverlay
            visible={showArrivalOverlay}
            backgroundColor="#1D4ED8"
            icon={PlaneLanding}
            badge={route.flightNo}
            destination={`${route.cityFrom}(${route.codeFrom}) → ${route.cityTo}(${route.codeTo})`}
            saving={busy}
            onSave={() => {
              setDismissedArrivalKey(arrivalKey);
              handleStop();
            }}
            onDismiss={() => setDismissedArrivalKey(arrivalKey)}
          />
        </>
      }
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
    gap: Spacing.two,
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topPillBtn: {
    height: 34,
    minWidth: 96,
    paddingHorizontal: 10,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    gap: 4,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.four,
    gap: Spacing.three,
  },
  landscapeBody: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.two,
    gap: Spacing.three,
  },
  landscapeMapPane: {
    flex: 1.15,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  landscapeSidePane: {
    flex: 1,
  },
  landscapeSideContent: {
    gap: Spacing.three,
    paddingBottom: Spacing.three,
  },
  flightCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
  },
  globeArea: {
    position: 'relative',
    width: '100%',
  },
  globeAreaLandscape: {
    flex: 1,
  },
  globeTopOverlay: {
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
  lockNoticeWrap: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: 48,
    alignItems: 'center',
  },
  lockNoticePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(10, 14, 24, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  lockNoticeText: {
    color: '#F1F5F9',
    fontSize: 11,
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
  airportsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  airportCol: {
    gap: 2,
  },
  airportRight: {
    alignItems: 'flex-end',
  },
  airportMidLineWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  airportLineRow: {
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
  airportCode: {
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
  seatSection: {
    gap: Spacing.two,
  },
  seatToggleRow: {
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  seatToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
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
});
