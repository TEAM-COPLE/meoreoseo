import {
  BookOpen,
  Pause,
  Plane,
  Play,
  Plus,
  Rocket,
  Trophy,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/screen";
import { Segmented } from "@/components/ui/segmented";
import { Radius, Spacing } from "@/constants/theme";
import {
  useAddStudySubjects,
  useDeleteStudySession,
  useStudySessions,
  useStudySubjects,
} from "@/hooks/use-study";
import { useColorScheme, useTheme } from "@/hooks/use-theme";
import { useTodayISO } from "@/hooks/use-today";
import { useAuth } from "@/lib/auth";
import { confirm, errorMessage } from "@/lib/format";
import {
  formatClock,
  formatDuration,
  SAMPLE_SUBJECTS,
  splitByDay,
  sumSeconds,
  totalsBySubject,
  type StudyProfile,
  type StudySubject,
} from "@/lib/study";
import {
  cancelStudy,
  clearStudyNotice,
  resumeStudy,
  runningSeconds,
  setPauseOnLeave,
  startStudy,
  stopStudy,
  useStudyTimer,
} from "@/lib/study-timer";
import { tagColorValue } from "@/lib/tags";
import { useTimerVibration, vibrateTimer } from "@/lib/timer-haptics";

import { ProgressBar, SubjectDot, useNow } from "./common";
import { PomodoroCard } from "./pomodoro-card";
import { StudyRelayCard } from "./relay-card";
import { openFlightTimerModal, openSpaceTimerModal } from "./study-modal-host";
import { StudySubjectForm } from "./subject-form";

const LEAVE_OPTIONS = [
  { value: "on", label: "멈추기" },
  { value: "off", label: "계속 재기" },
] as const;

const VIBRATION_OPTIONS = [
  { value: "on", label: "켜기" },
  { value: "off", label: "끄기" },
] as const;

function timeOfDay(iso: string): string {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/**
 * 공부 탭의 "타이머" 부분.
 * 과목을 고르고 시작/멈춤을 누르면 오늘 공부 시간이 쌓인다.
 */
export function StudyTimerPanel({
  profile,
  initialSubjectId = null,
}: {
  profile: StudyProfile | null | undefined;
  initialSubjectId?: string | null;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === "web" && width >= 960;
  const { userId } = useAuth();
  const timer = useStudyTimer();
  const today = useTodayISO();
  const sessions = useStudySessions(today, today);
  const subjects = useStudySubjects();
  const addSamples = useAddStudySubjects();
  const removeSession = useDeleteStudySession();
  const [selectedId, setSelectedId] = useState<string | null>(initialSubjectId);
  const [editing, setEditing] = useState<StudySubject | "new" | null>(null);
  const [vibrationOn, setVibrationOn] = useTimerVibration();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const running = timer.running && !timer.running.leftAt ? timer.running : null;
  const runningMode = running ? (running.mode ?? "normal") : null;
  const isFlightRunning = runningMode === "flight";
  const isSpaceRunning = runningMode === "space";
  const isNormalLocked = isFlightRunning || isSpaceRunning;
  const isPaused = Boolean(running?.pausedAt);
  const now = useNow(running !== null && !isPaused);
  const subjectList = subjects.data ?? [];
  const subjectById = useMemo(
    () =>
      new Map((subjects.data ?? []).map((subject) => [subject.id, subject])),
    [subjects.data],
  );

  // 지금 도는 타이머 중 "오늘"에 해당하는 부분만 오늘 합계에 더한다(자정을 넘긴 경우).
  const runningEndMs = running?.pausedAt ?? now;
  const runningToday = running
    ? splitByDay(running.startedAt, runningEndMs)
        .filter((part) => part.date === today)
        .reduce(
          (total, part) => total + Math.floor((part.end - part.start) / 1000),
          0,
        )
    : 0;
  const savedToday = sumSeconds(sessions.data ?? []);
  const todayTotal = savedToday + runningToday;
  const goalSeconds = (profile?.daily_goal_minutes ?? 180) * 60;
  const goalRatio = todayTotal / goalSeconds;

  // 고른 과목: 타이머가 돌면 그 과목, 아니면 사용자가 직접 선택한 과목 (미선택 시 시작 불가)
  const activeSubjectId = running
    ? running.subjectId
    : selectedId && subjectById.has(selectedId)
      ? selectedId
      : null;
  const activeSubject = activeSubjectId
    ? (subjectById.get(activeSubjectId) ?? null)
    : null;
  const needsSubject = !running && !activeSubject;
  const isFlightDisabled =
    !timer.loaded || needsSubject || (running !== null && !isFlightRunning);
  const isSpaceDisabled =
    !timer.loaded || needsSubject || (running !== null && !isSpaceRunning);

  async function toggleTimer() {
    if (!userId || busy || isNormalLocked) return;
    if (!running && !activeSubject) {
      setError("과목을 먼저 선택해 주세요.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (running && isPaused) {
        vibrateTimer("start");
        await resumeStudy();
      } else if (running) {
        vibrateTimer("stop");
        const seconds = await stopStudy();
        if (seconds === 0) setError("5초보다 짧은 기록은 남기지 않아요.");
      } else if (activeSubject) {
        vibrateTimer("start");
        await startStudy(userId, {
          id: activeSubject.id,
          name: activeSubject.name,
          color: tagColorValue(activeSubject.color, scheme),
        });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function savePausedTimer() {
    if (!running || busy) return;
    setBusy(true);
    setError(null);
    try {
      const seconds = await stopStudy();
      if (seconds === 0) setError("5초보다 짧은 기록은 남기지 않아요.");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function discardPausedTimer() {
    if (!running || busy) return;
    setBusy(true);
    setError(null);
    try {
      await cancelStudy();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function pickSubject(subject: StudySubject) {
    setSelectedId(subject.id);
    // 타이머가 도는 중에 다른 과목을 누르면, 지금까지를 기록하고 새 과목으로 이어서 잰다.
    if (running && userId && running.subjectId !== subject.id) {
      setBusy(true);
      setError(null);
      try {
        await startStudy(userId, {
          id: subject.id,
          name: subject.name,
          color: tagColorValue(subject.color, scheme),
        });
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    }
  }

  async function deleteSession(id: string, label: string) {
    if (
      !(await confirm({
        title: "이 기록을 지울까요?",
        message: `${label} 기록을 지우면 되돌릴 수 없어요.`,
        confirmLabel: "삭제",
      }))
    ) {
      return;
    }
    removeSession.mutate(id);
  }

  const breakdown = totalsBySubject([
    ...(sessions.data ?? []),
    ...(running && runningToday > 0
      ? [{ subject_id: running.subjectId, seconds: runningToday }]
      : []),
  ]);

  const subjectColor = activeSubject
    ? tagColorValue(activeSubject.color, scheme)
    : running?.subjectColor || theme.tint;

  const lightUnassigned = scheme === "light" && needsSubject;
  const startBtnBg =
    running && !isPaused
      ? theme.backgroundSelected
      : lightUnassigned
        ? "#F8F9FB"
        : subjectColor;
  const startBtnBorder = lightUnassigned ? "#E2E5EC" : subjectColor;
  const startBtnFg =
    running && !isPaused
      ? subjectColor
      : lightUnassigned
        ? "#9AA0AE"
        : theme.onTint;

  return (
    <>
      {timer.notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="눌러서 안내를 닫아요"
          onPress={clearStudyNotice}
          style={[styles.notice, { backgroundColor: theme.tintSoft }]}
        >
          <ThemedText type="small" themeColor="tint" style={styles.flex}>
            {timer.notice}
          </ThemedText>
          <X size={15} color={theme.tint} strokeWidth={2.2} />
        </Pressable>
      ) : null}

      <View style={isWideWeb ? styles.webSplit : styles.stackCol}>
        <View style={isWideWeb ? styles.webLeftCol : styles.stackCol}>
          <Card>
            <View style={styles.center}>
          <ThemedText type="small" themeColor="textSecondary">
            오늘 공부한 시간
          </ThemedText>
          <ThemedText
            style={[styles.clock, { color: theme.text }]}
            accessibilityLabel={formatDuration(todayTotal)}
          >
            {formatClock(todayTotal)}
          </ThemedText>
          {running ? (
            <View style={styles.inlineRow}>
              <BookOpen size={14} color={subjectColor} strokeWidth={2} />
              <ThemedText type="small" style={{ color: subjectColor }}>
                {isPaused
                  ? `${running.subjectName ?? "공부"} 일시정지 · 이번 ${formatClock(runningSeconds(running, now))}`
                  : `${running.subjectName ?? "공부"} 중 · 이번 ${formatClock(runningSeconds(running, now))}`}
              </ThemedText>
            </View>
          ) : (
            <ThemedText
              type="small"
              themeColor={needsSubject ? "accentWarm" : "textSecondary"}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={styles.statusText}
            >
              {subjectList.length === 0
                ? isWideWeb
                  ? "오른쪽에서 과목을 추가하고 선택해 주세요"
                  : "아래에서 과목을 추가하고 선택해 주세요"
                : activeSubject
                  ? `${activeSubject.name} 과목으로 시작할 준비가 됐어요`
                  : isWideWeb
                    ? "오른쪽에서 공부할 과목을 선택해 주세요"
                    : "아래에서 공부할 과목을 선택해 주세요"}
            </ThemedText>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              isFlightRunning
                ? "비행 모드 작동 중"
                : isSpaceRunning
                  ? "우주선 모드 작동 중"
                  : needsSubject
                    ? "과목을 먼저 선택해 주세요"
                    : running
                      ? isPaused
                        ? "타이머 재개하기"
                        : "타이머 멈추기"
                      : "타이머 시작하기"
            }
            disabled={busy || !timer.loaded || isNormalLocked || needsSubject}
            onPress={toggleTimer}
            style={({ pressed }) => [
              styles.bigButton,
              {
                backgroundColor: startBtnBg,
                borderColor: startBtnBorder,
                opacity: lightUnassigned
                  ? 1
                  : busy || !timer.loaded || isNormalLocked || needsSubject
                    ? 0.45
                    : pressed
                      ? 0.85
                      : 1,
              },
            ]}
          >
            <View style={styles.bigButtonInner}>
              {running && !isPaused ? (
                <Pause
                  size={22}
                  color={subjectColor}
                  fill={subjectColor}
                  strokeWidth={2}
                />
              ) : (
                <Play
                  size={22}
                  color={startBtnFg}
                  fill={startBtnFg}
                  strokeWidth={2}
                />
              )}
              <ThemedText
                style={[
                  styles.bigButtonText,
                  {
                    color: startBtnFg,
                  },
                ]}
              >
                {isFlightRunning
                  ? "비행 중"
                  : isSpaceRunning
                    ? "탐사 중"
                    : running
                      ? isPaused
                        ? "재개"
                        : "멈춤"
                      : "시작"}
              </ThemedText>
            </View>
          </Pressable>

          {running && isPaused ? (
            <View style={styles.modeRow}>
              <Button
                label="기록"
                size="small"
                disabled={busy}
                onPress={savePausedTimer}
              />
              <Button
                label="취소"
                size="small"
                variant="secondary"
                disabled={busy}
                onPress={discardPausedTimer}
              />
            </View>
          ) : null}

          <View style={styles.modeRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="비행 타이머 열기"
              disabled={isFlightDisabled}
              onPress={() => openFlightTimerModal(activeSubjectId)}
              style={({ pressed }) => [
                styles.flightBtn,
                {
                  backgroundColor: isFlightRunning
                    ? theme.tintSoft
                    : theme.backgroundSelected,
                  borderColor: isFlightRunning ? theme.tint : theme.border,
                  opacity: isFlightDisabled ? 0.4 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Plane
                size={15}
                color={isFlightRunning ? theme.tint : theme.text}
                strokeWidth={1.9}
              />
              <ThemedText
                type="smallBold"
                numberOfLines={1}
                style={isFlightRunning ? { color: theme.tint } : undefined}
              >
                {isFlightRunning ? "비행 중 · 열기" : "비행 모드"}
              </ThemedText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="우주선 타이머 열기"
              disabled={isSpaceDisabled}
              onPress={() => openSpaceTimerModal(activeSubjectId)}
              style={({ pressed }) => [
                styles.flightBtn,
                {
                  backgroundColor: isSpaceRunning
                    ? theme.tintSoft
                    : theme.backgroundSelected,
                  borderColor: isSpaceRunning ? theme.tint : theme.border,
                  opacity: isSpaceDisabled ? 0.4 : pressed ? 0.75 : 1,
                },
              ]}
            >
              <Rocket
                size={15}
                color={isSpaceRunning ? theme.tint : theme.text}
                strokeWidth={1.9}
              />
              <ThemedText
                type="smallBold"
                numberOfLines={1}
                style={isSpaceRunning ? { color: theme.tint } : undefined}
              >
                {isSpaceRunning ? "탐사 중 · 열기" : "우주선 모드"}
              </ThemedText>
            </Pressable>
          </View>
        </View>

        <View style={styles.goalRow}>
          <ThemedText type="small" themeColor="textSecondary">
            목표 {formatDuration(goalSeconds)}
          </ThemedText>
          {goalRatio >= 1 ? (
            <View style={styles.inlineRow}>
              <Trophy size={14} color={theme.success} strokeWidth={2} />
              <ThemedText type="smallBold" themeColor="success">
                목표 달성!
              </ThemedText>
            </View>
          ) : (
            <ThemedText type="smallBold" themeColor="text">
              {`${Math.floor(goalRatio * 100)}%`}
            </ThemedText>
          )}
        </View>
        <ProgressBar ratio={goalRatio} />
        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
      </Card>
        </View>

        <View style={isWideWeb ? styles.webRightCol : styles.stackCol}>
          <Card>
            <View style={styles.headerRow}>
          <ThemedText type="smallBold">과목</ThemedText>
          <Button
            label="과목"
            icon={(color) => <Plus size={14} color={color} strokeWidth={2.3} />}
            size="small"
            variant="secondary"
            onPress={() => setEditing("new")}
          />
        </View>
        {subjects.data && subjectList.length === 0 ? (
          <View style={styles.gap}>
            <ThemedText type="small" themeColor="textSecondary">
              타이머를 시작하려면 먼저 과목을 추가해 주세요. 과목별로 공부
              시간이 따로 쌓여요.
            </ThemedText>
            <Button
              label={`예시 과목 넣기 (${SAMPLE_SUBJECTS.map((s) => s.name).join("·")})`}
              size="small"
              loading={addSamples.isPending}
              onPress={() =>
                addSamples.mutate(SAMPLE_SUBJECTS.map((s) => ({ ...s })))
              }
            />
          </View>
        ) : (
          <View style={styles.chips}>
            {subjectList.map((subject) => {
              const selected = subject.id === activeSubjectId;
              const color = tagColorValue(subject.color, scheme);
              return (
                <Pressable
                  key={subject.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${subject.name} 과목 고르기`}
                  accessibilityHint="길게 누르면 과목을 고치거나 지울 수 있어요"
                  accessibilityState={{ selected }}
                  onPress={() => pickSubject(subject)}
                  onLongPress={() => setEditing(subject)}
                  delayLongPress={350}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      borderColor: selected ? color : theme.border,
                      backgroundColor: selected
                        ? `${color}22`
                        : theme.backgroundElement,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <SubjectDot color={subject.color} />
                  <ThemedText type={selected ? "smallBold" : "small"}>
                    {subject.name}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        )}
        {subjectList.length > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            과목을 길게 누르면 이름·색을 바꾸거나 지울 수 있어요.
          </ThemedText>
        ) : null}
      </Card>

      <PomodoroCard
        subject={
          activeSubject
            ? {
                id: activeSubject.id,
                name: activeSubject.name,
                color: tagColorValue(activeSubject.color, scheme),
              }
            : null
        }
      />

      <StudyRelayCard subjects={subjectList} />

      {breakdown.length > 0 ? (
        <Card>
          <ThemedText type="smallBold">오늘 과목별</ThemedText>
          {breakdown.map(({ subjectId, seconds }) => {
            const subject = subjectById.get(subjectId) ?? null;
            const color = subject
              ? tagColorValue(subject.color, scheme)
              : theme.textSecondary;
            return (
              <View key={subjectId || "none"} style={styles.gapSmall}>
                <View style={styles.rowBetween}>
                  <View style={styles.rowCenter}>
                    <SubjectDot color={subject?.color ?? null} />
                    <ThemedText type="small">
                      {subject?.name ?? "과목 없음"}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallBold">
                    {formatDuration(seconds)}
                  </ThemedText>
                </View>
                <ProgressBar
                  ratio={todayTotal > 0 ? seconds / todayTotal : 0}
                  color={color}
                />
              </View>
            );
          })}
        </Card>
      ) : null}

      {(sessions.data ?? []).length > 0 ? (
        <Card>
          <ThemedText type="smallBold">오늘 기록</ThemedText>
          {[...(sessions.data ?? [])].reverse().map((session) => {
            const subject = session.subject_id
              ? subjectById.get(session.subject_id)
              : undefined;
            const label = `${timeOfDay(session.started_at)}~${timeOfDay(session.ended_at)}`;
            return (
              <Pressable
                key={session.id}
                accessibilityRole="button"
                accessibilityHint="길게 누르면 이 기록을 지울 수 있어요"
                onLongPress={() => deleteSession(session.id, label)}
                delayLongPress={400}
                style={styles.rowBetween}
              >
                <View style={styles.rowCenter}>
                  <SubjectDot color={subject?.color ?? null} size={8} />
                  <ThemedText type="small" themeColor="textSecondary">
                    {label}
                  </ThemedText>
                  <ThemedText type="small">
                    {subject?.name ?? "과목 없음"}
                  </ThemedText>
                </View>
                <ThemedText type="small">
                  {formatDuration(session.seconds)}
                </ThemedText>
              </Pressable>
            );
          })}
          <ThemedText type="small" themeColor="textSecondary">
            잘못 남은 기록은 길게 눌러 지울 수 있어요.
          </ThemedText>
        </Card>
      ) : null}

      {Platform.OS !== "web" ? (
        <>
          <Card>
            <Segmented
              label="타이머 진동 알림"
              options={VIBRATION_OPTIONS}
              value={vibrationOn ? "on" : "off"}
              onChange={(next) => {
                const enable = next === "on";
                setVibrationOn(enable);
                if (enable) vibrateTimer("start");
              }}
            />
            <ThemedText type="small" themeColor="textSecondary">
              타이머 시작·멈춤, 뽀모도로 단계 전환, 비행·우주선 도착 시 진동으로
              알려줘요.
            </ThemedText>
          </Card>

          <Card>
            <Segmented
              label="타이머를 켠 채 다른 앱으로 나가면"
              options={LEAVE_OPTIONS}
              value={timer.pauseOnLeave ? "on" : "off"}
              onChange={(next) => setPauseOnLeave(next === "on")}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {timer.pauseOnLeave
                ? "다른 앱으로 나가면 그때까지만 기록하고 멈춰요. 타이머가 도는 동안에는 화면이 꺼지지 않아요."
                : "다른 앱을 써도 타이머가 계속 돌아요. 최대 12시간까지 기록돼요."}
            </ThemedText>
            {timer.pendingCount > 0 ? (
              <ThemedText type="small" themeColor="accentWarm">
                인터넷 연결을 기다리는 기록이 {timer.pendingCount}개 있어요.
                연결되면 자동으로 저장돼요.
              </ThemedText>
            ) : null}
          </Card>
        </>
      ) : timer.pendingCount > 0 ? (
        <Card>
          <ThemedText type="small" themeColor="accentWarm">
            인터넷 연결을 기다리는 기록이 {timer.pendingCount}개 있어요.
            연결되면 자동으로 저장돼요.
          </ThemedText>
        </Card>
      ) : null}
        </View>
      </View>

      {editing ? (
        <StudySubjectForm
          subject={editing === "new" ? null : editing}
          usedColors={subjectList.map((subject) => subject.color)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stackCol: {
    gap: Spacing.three,
  },
  webSplit: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.four,
  },
  webLeftCol: {
    flex: 1.05,
    minWidth: 0,
    gap: Spacing.three,
  },
  webRightCol: {
    flex: 0.95,
    minWidth: 0,
    gap: Spacing.three,
  },
  center: {
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  statusText: {
    textAlign: "center",
    fontSize: 13,
  },
  clock: {
    fontSize: 52,
    lineHeight: 60,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
  },
  bigButton: {
    marginTop: Spacing.two,
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  bigButtonInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  modeRow: {
    marginTop: Spacing.one,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  flightBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: Platform.OS === "web" ? Radius.medium : Radius.full,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    gap: 6,
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  bigButtonText: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "800",
  },
  goalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: Spacing.two,
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.medium,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
    borderRadius: Platform.OS === "web" ? Radius.medium : Radius.full,
    borderWidth: Platform.OS === "web" ? 1 : 1.5,
  },
  gap: { gap: Spacing.two },
  gapSmall: { gap: Spacing.one, marginTop: Spacing.one },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: 2,
  },
  rowCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    flexShrink: 1,
  },
});
