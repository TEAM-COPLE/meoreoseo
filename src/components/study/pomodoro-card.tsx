import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CheckCircle2,
  Coffee,
  Flame,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { formatDuration } from '@/lib/study';
import {
  pauseStudy,
  resumeStudy,
  runningSeconds,
  startStudy,
  stopStudy,
  useStudyTimer,
} from '@/lib/study-timer';
import { vibrateTimer } from '@/lib/timer-haptics';

import { ProgressBar } from './common';

export type PomodoroSubject = {
  id: string;
  name: string;
  color: string;
} | null;

type PresetId = '25-5' | '50-10' | '15-3' | 'custom';
type PhaseOverlay = 'break-ready' | 'focus-ready' | null;

const STORAGE_KEY = 'meoreoseo:pomodoro_settings_v1';

const FIXED_PRESETS: readonly {
  id: Exclude<PresetId, 'custom'>;
  label: string;
  focusMin: number;
  breakMin: number;
}[] = [
  { id: '25-5', label: '25 / 5', focusMin: 25, breakMin: 5 },
  { id: '50-10', label: '50 / 10', focusMin: 50, breakMin: 10 },
  { id: '15-3', label: '15 / 3', focusMin: 15, breakMin: 3 },
];

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 집중 ↔ 휴식 자동 순환 뽀모도로 카드.
 * - 고정 프리셋(25/5, 50/10, 15/3) + 직접 설정(공부시간·쉬는시간 커스텀) + 전체 초기화
 * - 집중 종료 → 전체 화면 초록 휴식 안내 오버레이 (기록 추가 버튼 / 화면 터치로 휴식 진행)
 * - 휴식 종료 → 전체 화면 공부 재개 오버레이 (기록 추가 버튼 / 화면 터치로 공부 타이머 시작)
 */
