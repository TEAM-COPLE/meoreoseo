import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Edit3,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { SyncNotice } from '@/components/study/sync-notice';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Card } from '@/components/ui/screen';
import { MODAL_PADDING, ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { DEVICE_SAVE_FAILED, syncErrorMessage } from '@/lib/device-sync';
import { reportError } from '@/lib/error-report';
import { confirm } from '@/lib/format';
import { formatDuration, type StudySubject } from '@/lib/study';
import {
  clampRelayMinutes,
  createRelayId,
  loadRelayCourses,
  saveRelayCourses,
  syncRelayCourses,
  totalBreakMinutes,
  totalRelayMinutes,
  totalStudyMinutes,
  type RelayCourse,
  type RelayStep,
} from '@/lib/study-relay';
import {
  pauseStudy,
  resumeStudy,
  startStudy,
  stopStudy,
  useStudyTimer,
} from '@/lib/study-timer';
import { tagColorValue } from '@/lib/tags';
import { vibrateTimer } from '@/lib/timer-haptics';

import { ProgressBar } from './common';

const QUICK_STUDY_MINS = [25, 40, 50, 60, 90] as const;
const QUICK_BREAK_MINS = [5, 10, 15, 20] as const;

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * 과목 릴레이 타이머 카드.
 * - 사용자가 과목 순서와 각 과목/쉬는 시간 길이를 자유롭게 코스로 만들어 저장한다.
 * - 과목 종료 → 공부 기록 자동 저장 → 쉬는 시간 → 다음 과목으로 끊김 없이 이어진다.
 */
export function StudyRelayCard({ subjects }: { subjects: readonly StudySubject[] }) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { isGlass } = useThemeMode();
  const glassPill = isGlass ? getGlassSurfaceStyle(scheme, 'pill') : null;
  const glassCard = isGlass ? getGlassSurfaceStyle(scheme, 'card') : null;
  const glassInput = isGlass ? getGlassSurfaceStyle(scheme, 'input') : null;
  const { userId } = useAuth();
  const studyTimer = useStudyTimer();

  const [courses, setCourses] = useState<RelayCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [remaining, setRemaining] = useState(50 * 60);
  const [running, setRunning] = useState(false);
  const [completedAll, setCompletedAll] = useState(false);
  const [lastSavedNotice, setLastSavedNotice] = useState<string | null>(null);
  const [transitionModal, setTransitionModal] = useState<{
    finishedStep: RelayStep;
    nextStep: RelayStep | null;
    savedSec: number;
  } | null>(null);

  // 코스 편집 모달 상태
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<RelayCourse | null>(null);

  // 서버에 저장하지 못했을 때 보여줄 안내
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  /** 바뀐 코스를 기기에 저장하고 서버에도 올린다. 지운 코스는 deletedIds 로 알려준다. */
  async function persist(next: RelayCourse[], deletedIds: string[] = []) {
    try {
      await saveRelayCourses(userId, next, deletedIds);
    } catch (e) {
      setSyncMessage(DEVICE_SAVE_FAILED);
      reportError('study-relay', e);
      return;
    }
    setSyncMessage(syncErrorMessage(await syncRelayCourses(userId)));
  }

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? courses[0] ?? null,
    [courses, selectedCourseId],
  );
  const currentStep = activeCourse?.steps[stepIndex] ?? null;
  const nextStep = activeCourse?.steps[stepIndex + 1] ?? null;

  const endAtRef = useRef<number | null>(null);
  const activeCourseRef = useRef(activeCourse);
  const stepIndexRef = useRef(stepIndex);
  const userIdRef = useRef(userId);
  const activeStudy = studyTimer.running && !studyTimer.running.leftAt ? studyTimer.running : null;
  const activeStudyRef = useRef(activeStudy);

  useEffect(() => {
    activeCourseRef.current = activeCourse;
    stepIndexRef.current = stepIndex;
    userIdRef.current = userId;
    activeStudyRef.current = activeStudy;
  }, [activeCourse, stepIndex, userId, activeStudy]);

  // 저장된 릴레이 코스 로드
  useEffect(() => {
    let alive = true;
    loadRelayCourses(userId, subjects).then(({ courses: loaded, error }) => {
      if (!alive) return;
      setSyncMessage(syncErrorMessage(error));
      setCourses(loaded);
      setSelectedCourseId((prev) =>
        prev && loaded.some((c) => c.id === prev) ? prev : (loaded[0]?.id ?? null),
      );
      if (loaded[0]?.steps[0]) {
        setStepIndex(0);
        setRemaining(loaded[0].steps[0].durationMin * 60);
      }
    });
    return () => {
      alive = false;
    };
    // subjects가 처음 채워질 때 기본 코스에 반영되도록 userId와 길이를 감시
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const [overlayOpacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!transitionModal) {
      overlayOpacity.setValue(0);
      return;
    }
    Animated.timing(overlayOpacity, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [transitionModal, overlayOpacity]);

  function startStudyForStep(step: RelayStep) {
    const uid = userIdRef.current;
    if (!uid || step.kind !== 'study') return;
    const current = activeStudyRef.current;
    if (current && (current.mode ?? 'normal') === 'relay' && current.pausedAt) {
      resumeStudy().catch(() => {});
      return;
    }
    const subj = step.subjectId
      ? { id: step.subjectId, name: step.label, color: step.subjectColor ?? '#4C6EF5' }
      : { id: step.id, name: step.label, color: step.subjectColor ?? '#4C6EF5' };
    startStudy(uid, subj, 'relay').catch(() => {});
  }

  async function finishCurrentStep(autoTriggered: boolean) {
    const course = activeCourseRef.current;
    const idx = stepIndexRef.current;
    if (!course) return;
    const finished = course.steps[idx];
    if (!finished) return;

    setRunning(false);
    let savedSec = 0;
    if (finished.kind === 'study') {
      const current = activeStudyRef.current;
      if (current && (current.mode ?? 'normal') === 'relay') {
        savedSec = await stopStudy().catch(() => 0);
        if (savedSec > 0) {
          setLastSavedNotice(`${finished.label} ${formatDuration(savedSec)} 기록 저장됨`);
        }
      }
    }

    const upcoming = course.steps[idx + 1] ?? null;
    if (autoTriggered && course.autoAdvance && upcoming) {
      const nextIdx = idx + 1;
      setStepIndex(nextIdx);
      setRemaining(upcoming.durationMin * 60);
      if (upcoming.kind === 'study') {
        startStudyForStep(upcoming);
      }
      setRunning(true);
      return;
    }

    if (!upcoming) {
      setCompletedAll(true);
    }
    setTransitionModal({
      finishedStep: finished,
      nextStep: upcoming,
      savedSec,
    });
  }

  // 카운트다운 인터벌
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
        setRemaining(0);
        finishCurrentStep(true).catch(() => {});
      } else {
        setRemaining(left);
      }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  function selectCourse(course: RelayCourse) {
    if (running) {
      setRunning(false);
      if (activeStudy && (activeStudy.mode ?? 'normal') === 'relay') {
        pauseStudy().catch(() => {});
      }
    }
    setSelectedCourseId(course.id);
    setStepIndex(0);
    setCompletedAll(false);
    setTransitionModal(null);
    setRemaining((course.steps[0]?.durationMin ?? 50) * 60);
  }

  function toggleRun() {
    if (!currentStep) return;
    if (running) {
      vibrateTimer('stop');
      setRunning(false);
      if (currentStep.kind === 'study' && activeStudy && (activeStudy.mode ?? 'normal') === 'relay') {
        pauseStudy().catch(() => {});
      }
    } else {
      vibrateTimer('start');
      setCompletedAll(false);
      if (currentStep.kind === 'study') {
        startStudyForStep(currentStep);
      }
      setRunning(true);
    }
  }

  function extendFiveMin() {
    setRemaining((prev) => {
      const next = prev + 5 * 60;
      if (running && endAtRef.current) {
        endAtRef.current += 5 * 60 * 1000;
      }
      return next;
    });
  }

  function resetRelay() {
    vibrateTimer('stop');
    setRunning(false);
    if (activeStudy && (activeStudy.mode ?? 'normal') === 'relay') {
      stopStudy().catch(() => {});
    }
    setStepIndex(0);
    setCompletedAll(false);
    setTransitionModal(null);
    setRemaining((activeCourse?.steps[0]?.durationMin ?? 50) * 60);
  }

  function proceedFromTransition() {
    if (!transitionModal) return;
    const upcoming = transitionModal.nextStep;
    setTransitionModal(null);
    if (!upcoming) {
      resetRelay();
      return;
    }
    const nextIdx = stepIndex + 1;
    setStepIndex(nextIdx);
    setRemaining(upcoming.durationMin * 60);
    if (upcoming.kind === 'study') {
      startStudyForStep(upcoming);
    }
    setRunning(true);
  }

  function openNewCourseEditor() {
    const first = subjects[0] ?? null;
    const second = subjects[1] ?? first;
    const draft: RelayCourse = {
      id: createRelayId(),
      name: `나만의 릴레이 ${courses.length + 1}`,
      autoAdvance: false,
      updatedAt: new Date().toISOString(),
      steps: [
        {
          id: createRelayId(),
          kind: 'study',
          label: first?.name ?? '1교시 과목',
          subjectId: first?.id ?? null,
          subjectColor: first ? tagColorValue(first.color, scheme) : '#4C6EF5',
          durationMin: 50,
        },
        {
          id: createRelayId(),
          kind: 'break',
          label: '쉬는 시간',
          subjectId: null,
          subjectColor: null,
          durationMin: 10,
        },
        {
          id: createRelayId(),
          kind: 'study',
          label: second?.name ?? '2교시 과목',
          subjectId: second?.id ?? null,
          subjectColor: second ? tagColorValue(second.color, scheme) : '#0CA678',
          durationMin: 50,
        },
      ],
    };
    setEditingCourse(draft);
    setEditorOpen(true);
  }

  function openEditCurrentCourse() {
    if (!activeCourse) return;
    setEditingCourse({
      ...activeCourse,
      steps: activeCourse.steps.map((s) => ({ ...s })),
    });
    setEditorOpen(true);
  }

  async function saveEditedCourse(draft: RelayCourse) {
    const cleanedName = draft.name.trim().slice(0, 40) || '릴레이 코스';
    if (draft.steps.length === 0) return;
    const updated: RelayCourse = {
      ...draft,
      name: cleanedName,
      updatedAt: new Date().toISOString(),
    };
    const exists = courses.some((c) => c.id === updated.id);
    const nextList = exists
      ? courses.map((c) => (c.id === updated.id ? updated : c))
      : [updated, ...courses];
    setCourses(nextList);
    setSelectedCourseId(updated.id);
    setStepIndex(0);
    setRunning(false);
    setCompletedAll(false);
    setRemaining(updated.steps[0].durationMin * 60);
    setEditorOpen(false);
    setEditingCourse(null);
    await persist(nextList);
  }

  async function handleDeleteCourse(courseId: string) {
    if (courses.length <= 1) return;
    const ok = await confirm({
      title: '릴레이 코스 삭제',
      message: '이 릴레이 코스를 삭제할까요?',
      confirmLabel: '삭제',
    });
    if (!ok) return;
    const nextList = courses.filter((c) => c.id !== courseId);
    setCourses(nextList);
    const fallback = nextList[0];
    setSelectedCourseId(fallback?.id ?? null);
    setStepIndex(0);
    setRunning(false);
    setRemaining((fallback?.steps[0]?.durationMin ?? 50) * 60);
    setEditorOpen(false);
    setEditingCourse(null);
    await persist(nextList, [courseId]);
  }

  const totalStepSec = (currentStep?.durationMin ?? 1) * 60;
  const ratio = totalStepSec > 0 ? Math.min(1, Math.max(0, 1 - remaining / totalStepSec)) : 0;
  const stepAccent =
    currentStep?.kind === 'break'
      ? theme.success
      : currentStep?.subjectColor || theme.tint;
  const otherTimerRunning = Boolean(activeStudy && (activeStudy.mode ?? 'normal') !== 'relay');

  return (
    <>
      <Card>
        <SyncNotice message={syncMessage} onRetry={() => persist(courses)} />
        <View style={styles.headerRow}>
          <View style={styles.titleRow}>
            <Repeat size={16} color={stepAccent} strokeWidth={2} />
            <ThemedText type="smallBold">과목 릴레이</ThemedText>
            {activeCourse ? (
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                총 {totalRelayMinutes(activeCourse.steps)}분
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.headerActions}>
            {activeCourse ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="현재 릴레이 코스 편집"
                onPress={openEditCurrentCourse}
                style={[
                  styles.miniBtn,
                  glassPill,
                  {
                    backgroundColor: glassPill?.backgroundColor ?? theme.backgroundSelected,
                    borderColor: glassPill?.borderColor ?? 'transparent',
                  },
                ]}>
                <Edit3 size={12} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText type="smallBold" style={{ fontSize: 11, color: theme.textSecondary }}>
                  코스 편집
                </ThemedText>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="새 릴레이 코스 만들기"
              onPress={openNewCourseEditor}
              style={[
                styles.miniBtn,
                {
                  backgroundColor: theme.tintSoft,
                  borderColor: theme.tint,
                },
              ]}>
              <Plus size={12} color={theme.tint} strokeWidth={2.2} />
              <ThemedText type="smallBold" style={{ fontSize: 11, color: theme.tint }}>
                새 코스
              </ThemedText>
            </Pressable>
          </View>
        </View>

        {/* 저장된 릴레이 코스 선택 */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.courseChipRow}>
          {courses.map((course) => {
            const active = course.id === activeCourse?.id;
            return (
              <Pressable
                key={course.id}
                onPress={() => selectCourse(course)}
                style={[
                  styles.courseChip,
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
                  style={{
                    fontSize: 12,
                    color: active ? theme.tint : theme.textSecondary,
                  }}>
                  {course.name}
                </ThemedText>
                <ThemedText
                  type="small"
                  style={{
                    fontSize: 10,
                    color: active ? theme.tint : theme.textSecondary,
                  }}>
                  {course.steps.filter((s) => s.kind === 'study').length}과목 ·{' '}
                  {totalRelayMinutes(course.steps)}분
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* 현재 진행 중인 단계 + 타이머 */}
        {currentStep ? (
          <>
            <View
              style={[
                styles.nowBox,
                glassCard,
                {
                  backgroundColor: glassCard?.backgroundColor ?? theme.background,
                  borderColor: glassCard?.borderColor ?? theme.border,
                },
              ]}>
              <View style={styles.nowTop}>
                <View style={styles.nowLabelWrap}>
                  {currentStep.kind === 'study' ? (
                    <BookOpen size={14} color={stepAccent} strokeWidth={2.2} />
                  ) : (
                    <Coffee size={14} color={stepAccent} strokeWidth={2.2} />
                  )}
                  <ThemedText type="smallBold" style={{ color: stepAccent }}>
                    {stepIndex + 1} / {activeCourse?.steps.length ?? 1} · {currentStep.label}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                    ({currentStep.kind === 'study' ? '집중' : '휴식'} {currentStep.durationMin}분)
                  </ThemedText>
                </View>

                {nextStep ? (
                  <View style={styles.nextPill}>
                    <ArrowRight size={11} color={theme.textSecondary} strokeWidth={2} />
                    <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                      다음: {nextStep.label} {nextStep.durationMin}분
                    </ThemedText>
                  </View>
                ) : (
                  <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                    마지막 구간
                  </ThemedText>
                )}
              </View>

              <View style={styles.timerRow}>
                <ThemedText style={[styles.timerDigits, { color: theme.text }]}>
                  {formatMmSs(remaining)}
                </ThemedText>

                <View style={styles.controls}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={!running && otherTimerRunning}
                    onPress={toggleRun}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      {
                        backgroundColor: stepAccent,
                        opacity: !running && otherTimerRunning ? 0.4 : pressed ? 0.8 : 1,
                      },
                    ]}>
                    {running ? (
                      <Pause size={15} color="#FFFFFF" strokeWidth={2.2} />
                    ) : (
                      <Play size={15} color="#FFFFFF" strokeWidth={2.2} />
                    )}
                    <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
                      {running ? '일시정지' : completedAll ? '다시 시작' : '릴레이 시작'}
                    </ThemedText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="5분 연장"
                    onPress={extendFiveMin}
                    style={[styles.iconTextBtn, { backgroundColor: theme.backgroundSelected }]}>
                    <ThemedText type="smallBold" style={{ fontSize: 11 }}>
                      +5분
                    </ThemedText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="다음 단계로 건너뛰기"
                    onPress={() => finishCurrentStep(false)}
                    style={[styles.iconBtn, { backgroundColor: theme.backgroundSelected }]}>
                    <SkipForward size={15} color={theme.text} strokeWidth={2} />
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="릴레이 초기화"
                    onPress={resetRelay}
                    style={[styles.iconBtn, { backgroundColor: theme.backgroundSelected }]}>
                    <RotateCcw size={14} color={theme.text} strokeWidth={2} />
                  </Pressable>
                </View>
              </View>

              <ProgressBar ratio={ratio} color={stepAccent} />
            </View>

            {/* 전체 릴레이 타임라인 미리보기 */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.timelineRow}>
              {(activeCourse?.steps ?? []).map((step, idx) => {
                const isDone = idx < stepIndex || completedAll;
                const isCurrent = idx === stepIndex && !completedAll;
                const dotColor =
                  step.kind === 'break'
                    ? theme.success
                    : step.subjectColor || theme.tint;
                return (
                  <Pressable
                    key={step.id}
                    onPress={() => {
                      if (running) return;
                      setStepIndex(idx);
                      setCompletedAll(false);
                      setRemaining(step.durationMin * 60);
                    }}
                    style={[
                      styles.timelinePill,
                      {
                        backgroundColor: isCurrent
                          ? theme.tintSoft
                          : theme.backgroundSelected,
                        borderColor: isCurrent ? dotColor : 'transparent',
                        opacity: isDone ? 0.55 : 1,
                      },
                    ]}>
                    <View style={[styles.dot, { backgroundColor: dotColor }]} />
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 11,
                        color: isCurrent ? theme.text : theme.textSecondary,
                      }}>
                      {step.label}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 10 }}>
                      {step.durationMin}분
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {lastSavedNotice ? (
              <ThemedText type="small" style={{ color: theme.success, fontSize: 11 }}>
                ✓ {lastSavedNotice}
              </ThemedText>
            ) : (
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                각 과목 구간이 끝나면 공부 기록이 자동 저장되고 쉬는 시간 → 다음 과목으로 이어져요.
              </ThemedText>
            )}
          </>
        ) : null}
      </Card>

      {/* 단계 전환 전체 화면 오버레이 */}
      <Modal
        visible={transitionModal !== null}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={proceedFromTransition}>
        <Animated.View
          style={[
            styles.overlayRoot,
            {
              backgroundColor:
                transitionModal?.nextStep?.kind === 'break'
                  ? '#0B6E4F'
                  : transitionModal?.nextStep === null
                    ? '#2B2D42'
                    : '#183A63',
              opacity: overlayOpacity,
            },
          ]}>
          <Pressable onPress={proceedFromTransition} style={styles.overlayTouch}>
            <View style={styles.overlayRing}>
              {transitionModal?.nextStep === null ? (
                <CheckCircle2 size={44} color="#FFFFFF" strokeWidth={1.8} />
              ) : transitionModal?.nextStep?.kind === 'break' ? (
                <Coffee size={44} color="#FFFFFF" strokeWidth={1.8} />
              ) : (
                <BookOpen size={44} color="#FFFFFF" strokeWidth={1.8} />
              )}
            </View>

            <ThemedText style={styles.overlayTitle}>
              {transitionModal?.nextStep === null
                ? '릴레이 완주!'
                : transitionModal?.nextStep?.kind === 'break'
                  ? '잠시 쉬어갈 시간이에요'
                  : `다음 과목: ${transitionModal?.nextStep?.label}`}
            </ThemedText>

            <ThemedText style={styles.overlaySub}>
              {transitionModal?.nextStep === null
                ? `${activeCourse?.name ?? '코스'}의 모든 구간을 마쳤어요`
                : `${transitionModal?.finishedStep.label} 완료 · 다음 ${transitionModal?.nextStep?.durationMin}분`}
            </ThemedText>

            {(transitionModal?.savedSec ?? 0) > 0 ? (
              <View style={styles.overlayBadge}>
                <ThemedText type="smallBold" style={{ color: '#FFFFFF' }}>
                  {transitionModal?.finishedStep.label} · {formatDuration(transitionModal?.savedSec ?? 0)} 자동 저장됨
                </ThemedText>
              </View>
            ) : null}

            <ThemedText type="small" style={styles.overlayHint}>
              {transitionModal?.nextStep === null
                ? '화면을 터치하면 릴레이를 초기화해요'
                : '화면을 터치하면 다음 구간을 바로 시작해요'}
            </ThemedText>
          </Pressable>
        </Animated.View>
      </Modal>

      {/* 릴레이 코스 커스터마이징 모달 */}
      {editorOpen && editingCourse ? (
        <RelayCourseEditorModal
          course={editingCourse}
          subjects={subjects}
          canDelete={courses.length > 1 && courses.some((c) => c.id === editingCourse.id)}
          glassInput={glassInput}
          onClose={() => {
            setEditorOpen(false);
            setEditingCourse(null);
          }}
          onSave={saveEditedCourse}
          onDelete={() => handleDeleteCourse(editingCourse.id)}
        />
      ) : null}
    </>
  );
}

function RelayCourseEditorModal({
  course,
  subjects,
  canDelete,
  glassInput,
  onClose,
  onSave,
  onDelete,
}: {
  course: RelayCourse;
  subjects: readonly StudySubject[];
  canDelete: boolean;
  glassInput: ReturnType<typeof getGlassSurfaceStyle> | null;
  onClose: () => void;
  onSave: (draft: RelayCourse) => void;
  onDelete: () => void;
}) {
  const theme = useTheme();
  const { resolvedScheme } = useThemeMode();
  const scheme = useColorScheme();
  const isDark = resolvedScheme === 'dark';
  const onThumbColor = isDark ? '#FFFFFF' : '#111114';
  const offThumbColor = isDark ? '#A1A1AA' : '#FFFFFF';
  const onTrackColor = isDark ? '#52525B' : '#C8C8D2';
  const webSwitchProps =
    Platform.OS === 'web'
      ? ({ activeThumbColor: onThumbColor } as Record<string, string>)
      : {};
  const [name, setName] = useState(course.name);
  const [autoAdvance, setAutoAdvance] = useState(course.autoAdvance);
  const [steps, setSteps] = useState<RelayStep[]>(course.steps);

  function addStudyStep(subject?: StudySubject) {
    setSteps((prev) => [
      ...prev,
      {
        id: createRelayId(),
        kind: 'study',
        label: subject?.name ?? `과목 ${prev.filter((s) => s.kind === 'study').length + 1}`,
        subjectId: subject?.id ?? null,
        subjectColor: subject ? tagColorValue(subject.color, scheme) : '#4C6EF5',
        durationMin: 50,
      },
    ]);
  }

  function addBreakStep() {
    setSteps((prev) => [
      ...prev,
      {
        id: createRelayId(),
        kind: 'break',
        label: '쉬는 시간',
        subjectId: null,
        subjectColor: null,
        durationMin: 10,
      },
    ]);
  }

  function autoInsertBreaks() {
    setSteps((prev) => {
      const next: RelayStep[] = [];
      for (let i = 0; i < prev.length; i++) {
        next.push(prev[i]);
        const cur = prev[i];
        const after = prev[i + 1];
        if (cur.kind === 'study' && after && after.kind === 'study') {
          next.push({
            id: createRelayId(),
            kind: 'break',
            label: '쉬는 시간',
            subjectId: null,
            subjectColor: null,
            durationMin: 10,
          });
        }
      }
      return next;
    });
  }

  function updateStep(id: string, patch: Partial<RelayStep>) {
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  function moveStep(idx: number, delta: -1 | 1) {
    setSteps((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  function removeStep(id: string) {
    setSteps((prev) => prev.filter((s) => s.id !== id));
  }

  return (
    <ThemedModal visible onClose={onClose} maxWidth={540} cardStyle={{ padding: 0, gap: 0 }}>
      <View style={styles.modalHeader}>
        <ModalHeader title="릴레이 코스 커스터마이징" onClose={onClose} />
      </View>

      <ScrollView
        style={styles.modalScroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.modalBody}>
            <View style={styles.field}>
              <ThemedText type="smallBold">코스 이름</ThemedText>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="예: 중간고사 3과목 릴레이"
                placeholderTextColor={theme.textSecondary}
                maxLength={40}
                style={[
                  styles.textInput,
                  glassInput,
                  {
                    color: theme.text,
                    borderColor: theme.border,
                    backgroundColor: theme.backgroundSelected,
                  },
                ]}
              />
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <ThemedText type="smallBold">구간 종료 시 자동 전환</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                  끄면 전환 화면에서 터치 후 다음 과목/휴식을 시작해요
                </ThemedText>
              </View>
              <Switch
                accessibilityLabel="구간 종료 시 자동 전환"
                value={autoAdvance}
                onValueChange={setAutoAdvance}
                trackColor={{ true: onTrackColor, false: theme.border }}
                thumbColor={autoAdvance ? onThumbColor : offThumbColor}
                ios_backgroundColor={theme.border}
                {...webSwitchProps}
              />
            </View>

            {/* 요약 배지 */}
            <View style={[styles.summaryBar, { backgroundColor: theme.backgroundSelected }]}>
              <ThemedText type="smallBold" style={{ fontSize: 12 }}>
                총 {totalRelayMinutes(steps)}분
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                공부 {totalStudyMinutes(steps)}분 · 휴식 {totalBreakMinutes(steps)}분 · {steps.length}구간
              </ThemedText>
            </View>

            {/* 구간 리스트 */}
            <View style={styles.stepsList}>
              {steps.map((step, idx) => {
                const isStudy = step.kind === 'study';
                const quickMins = isStudy ? QUICK_STUDY_MINS : QUICK_BREAK_MINS;
                return (
                  <View
                    key={step.id}
                    style={[
                      styles.stepCard,
                      { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
                    ]}>
                    <View style={styles.stepCardTop}>
                      <View style={styles.stepBadge}>
                        {isStudy ? (
                          <BookOpen size={13} color={step.subjectColor || theme.tint} />
                        ) : (
                          <Coffee size={13} color={theme.success} />
                        )}
                        <ThemedText type="smallBold" style={{ fontSize: 12 }}>
                          {idx + 1}. {isStudy ? '과목' : '쉬는 시간'}
                        </ThemedText>
                      </View>
                      <View style={styles.stepMoveRow}>
                        <Pressable
                          disabled={idx === 0}
                          onPress={() => moveStep(idx, -1)}
                          style={{ opacity: idx === 0 ? 0.3 : 1, padding: 4 }}>
                          <ChevronUp size={15} color={theme.textSecondary} />
                        </Pressable>
                        <Pressable
                          disabled={idx === steps.length - 1}
                          onPress={() => moveStep(idx, 1)}
                          style={{ opacity: idx === steps.length - 1 ? 0.3 : 1, padding: 4 }}>
                          <ChevronDown size={15} color={theme.textSecondary} />
                        </Pressable>
                        <Pressable onPress={() => removeStep(step.id)} style={{ padding: 4 }}>
                          <Trash2 size={14} color={theme.danger} />
                        </Pressable>
                      </View>
                    </View>

                    {/* 과목명/라벨 입력 */}
                    <TextInput
                      value={step.label}
                      onChangeText={(txt) => updateStep(step.id, { label: txt })}
                      placeholder={isStudy ? '과목 이름 입력' : '휴식 이름 (예: 스트레칭)'}
                      placeholderTextColor={theme.textSecondary}
                      maxLength={40}
                      style={[
                        styles.stepNameInput,
                        {
                          color: theme.text,
                          borderColor: theme.border,
                          backgroundColor: theme.backgroundElement,
                        },
                      ]}
                    />

                    {/* 등록된 과목 빠른 선택 */}
                    {isStudy && subjects.length > 0 ? (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.subjectPickRow}>
                        {subjects.map((subj) => {
                          const picked = step.subjectId === subj.id;
                          const color = tagColorValue(subj.color, scheme);
                          return (
                            <Pressable
                              key={subj.id}
                              onPress={() =>
                                updateStep(step.id, {
                                  label: subj.name,
                                  subjectId: subj.id,
                                  subjectColor: color,
                                })
                              }
                              style={[
                                styles.subjChip,
                                {
                                  backgroundColor: picked
                                    ? theme.tintSoft
                                    : theme.backgroundSelected,
                                  borderColor: picked ? color : 'transparent',
                                },
                              ]}>
                              <View style={[styles.dot, { backgroundColor: color }]} />
                              <ThemedText type="small" style={{ fontSize: 11 }}>
                                {subj.name}
                              </ThemedText>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    ) : null}

                    {/* 시간 커스터마이징 */}
                    <View style={styles.durationRow}>
                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() =>
                            updateStep(step.id, {
                              durationMin: clampRelayMinutes(step.durationMin - 5, step.kind),
                            })
                          }
                          style={[styles.stepBtn, { backgroundColor: theme.backgroundSelected }]}>
                          <Minus size={13} color={theme.text} />
                        </Pressable>
                        <TextInput
                          value={String(step.durationMin)}
                          onChangeText={(txt) => {
                            const digits = txt.replace(/[^\d]/g, '');
                            if (!digits) return;
                            updateStep(step.id, {
                              durationMin: clampRelayMinutes(Number(digits), step.kind),
                            });
                          }}
                          keyboardType="numeric"
                          maxLength={3}
                          style={[
                            styles.minInput,
                            {
                              color: theme.text,
                              borderColor: theme.border,
                              backgroundColor: theme.backgroundElement,
                            },
                          ]}
                        />
                        <ThemedText type="small" themeColor="textSecondary">
                          분
                        </ThemedText>
                        <Pressable
                          onPress={() =>
                            updateStep(step.id, {
                              durationMin: clampRelayMinutes(step.durationMin + 5, step.kind),
                            })
                          }
                          style={[styles.stepBtn, { backgroundColor: theme.backgroundSelected }]}>
                          <Plus size={13} color={theme.text} />
                        </Pressable>
                      </View>

                      <View style={styles.quickMinRow}>
                        {quickMins.map((m) => (
                          <Pressable
                            key={m}
                            onPress={() => updateStep(step.id, { durationMin: m })}
                            style={[
                              styles.quickChip,
                              {
                                backgroundColor:
                                  step.durationMin === m
                                    ? theme.tintSoft
                                    : theme.backgroundSelected,
                              },
                            ]}>
                            <ThemedText
                              type="smallBold"
                              style={{
                                fontSize: 10,
                                color: step.durationMin === m ? theme.tint : theme.textSecondary,
                              }}>
                              {m}분
                            </ThemedText>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* 단계 추가 버튼들 */}
            <View style={styles.addRow}>
              <Button
                label="과목 추가"
                size="small"
                variant="secondary"
                icon={(c) => <BookOpen size={13} color={c} />}
                onPress={() => addStudyStep()}
              />
              <Button
                label="쉬는 시간 추가"
                size="small"
                variant="secondary"
                icon={(c) => <Coffee size={13} color={c} />}
                onPress={addBreakStep}
              />
              <Button
                label="사이 휴식 자동삽입"
                size="small"
                variant="secondary"
                icon={(c) => <Sparkles size={13} color={c} />}
                onPress={autoInsertBreaks}
              />
            </View>
          </ScrollView>

          <View style={[styles.modalFooter, { borderTopColor: theme.border }]}>
            {canDelete ? (
              <Button label="삭제" size="small" variant="danger" onPress={onDelete} />
            ) : (
              <View />
            )}
            <View style={{ flexDirection: 'row', gap: Spacing.two }}>
              <Button label="취소" size="small" variant="secondary" onPress={onClose} />
              <Button
                label="코스 저장"
                size="small"
                disabled={steps.length === 0}
                onPress={() =>
                  onSave({
                    ...course,
                    name,
                    autoAdvance,
                    steps,
                  })
                }
              />
        </View>
      </View>
    </ThemedModal>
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  courseChipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  courseChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 2,
  },
  nowBox: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  nowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  nowLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  timerDigits: {
    fontSize: 34,
    lineHeight: 40,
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
    justifyContent: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: Radius.medium,
  },
  iconTextBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  timelinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  overlayRoot: {
    flex: 1,
  },
  overlayTouch: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.five,
    gap: Spacing.three,
  },
  overlayRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlayTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  overlaySub: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.88)',
    textAlign: 'center',
  },
  overlayBadge: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  overlayHint: {
    marginTop: Spacing.three,
    color: 'rgba(255,255,255,0.75)',
  },
  modalHeader: {
    paddingHorizontal: MODAL_PADDING,
    paddingTop: MODAL_PADDING,
    paddingBottom: Spacing.three,
  },
  modalScroll: {
    flexShrink: 1,
  },
  modalBody: {
    paddingHorizontal: MODAL_PADDING,
    paddingBottom: MODAL_PADDING,
    gap: Spacing.three,
  },
  field: {
    gap: 6,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.medium,
  },
  stepsList: {
    gap: Spacing.two,
  },
  stepCard: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  stepCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepMoveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  stepNameInput: {
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
  },
  subjectPickRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  subjChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
  },
  minInput: {
    width: 48,
    textAlign: 'center',
    borderWidth: 1,
    borderRadius: Radius.small,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '600',
  },
  quickMinRow: {
    flexDirection: 'row',
    gap: 4,
    flexWrap: 'wrap',
  },
  quickChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.small,
  },
  addRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.three,
    borderTopWidth: 1,
  },
});