export function PomodoroCard({ subject = null }: { subject?: PomodoroSubject }) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { isGlass } = useThemeMode();
  const glassCard = isGlass ? getGlassSurfaceStyle(scheme, 'card') : null;
  const glassPill = isGlass ? getGlassSurfaceStyle(scheme, 'pill') : null;
  const glassInput = isGlass ? getGlassSurfaceStyle(scheme, 'input') : null;
  const { userId } = useAuth();
  const studyTimer = useStudyTimer();

  const [presetId, setPresetId] = useState<PresetId>('25-5');
  const [customFocusMin, setCustomFocusMin] = useState(30);
  const [customBreakMin, setCustomBreakMin] = useState(5);
  const [focusInput, setFocusInput] = useState('30');
  const [breakInput, setBreakInput] = useState('5');
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [round, setRound] = useState(1);
  const [running, setRunning] = useState(false);

  const [phaseOverlay, setPhaseOverlay] = useState<PhaseOverlay>(null);
  const [savingRecord, setSavingRecord] = useState(false);
  const [recordSavedText, setRecordSavedText] = useState<string | null>(null);

  const fixedPreset = FIXED_PRESETS.find((item) => item.id === presetId);
  const focusMin = presetId === 'custom' ? customFocusMin : (fixedPreset?.focusMin ?? 25);
  const breakMin = presetId === 'custom' ? customBreakMin : (fixedPreset?.breakMin ?? 5);
  const totalPhaseSeconds = (phase === 'focus' ? focusMin : breakMin) * 60;

  const [remaining, setRemaining] = useState(focusMin * 60);
  const endAtRef = useRef<number | null>(null);
  const phaseRef = useRef(phase);
  const subjectRef = useRef(subject);
  const userIdRef = useRef(userId);
  const activeStudy = studyTimer.running && !studyTimer.running.leftAt ? studyTimer.running : null;
  const activeStudyRef = useRef(activeStudy);

  useEffect(() => {
    phaseRef.current = phase;
    subjectRef.current = subject;
    userIdRef.current = userId;
    activeStudyRef.current = activeStudy;
  }, [phase, subject, userId, activeStudy]);

  // 오버레이 진입 페이드 애니메이션
  const [overlayOpacity] = useState(() => new Animated.Value(0));
  const [overlayScale] = useState(() => new Animated.Value(0.96));

  useEffect(() => {
    if (!phaseOverlay) {
      overlayOpacity.setValue(0);
      overlayScale.setValue(0.96);
      return;
    }
    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(overlayScale, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [phaseOverlay, overlayOpacity, overlayScale]);

  // 저장된 프리셋·커스텀 시간 복원
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw) as {
          presetId?: PresetId;
          customFocusMin?: number;
          customBreakMin?: number;
        };
        const nextFocus = clampInt(parsed.customFocusMin ?? 30, 1, 180);
        const nextBreak = clampInt(parsed.customBreakMin ?? 5, 1, 60);
        const nextPreset: PresetId =
          parsed.presetId === '25-5' ||
          parsed.presetId === '50-10' ||
          parsed.presetId === '15-3' ||
          parsed.presetId === 'custom'
            ? parsed.presetId
            : '25-5';
        setCustomFocusMin(nextFocus);
        setCustomBreakMin(nextBreak);
        setFocusInput(String(nextFocus));
        setBreakInput(String(nextBreak));
        setPresetId(nextPreset);
        const initialFocus =
          nextPreset === 'custom'
            ? nextFocus
            : (FIXED_PRESETS.find((p) => p.id === nextPreset)?.focusMin ?? 25);
        setRemaining(initialFocus * 60);
      })
      .catch(() => {});
  }, []);

  function persistSettings(nextPreset: PresetId, nextFocus: number, nextBreak: number) {
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        presetId: nextPreset,
        customFocusMin: nextFocus,
        customBreakMin: nextBreak,
      }),
    ).catch(() => {});
  }

  function ensureStudyRunning() {
    const uid = userIdRef.current;
    if (!uid) return;
    const current = activeStudyRef.current;
    if (current) {
      if ((current.mode ?? 'normal') === 'pomodoro' && current.pausedAt) {
        resumeStudy().catch(() => {});
      }
      return;
    }
    startStudy(uid, subjectRef.current, 'pomodoro').catch(() => {});
  }

  function pauseStudyIfRunning() {
    const current = activeStudyRef.current;
    if (current && !current.pausedAt) {
      pauseStudy().catch(() => {});
    }
  }

  useEffect(() => {
    if (!running) {
      endAtRef.current = null;
      return;
    }
    endAtRef.current = Date.now() + remaining * 1000;
    const id = setInterval(() => {
      const target = endAtRef.current;
      if (!target) return;
      const left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
      if (left <= 0) {
        vibrateTimer('complete');
        setRunning(false);
        setRemaining(0);
        setRecordSavedText(null);
        if (phaseRef.current === 'focus') {
          // 집중 완료 → 공부 타이머 일시정지 후 전체 화면 초록 휴식 안내 표시
          pauseStudyIfRunning();
          setPhaseOverlay('break-ready');
        } else {
          // 휴식 완료 → 전체 화면 공부 재개 안내 표시
          setPhaseOverlay('focus-ready');
        }
      } else {
        setRemaining(left);
      }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  function selectPreset(id: PresetId) {
    pauseStudyIfRunning();
    setPresetId(id);
    setRunning(false);
    setPhase('focus');
    setRound(1);
    setPhaseOverlay(null);
    const nextFocus =
      id === 'custom'
        ? customFocusMin
        : (FIXED_PRESETS.find((item) => item.id === id)?.focusMin ?? 25);
    setRemaining(nextFocus * 60);
    persistSettings(id, customFocusMin, customBreakMin);
  }

  function applyCustomFocus(nextMin: number) {
    const clamped = clampInt(nextMin, 1, 180);
    setCustomFocusMin(clamped);
    setFocusInput(String(clamped));
    if (presetId === 'custom' && !running && phase === 'focus') {
      setRemaining(clamped * 60);
    }
    persistSettings('custom', clamped, customBreakMin);
  }

  function applyCustomBreak(nextMin: number) {
    const clamped = clampInt(nextMin, 1, 60);
    setCustomBreakMin(clamped);
    setBreakInput(String(clamped));
    if (presetId === 'custom' && !running && phase === 'break') {
      setRemaining(clamped * 60);
    }
    persistSettings('custom', customFocusMin, clamped);
  }

  /** 전체 초기화: 1라운드 집중 시작 상태로 되돌린다. */
  function resetAll() {
    vibrateTimer('stop');
    pauseStudyIfRunning();
    setRunning(false);
    setPhase('focus');
    setRound(1);
    setPhaseOverlay(null);
    setRemaining(focusMin * 60);
  }

  function toggleRunning() {
    if (running) {
      vibrateTimer('stop');
      if (phase === 'focus') {
        pauseStudyIfRunning();
      }
      setRunning(false);
    } else {
      if (!subjectRef.current) return;
      vibrateTimer('start');
      if (phase === 'focus') {
        ensureStudyRunning();
      }
      setRunning(true);
    }
  }

  function skipPhase() {
    setRunning(false);
    setRecordSavedText(null);
    if (phase === 'focus') {
      pauseStudyIfRunning();
      setPhaseOverlay('break-ready');
    } else {
      setPhaseOverlay('focus-ready');
    }
  }

  /** 오버레이 화면 자체를 터치했을 때: 그대로 다음 단계(휴식 또는 공부)로 진행한다. */
  function handleOverlayScreenTouch() {
    if (savingRecord) return;
    if (phaseOverlay === 'break-ready') {
      setPhaseOverlay(null);
      setPhase('break');
      setRemaining(breakMin * 60);
      setRunning(true);
    } else if (phaseOverlay === 'focus-ready') {
      setPhaseOverlay(null);
      setPhase('focus');
      setRound((r) => r + 1);
      setRemaining(focusMin * 60);
      ensureStudyRunning();
      setRunning(true);
    }
  }

  /** 오버레이 하단 버튼: 지금까지 공부한 시간을 공부 기록에 저장한다. */
  async function handleSaveStudyRecord() {
    if (savingRecord) return;
    setSavingRecord(true);
    try {
      const savedSec = await stopStudy();
      if (savedSec > 0) {
        setRecordSavedText(`${formatDuration(savedSec)} 공부 기록에 추가했어요`);
      } else {
        setRecordSavedText('5초 이상 공부한 기록만 저장할 수 있어요');
      }
    } finally {
      setSavingRecord(false);
    }
  }

  const ratio = totalPhaseSeconds > 0 ? 1 - remaining / totalPhaseSeconds : 0;
  const accent = phase === 'focus' ? theme.tint : theme.success;
  const otherTimerRunning = Boolean(activeStudy && (activeStudy.mode ?? 'normal') !== 'pomodoro');
  const needsSubject = !running && !subject;
  const lightUnassigned = scheme === 'light' && needsSubject;
  const accumulatedSec =
    activeStudy && (activeStudy.mode ?? 'normal') === 'pomodoro'
      ? runningSeconds(activeStudy)
      : 0;
  const isBreakOverlay = phaseOverlay === 'break-ready';

  return (
    <>
      <Card>
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            {phase === 'focus' ? (
              <Flame size={16} color={accent} strokeWidth={2} />
            ) : (
              <Coffee size={16} color={accent} strokeWidth={2} />
            )}
            <ThemedText type="smallBold">
              뽀모도로 · {phase === 'focus' ? '집중' : '휴식'} ({round}라운드)
            </ThemedText>
          </View>

          <View style={styles.presetRow}>
            {FIXED_PRESETS.map((item) => {
              const active = item.id === presetId;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => selectPreset(item.id)}
                  style={[
                    styles.presetChip,
                    !active && glassPill,
                    {
                      backgroundColor: active
                        ? theme.tintSoft
                        : (glassPill?.backgroundColor ?? theme.backgroundSelected),
                      borderColor: active
                        ? theme.tint
                        : (glassPill?.borderColor ?? 'transparent'),
                    },
                  ]}>
                  <ThemedText
                    type="smallBold"
                    style={{ color: active ? theme.tint : theme.textSecondary, fontSize: 11 }}>
                    {item.label}
                  </ThemedText>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: presetId === 'custom' }}
              onPress={() => selectPreset('custom')}
              style={[
                styles.presetChip,
                styles.customChip,
                presetId !== 'custom' && glassPill,
                {
                  backgroundColor:
                    presetId === 'custom'
                      ? theme.tintSoft
                      : (glassPill?.backgroundColor ?? theme.backgroundSelected),
                  borderColor:
                    presetId === 'custom'
                      ? theme.tint
                      : (glassPill?.borderColor ?? 'transparent'),
                },
              ]}>
              <SlidersHorizontal
                size={11}
                color={presetId === 'custom' ? theme.tint : theme.textSecondary}
                strokeWidth={2}
              />
              <ThemedText
                type="smallBold"
                style={{
                  color: presetId === 'custom' ? theme.tint : theme.textSecondary,
                  fontSize: 11,
                }}>
                직접 설정
              </ThemedText>
            </Pressable>
          </View>
        </View>

        {presetId === 'custom' ? (
          <View
            style={[
              styles.customBox,
              glassCard,
              {
                backgroundColor: glassCard?.backgroundColor ?? theme.background,
                borderColor: glassCard?.borderColor ?? theme.border,
              },
            ]}>
            <View style={styles.customField}>
              <ThemedText type="small" themeColor="textSecondary">
                공부 (분)
              </ThemedText>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="공부 시간 1분 줄이기"
                  onPress={() => applyCustomFocus(customFocusMin - 1)}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    glassPill,
                    {
                      backgroundColor:
                        glassPill?.backgroundColor ?? theme.backgroundSelected,
                      borderColor: glassPill?.borderColor ?? 'transparent',
                      borderWidth: isGlass ? 1 : 0,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}>
                  <Minus size={13} color={theme.text} strokeWidth={2.2} />
                </Pressable>
                <TextInput
                  value={focusInput}
                  onChangeText={(txt) => {
                    const digits = txt.replace(/[^\d]/g, '');
                    setFocusInput(digits);
                    const parsed = Number(digits);
                    if (digits && parsed >= 1 && parsed <= 180) {
                      setCustomFocusMin(parsed);
                      if (presetId === 'custom' && !running && phase === 'focus') {
                        setRemaining(parsed * 60);
                      }
                      persistSettings('custom', parsed, customBreakMin);
                    }
                  }}
                  onBlur={() => applyCustomFocus(Number(focusInput) || customFocusMin)}
                  onSubmitEditing={() => applyCustomFocus(Number(focusInput) || customFocusMin)}
                  keyboardType="numeric"
                  maxLength={3}
                  style={[
                    styles.numInput,
                    glassInput,
                    {
                      color: theme.text,
                      borderColor: glassInput?.borderColor ?? theme.border,
                      backgroundColor:
                        glassInput?.backgroundColor ?? theme.backgroundElement,
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="공부 시간 1분 늘리기"
                  onPress={() => applyCustomFocus(customFocusMin + 1)}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    glassPill,
                    {
                      backgroundColor:
                        glassPill?.backgroundColor ?? theme.backgroundSelected,
                      borderColor: glassPill?.borderColor ?? 'transparent',
                      borderWidth: isGlass ? 1 : 0,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}>
                  <Plus size={13} color={theme.text} strokeWidth={2.2} />
                </Pressable>
              </View>
            </View>

            <View style={styles.customField}>
              <ThemedText type="small" themeColor="textSecondary">
                휴식 (분)
              </ThemedText>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="휴식 시간 1분 줄이기"
                  onPress={() => applyCustomBreak(customBreakMin - 1)}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    glassPill,
                    {
                      backgroundColor:
                        glassPill?.backgroundColor ?? theme.backgroundSelected,
                      borderColor: glassPill?.borderColor ?? 'transparent',
                      borderWidth: isGlass ? 1 : 0,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}>
                  <Minus size={13} color={theme.text} strokeWidth={2.2} />
                </Pressable>
                <TextInput
                  value={breakInput}
                  onChangeText={(txt) => {
                    const digits = txt.replace(/[^\d]/g, '');
                    setBreakInput(digits);
                    const parsed = Number(digits);
                    if (digits && parsed >= 1 && parsed <= 60) {
                      setCustomBreakMin(parsed);
                      if (presetId === 'custom' && !running && phase === 'break') {
                        setRemaining(parsed * 60);
                      }
                      persistSettings('custom', customFocusMin, parsed);
                    }
                  }}
                  onBlur={() => applyCustomBreak(Number(breakInput) || customBreakMin)}
                  onSubmitEditing={() => applyCustomBreak(Number(breakInput) || customBreakMin)}
                  keyboardType="numeric"
                  maxLength={2}
                  style={[
                    styles.numInput,
                    glassInput,
                    {
                      color: theme.text,
                      borderColor: glassInput?.borderColor ?? theme.border,
                      backgroundColor:
                        glassInput?.backgroundColor ?? theme.backgroundElement,
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="휴식 시간 1분 늘리기"
                  onPress={() => applyCustomBreak(customBreakMin + 1)}
                  style={({ pressed }) => [
                    styles.stepBtn,
                    glassPill,
                    {
                      backgroundColor:
                        glassPill?.backgroundColor ?? theme.backgroundSelected,
                      borderColor: glassPill?.borderColor ?? 'transparent',
                      borderWidth: isGlass ? 1 : 0,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}>
                  <Plus size={13} color={theme.text} strokeWidth={2.2} />
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.bodyRow}>
          <ThemedText style={[styles.timerText, { color: theme.text }]}>
            {formatMmSs(remaining)}
          </ThemedText>

          <View style={styles.controls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                running
                  ? '뽀모도로 일시정지'
                  : needsSubject
                    ? '과목을 먼저 선택해 주세요'
                    : '뽀모도로 시작'
              }
              disabled={!running && (otherTimerRunning || needsSubject)}
              onPress={toggleRunning}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: lightUnassigned ? '#F8F9FB' : accent,
                  borderColor: lightUnassigned ? '#E2E5EC' : 'transparent',
                  borderWidth: lightUnassigned ? 1 : 0,
                  opacity: lightUnassigned
                    ? 1
                    : !running && (otherTimerRunning || needsSubject)
                      ? 0.4
                      : pressed
                        ? 0.78
                        : 1,
                },
              ]}>
              {running ? (
                <Pause size={15} color={theme.onTint} strokeWidth={2.2} />
              ) : (
                <Play
                  size={15}
                  color={lightUnassigned ? '#9AA0AE' : theme.onTint}
                  strokeWidth={2.2}
                />
              )}
              <ThemedText
                type="smallBold"
                style={{ color: lightUnassigned ? '#9AA0AE' : theme.onTint }}>
                {running ? '일시정지' : '시작'}
              </ThemedText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="뽀모도로 전체 초기화"
              onPress={resetAll}
              style={({ pressed }) => [
                styles.resetBtn,
                {
                  backgroundColor: theme.backgroundSelected,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <RotateCcw size={14} color={theme.text} strokeWidth={2} />
              <ThemedText type="smallBold" style={{ fontSize: 12 }}>
                초기화
              </ThemedText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="다음 단계로 건너뛰기"
              onPress={skipPhase}
              style={({ pressed }) => [
                styles.iconBtn,
                {
                  backgroundColor: theme.backgroundSelected,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <SkipForward size={15} color={theme.text} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        <ProgressBar ratio={ratio} color={accent} />
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
          집중 시간은 선택한 과목({subject?.name ?? '기본'})으로 누적되며 휴식 전환 시 기록에 추가할 수 있어요.
        </ThemedText>
      </Card>

      {/* 휴식 진입 / 휴식 종료 전체 화면 오버레이 */}
      <Modal
        visible={phaseOverlay !== null}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={handleOverlayScreenTouch}>
        <Animated.View
          style={[
            styles.overlayRoot,
            {
              backgroundColor: isBreakOverlay ? '#0B6E4F' : '#0F3D5E',
              opacity: overlayOpacity,
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isBreakOverlay ? '화면을 터치해 휴식 시작하기' : '화면을 터치해 공부 타이머 시작하기'
            }
            onPress={handleOverlayScreenTouch}
            style={styles.overlayTouchArea}>
            <Animated.View
              style={[styles.overlayCenter, { transform: [{ scale: overlayScale }] }]}>
              <View style={styles.overlayIconRing}>
                {isBreakOverlay ? (
                  <Coffee size={44} color="#FFFFFF" strokeWidth={1.8} />
                ) : (
                  <Flame size={44} color="#FFFFFF" strokeWidth={1.8} />
                )}
              </View>

              <ThemedText type="default" style={styles.overlayTitle}>
                {isBreakOverlay ? '휴식 시간이에요' : '휴식 시간이 끝났어요'}
              </ThemedText>

              <ThemedText type="default" style={styles.overlaySub}>
                {isBreakOverlay
                  ? `잠시 숨을 고르세요 (${breakMin}분 휴식)`
                  : `다시 집중할 시간이에요 (${focusMin}분 공부)`}
              </ThemedText>

              {accumulatedSec > 0 ? (
                <View style={styles.overlayBadge}>
                  <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
                    지금까지 공부한 시간 · {formatDuration(accumulatedSec)}
                  </ThemedText>
                </View>
              ) : null}

              <ThemedText type="small" style={styles.overlayTouchHint}>
                {isBreakOverlay
                  ? '화면을 터치하면 그대로 휴식을 시작해요'
                  : '화면을 터치하면 공부 타이머가 시작돼요'}
              </ThemedText>
            </Animated.View>

            <View style={styles.overlayBottom}>
              {recordSavedText ? (
                <View style={styles.savedPill}>
                  <CheckCircle2 size={16} color="#FFFFFF" strokeWidth={2.2} />
                  <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
                    {recordSavedText}
                  </ThemedText>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  disabled={savingRecord || accumulatedSec === 0}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleSaveStudyRecord();
                  }}
                  style={({ pressed }) => [
                    styles.saveRecordBtn,
                    {
                      opacity:
                        savingRecord || accumulatedSec === 0 ? 0.5 : pressed ? 0.8 : 1,
                    },
                  ]}>
                  <Save size={16} color="#0B3B2C" strokeWidth={2.2} />
                  <ThemedText type="smallBold" style={{ color: '#0B3B2C' }}>
                    {savingRecord
                      ? '기록 저장 중…'
                      : isBreakOverlay
                        ? '지금 공부한 시간까지 기록에 추가'
                        : '지금까지 공부한 시간 기록에 추가'}
                  </ThemedText>
                </Pressable>
              )}
            </View>
          </Pressable>
        </Animated.View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  customChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  customBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    padding: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  customField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numInput: {
    width: 48,
    height: 28,
    borderRadius: Radius.small,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    paddingVertical: 0,
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginVertical: Spacing.one,
  },
  timerText: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: Radius.medium,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: Radius.small + 2,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayRoot: {
    flex: 1,
  },
  overlayTouchArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: 96,
    paddingBottom: 60,
  },
  overlayCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  overlayIconRing: {
    width: 88,
    height: 88,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayTitle: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  overlaySub: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
  },
  overlayBadge: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  overlayTouchHint: {
    marginTop: Spacing.three,
    color: 'rgba(255, 255, 255, 0.72)',
    textAlign: 'center',
  },
  overlayBottom: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
  },
  saveRecordBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: Spacing.four,
    borderRadius: Radius.medium,
    backgroundColor: '#FFFFFF',
  },
  savedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
});
