import { router } from "expo-router";
import {
    BookOpen,
    Check,
    CheckSquare,
    ChevronDown,
    Clock,
    Copy,
    Edit3,
    FileText,
    GraduationCap,
    MapPin,
    MoreVertical,
    Play,
    Plus,
    Sparkles,
    Trash2,
    User,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Keyboard,
    Platform,
    Pressable,
    ScrollView,
    Share,
    StyleSheet,
    TextInput,
    View,
} from "react-native";

import { GradeSemesterForm } from "@/components/study/grade-semester-form";
import { SyncNotice } from "@/components/study/sync-notice";
import { ThemedText } from "@/components/themed-text";
import { Button } from "@/components/ui/button";
import { TimetableSkeleton } from "@/components/ui/loading-animation";
import { Card } from "@/components/ui/screen";
import { ModalHeader, ThemedModal } from "@/components/ui/themed-modal";
import {
  dismissActiveTimePicker,
  openTimePicker,
  TimePickerOverlaySlot,
} from "@/components/ui/time-picker-modal";
import { Radius, Spacing } from "@/constants/theme";
import { useClockFormat } from "@/hooks/use-clock-format";
import {
    useGradeCourses,
    useGradeSettings,
    useLegacyGradeImport,
} from "@/hooks/use-grades";
import { useNotes } from "@/hooks/use-notes";
import { useResponsive } from "@/hooks/use-responsive";
import { useAddStudySubjects, useStudySubjects } from "@/hooks/use-study";
import { useTheme } from "@/hooks/use-theme";
import { useAddTimetableSemester } from "@/hooks/use-timetable";
import { useAuth } from "@/lib/auth";
import {
    formatMinutesClock,
    formatMinutesRange,
    formatTimetableAxisHour,
    type ClockFormat,
} from "@/lib/clock-format";
import { DEVICE_SAVE_FAILED, syncErrorMessage } from "@/lib/device-sync";
import { reportError } from "@/lib/error-report";
import { confirm, errorMessage } from "@/lib/format";
import { formatAverage, mainAverage } from "@/lib/grades";
import { queryClient } from "@/lib/query";
import { startStudy } from "@/lib/study-timer";
import { vibrateTimer } from "@/lib/timer-haptics";
import {
    createTimetableId,
    DAY_LABELS,
    findOverlappingCourse,
    formatMinutes,
    parseTimetableImportCode,
    parseTimeToMinutes,
    saveTimetableStore,
    syncTimetable,
    TIMETABLE_AI_PROMPT,
    TIMETABLE_PALETTE,
    totalSemesterCredits,
    type ImportedTimetableCourse,
    type TimetableCourse,
    type TimetableSlot,
    type TimetableStore,
} from "@/lib/timetable";

function formatDurationLabel(startMin: number, endMin: number): string {
  const diff = Math.max(0, endMin - startMin);
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  if (h > 0 && m > 0) return `${h}시간 ${m}분`;
  if (h > 0) return `${h}시간`;
  return `${m}분`;
}

function normalizeTimerSubjectName(name: string): string {
  return name.trim().slice(0, 20);
}

/**
 * 대학교 시간표 패널 (에브리타임 스타일).
 * - 학기별 시간표 관리, AI 프롬프트 일괄 가져오기, 과목 직접 입력 지원
 * - 과목 추가 시 공부 타이머 과목 연동 여부를 팝업으로 선택
 * - 과목 블록 탭 → "이 과목을 공부할까요?"(과목명 자동 적용 + 타이머 탭 이동)
 */
export function TimetablePanel({
  onOpenTimer,
  onOpenGrades,
}: {
  onOpenTimer?: (subjectId: string | null) => void;
  /** 이 학기의 성적 화면을 연다 */
  onOpenGrades: (semesterName: string) => void;
}) {
  const theme = useTheme();
  const responsive = useResponsive();
  const hourHeight = responsive.timetableHourHeight;
  const { userId } = useAuth();
  const studySubjects = useStudySubjects();
  const addStudySubjects = useAddStudySubjects();
  const addSemester = useAddTimetableSemester();
  const notes = useNotes();
  const { format: clockFormat } = useClockFormat();

  const [store, setStore] = useState<TimetableStore | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<TimetableCourse | null>(
    null,
  );
  const [editingCourse, setEditingCourse] = useState<
    TimetableCourse | "new" | null
  >(null);
  const [semesterModalOpen, setSemesterModalOpen] = useState(false);

  // 시간표 과목을 공부 타이머 과목 목록에 추가할지 묻는 팝업 상태
  const [subjectSyncPrompt, setSubjectSyncPrompt] = useState<
    TimetableCourse[] | null
  >(null);
  const [syncingSubjects, setSyncingSubjects] = useState(false);

  // AI 프롬프트 기반 JSON 코드 가져오기 모달 상태
  const [aiImportOpen, setAiImportOpen] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [importCode, setImportCode] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importMode, setImportMode] = useState<"replace" | "merge">("replace");
  const [importCandidates, setImportCandidates] = useState<
    (ImportedTimetableCourse & { selected: boolean })[] | null
  >(null);

  // 과목 멀티 삭제 상태
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // 깔끔한 단일 헤더용 메뉴 / 학기 선택 시트
  const [menuOpen, setMenuOpen] = useState(false);
  const [semesterPickerOpen, setSemesterPickerOpen] = useState(false);

  // 이 학기 평점 (성적 화면에 적은 값으로 계산)
  useLegacyGradeImport();
  const gradeCourses = useGradeCourses();
  const gradeSettings = useGradeSettings();

  // 서버에 저장하지 못했을 때 보여줄 안내
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  // 화면에서 고친 횟수. 서버와 맞추는 사이에 또 고쳤으면 그 결과로 화면을 덮어쓰지 않는다.
  const editCount = useRef(0);

  const syncWithServer = useCallback(async () => {
    const startedAt = editCount.current;
    const { store: synced, error } = await syncTimetable(userId);
    if (startedAt !== editCount.current) return;
    setStore(synced);
    setSyncMessage(syncErrorMessage(error));
  }, [userId]);

  useEffect(() => {
    editCount.current += 1;
    syncWithServer().catch((e) => reportError("timetable", e));
  }, [syncWithServer]);

  const activeSemester = useMemo(
    () =>
      store?.semesters.find((s) => s.isActive) ?? store?.semesters[0] ?? null,
    [store],
  );

  const semesterCourses = useMemo(
    () =>
      (store?.courses ?? []).filter((c) => c.semesterId === activeSemester?.id),
    [store, activeSemester],
  );

  const activeSemesterGpa = useMemo(
    () =>
      activeSemester
        ? mainAverage(
            "college",
            (gradeCourses.data ?? []).filter(
              (c) =>
                c.level === "college" && c.semester === activeSemester.name,
            ),
            gradeSettings.data?.gpa_scale ?? "4.5",
          )
        : null,
    [activeSemester, gradeCourses.data, gradeSettings.data],
  );

  // 표시할 요일(월~금 기본, 토/일 수업이 있거나 showWeekend면 확장)
  const dayCount = useMemo(() => {
    if (!activeSemester) return 5;
    const hasSun = semesterCourses.some((c) =>
      c.slots.some((s) => s.day === 6),
    );
    const hasSat = semesterCourses.some((c) =>
      c.slots.some((s) => s.day === 5),
    );
    if (hasSun) return 7;
    if (hasSat || activeSemester.showWeekend) return 6;
    return 5;
  }, [activeSemester, semesterCourses]);

  // 표시할 시간 범위 자동 맞춤
  const { startHour, endHour } = useMemo(() => {
    let minH = activeSemester?.startHour ?? 9;
    let maxH = activeSemester?.endHour ?? 18;
    for (const c of semesterCourses) {
      for (const s of c.slots) {
        minH = Math.min(minH, Math.floor(s.startMin / 60));
        maxH = Math.max(maxH, Math.ceil(s.endMin / 60));
      }
    }
    return {
      startHour: Math.max(7, Math.min(minH, 12)),
      endHour: Math.min(23, Math.max(maxH, 18)),
    };
  }, [activeSemester, semesterCourses]);

  const hours = useMemo(() => {
    const arr: number[] = [];
    for (let h = startHour; h < endHour; h++) arr.push(h);
    return arr;
  }, [startHour, endHour]);

  /** 바뀐 시간표를 기기에 저장하고 서버에도 올린다. 지운 학기·과목은 deletedIds 로 알려준다. */
  async function persist(next: TimetableStore, deletedIds: string[] = []) {
    editCount.current += 1;
    setStore(next);
    try {
      await saveTimetableStore(userId, next, deletedIds);
    } catch (e) {
      setSyncMessage(DEVICE_SAVE_FAILED);
      reportError("timetable", e);
      return;
    }
    // 서버 응답을 기다리느라 화면이 멈추지 않게 뒤에서 올린다.
    syncWithServer().catch((e) => reportError("timetable", e));
    queryClient.invalidateQueries({ queryKey: ["timetable-notifications"] });
    queryClient.invalidateQueries({ queryKey: ["timetable"] });
  }

  async function switchSemester(semesterId: string) {
    if (!store) return;
    const nextSemesters = store.semesters.map((s) => ({
      ...s,
      isActive: s.id === semesterId,
      updatedAt: new Date().toISOString(),
    }));
    await persist({ ...store, semesters: nextSemesters });
  }

  async function createSemester(name: string) {
    editCount.current += 1;
    const result = await addSemester.mutateAsync({ name, activate: true });
    setStore(result.store);
    setSemesterModalOpen(false);
  }

  function findMatchingStudySubject(course: TimetableCourse) {
    const list = studySubjects.data ?? [];
    if (course.subjectId) {
      const byId = list.find((s) => s.id === course.subjectId);
      if (byId) return byId;
    }
    const targetName = normalizeTimerSubjectName(course.name).toLowerCase();
    return list.find((s) => s.name.trim().toLowerCase() === targetName) ?? null;
  }

  function promptAddToTimerSubjects(coursesToCheck: TimetableCourse[]) {
    const existingNames = new Set(
      (studySubjects.data ?? []).map((s) => s.name.trim().toLowerCase()),
    );
    const seen = new Set<string>();
    const missing: TimetableCourse[] = [];
    for (const c of coursesToCheck) {
      const key = normalizeTimerSubjectName(c.name).toLowerCase();
      if (!key || existingNames.has(key) || seen.has(key)) continue;
      seen.add(key);
      missing.push(c);
    }
    if (missing.length > 0) {
      setSubjectSyncPrompt(missing);
    }
  }

  async function confirmAddTimerSubjects() {
    if (!subjectSyncPrompt || syncingSubjects) return;
    setSyncingSubjects(true);
    try {
      await addStudySubjects.mutateAsync(
        subjectSyncPrompt.map((c) => ({
          name: normalizeTimerSubjectName(c.name),
          color: c.color,
        })),
      );
      setSubjectSyncPrompt(null);
    } catch {
      setSubjectSyncPrompt(null);
    } finally {
      setSyncingSubjects(false);
    }
  }

  async function saveCourse(draft: Omit<TimetableCourse, "updatedAt">) {
    if (!store || !activeSemester) return;
    const updated: TimetableCourse = {
      ...draft,
      semesterId: activeSemester.id,
      updatedAt: new Date().toISOString(),
    };
    const exists = store.courses.some((c) => c.id === updated.id);
    const nextCourses = exists
      ? store.courses.map((c) => (c.id === updated.id ? updated : c))
      : [...store.courses, updated];
    await persist({ ...store, courses: nextCourses });
    setEditingCourse(null);
    setSelectedCourse(null);
    if (!exists) {
      promptAddToTimerSubjects([updated]);
    }
  }

  async function deleteCourse(course: TimetableCourse) {
    if (!store) return;
    const ok = await confirm({
      title: "과목 삭제",
      message: `'${course.name}' 과목을 시간표에서 삭제할까요?`,
      confirmLabel: "삭제",
    });
    if (!ok) return;
    const nextCourses = store.courses.filter((c) => c.id !== course.id);
    await persist({ ...store, courses: nextCourses }, [course.id]);
    setSelectedCourse(null);
  }

  function toggleCourseSelect(courseId: string) {
    setSelectedIds((prev) =>
      prev.includes(courseId)
        ? prev.filter((id) => id !== courseId)
        : [...prev, courseId],
    );
  }

  async function handleMultiDeleteCourses() {
    if (!store || selectedIds.length === 0) return;
    const ok = await confirm({
      title: "선택한 과목 삭제",
      message: `선택한 ${selectedIds.length}개 과목을 시간표에서 삭제할까요?`,
      confirmLabel: "삭제",
    });
    if (!ok) return;
    const idSet = new Set(selectedIds);
    const nextCourses = store.courses.filter((c) => !idSet.has(c.id));
    await persist({ ...store, courses: nextCourses }, selectedIds);
    setSelectedIds([]);
    setSelectMode(false);
  }

  async function handleDeleteCurrentTimetable() {
    if (!store || !activeSemester) return;
    const hasMultipleSemesters = store.semesters.length > 1;
    const ok = await confirm({
      title: hasMultipleSemesters ? "현재 시간표 삭제" : "현재 시간표 비우기",
      message: hasMultipleSemesters
        ? `'${activeSemester.name}' 시간표와 등록된 과목(${semesterCourses.length}개)을 모두 삭제할까요?`
        : `'${activeSemester.name}' 시간표의 모든 과목(${semesterCourses.length}개)을 삭제할까요?`,
      confirmLabel: hasMultipleSemesters ? "삭제" : "비우기",
    });
    if (!ok) return;

    const deletedCourseIds = semesterCourses.map((c) => c.id);
    if (hasMultipleSemesters) {
      const remainingSemesters = store.semesters
        .filter((s) => s.id !== activeSemester.id)
        .map((s, idx) => ({
          ...s,
          isActive: idx === 0,
          updatedAt: new Date().toISOString(),
        }));
      const remainingCourses = store.courses.filter(
        (c) => c.semesterId !== activeSemester.id,
      );
      await persist(
        { semesters: remainingSemesters, courses: remainingCourses },
        [activeSemester.id, ...deletedCourseIds],
      );
    } else {
      const remainingCourses = store.courses.filter(
        (c) => c.semesterId !== activeSemester.id,
      );
      await persist({ ...store, courses: remainingCourses }, deletedCourseIds);
    }
    setSelectedIds([]);
    setSelectMode(false);
  }

  async function startTimerForCourse(course: TimetableCourse) {
    if (!userId) return;
    const matched = findMatchingStudySubject(course);
    vibrateTimer("start");
    await startStudy(
      userId,
      {
        id: matched?.id ?? null,
        name: normalizeTimerSubjectName(course.name),
        color: course.color,
      },
      "normal",
    );
    setSelectedCourse(null);
    onOpenTimer?.(matched?.id ?? null);
  }

  async function openNewNoteForCourse(course: TimetableCourse) {
    let matched = findMatchingStudySubject(course);
    if (!matched) {
      try {
        const subjectName = normalizeTimerSubjectName(course.name);
        if (subjectName) {
          await addStudySubjects.mutateAsync([{ name: subjectName, color: course.color }]);
          const refreshed = await studySubjects.refetch();
          const targetName = subjectName.toLowerCase();
          matched =
            (refreshed.data ?? []).find(
              (s) => s.name.trim().toLowerCase() === targetName,
            ) ?? null;
        }
      } catch {
        // 과목 자동 생성에 실패해도 일반 메모 작성으로 이어간다.
      }
    }
    setSelectedCourse(null);
    if (matched) {
      router.push({
        pathname: "/note/[id]",
        params: { id: "new", subjectId: matched.id },
      });
    } else {
      router.push("/note/new");
    }
  }

  async function handleCopyPrompt() {
    if (
      Platform.OS === "web" &&
      typeof navigator !== "undefined" &&
      navigator.clipboard
    ) {
      try {
        await navigator.clipboard.writeText(TIMETABLE_AI_PROMPT);
        setPromptCopied(true);
        setTimeout(() => setPromptCopied(false), 2000);
        return;
      } catch {
        // fallback below
      }
    }
    await Share.share({ message: TIMETABLE_AI_PROMPT }).catch(() => {});
  }

  function handleParseImportCode() {
    setImportError(null);
    try {
      const parsed = parseTimetableImportCode(importCode);
      setImportCandidates(parsed.map((c) => ({ ...c, selected: true })));
    } catch (err) {
      setImportError(errorMessage(err));
      setImportCandidates(null);
    }
  }

  async function applyImportedCourses() {
    if (!store || !activeSemester || !importCandidates) return;
    const picked = importCandidates.filter((c) => c.selected);
    if (picked.length === 0) return;

    const now = new Date().toISOString();
    const shouldReplace = importMode === "replace";
    const existingInSemester = shouldReplace ? [] : semesterCourses;
    const accepted: TimetableCourse[] = [];
    const skippedNames: string[] = [];

    for (const c of picked) {
      const candidate: TimetableCourse = {
        id: createTimetableId(),
        semesterId: activeSemester.id,
        subjectId: null,
        name: c.name,
        professor: c.professor,
        room: c.room,
        credits: c.credits,
        color: c.color,
        slots: c.slots,
        memo: "",
        updatedAt: now,
      };
      // 시간 중첩 방지: 기존(또는 먼저 추가된) 과목과 겹치면 중복 추가하지 않는다.
      const conflict = findOverlappingCourse(candidate.slots, [
        ...existingInSemester,
        ...accepted,
      ]);
      if (conflict) {
        skippedNames.push(c.name);
        continue;
      }
      accepted.push(candidate);
    }

    if (accepted.length === 0) {
      setImportError(
        "선택한 과목들이 기존 시간표와 모두 시간이 겹쳐요. '기존 시간표 덮어쓰기'를 선택하거나 겹치는 과목을 제외해 주세요.",
      );
      return;
    }

    const otherSemesterCourses = store.courses.filter(
      (c) => c.semesterId !== activeSemester.id,
    );
    const nextCourses = shouldReplace
      ? [...otherSemesterCourses, ...accepted]
      : [...store.courses, ...accepted];

    await persist(
      { ...store, courses: nextCourses },
      shouldReplace ? semesterCourses.map((c) => c.id) : [],
    );

    setAiImportOpen(false);
    setImportCode("");
    setImportError(null);
    setImportCandidates(null);
    setSelectedIds([]);
    setSelectMode(false);
    promptAddToTimerSubjects(accepted);
  }

  if (!store || !activeSemester) {
    return (
      <Card>
        <TimetableSkeleton />
      </Card>
    );
  }

  return (
    <>
      <Card>
        <SyncNotice message={syncMessage} onRetry={() => persist(store)} />
        {/* 깔끔한 단일 헤더: 학기명·학점(좌) + 과목 추가 / 더보기 메뉴(우) */}
        <View style={styles.cleanHeader}>
          <Pressable
            onPress={() => setSemesterPickerOpen(true)}
            style={({ pressed }) => [
              styles.semesterTitleBtn,
              { opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <View style={styles.semesterTitleLine}>
              <ThemedText type="smallBold" style={styles.semesterTitleText}>
                {activeSemester.name}
              </ThemedText>
              <ChevronDown
                size={15}
                color={theme.textSecondary}
                strokeWidth={2.2}
              />
            </View>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={{ fontSize: 11 }}
            >
              {semesterCourses.length}과목 ·{" "}
              {totalSemesterCredits(semesterCourses)}학점
              {activeSemesterGpa !== null
                ? ` · 평점 ${formatAverage(activeSemesterGpa)}`
                : ""}
            </ThemedText>
          </Pressable>

          <View style={styles.headerIconGroup}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="이 학기 성적 보기"
              onPress={() => onOpenGrades(activeSemester.name)}
              style={({ pressed }) => [
                styles.gpaPillBtn,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <GraduationCap size={14} color={theme.tint} strokeWidth={2.2} />
              <ThemedText
                type="smallBold"
                style={{ fontSize: 11, color: theme.text }}
              >
                성적
              </ThemedText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="과목 추가"
              onPress={() => setEditingCourse("new")}
              style={({ pressed }) => [
                styles.headerActionBtn,
                {
                  backgroundColor: theme.tint,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Plus size={16} color={theme.onTint} strokeWidth={2.4} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="시간표 메뉴 열기"
              onPress={() => setMenuOpen(true)}
              style={({ pressed }) => [
                styles.headerActionBtn,
                {
                  backgroundColor: theme.backgroundSelected,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <MoreVertical size={16} color={theme.text} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        {/* 멀티 삭제 선택 모드일 때만 표시되는 선택 바 */}
        {selectMode ? (
          <View
            style={[
              styles.multiBar,
              {
                backgroundColor: theme.tintSoft,
                borderColor: theme.tint,
              },
            ]}
          >
            <ThemedText
              type="smallBold"
              style={{ fontSize: 12, color: theme.tint, flex: 1 }}
            >
              {selectedIds.length}개 선택됨
            </ThemedText>
            <Pressable
              onPress={() =>
                setSelectedIds(
                  selectedIds.length === semesterCourses.length
                    ? []
                    : semesterCourses.map((c) => c.id),
                )
              }
              style={styles.multiTextBtn}
            >
              <ThemedText
                type="smallBold"
                style={{ fontSize: 11, color: theme.tint }}
              >
                {selectedIds.length === semesterCourses.length
                  ? "전체 해제"
                  : "전체 선택"}
              </ThemedText>
            </Pressable>
            <Button
              label="삭제"
              size="small"
              variant="danger"
              disabled={selectedIds.length === 0}
              onPress={handleMultiDeleteCourses}
            />
            <Button
              label="취소"
              size="small"
              variant="secondary"
              onPress={() => {
                setSelectMode(false);
                setSelectedIds([]);
              }}
            />
          </View>
        ) : null}

        {/* 에브리타임 스타일 주간 그리드 */}
        <View style={[styles.gridWrap, { borderColor: theme.border }]}>
          {/* 요일 헤더 */}
          <View
            style={[styles.dayHeaderRow, { borderBottomColor: theme.border }]}
          >
            <View style={styles.timeAxisHeader} />
            {Array.from({ length: dayCount }).map((_, dayIdx) => (
              <View
                key={dayIdx}
                style={[
                  styles.dayHeaderCell,
                  { borderLeftColor: theme.border },
                ]}
              >
                <ThemedText type="smallBold" style={{ fontSize: 12 }}>
                  {DAY_LABELS[dayIdx]}
                </ThemedText>
              </View>
            ))}
          </View>

          {/* 시간표 본체 */}
          <View
            style={[styles.gridBody, { height: hours.length * hourHeight }]}
          >
            {/* 시간 축 */}
            <View style={styles.timeAxis}>
              {hours.map((h) => (
                <View
                  key={h}
                  style={[
                    styles.timeCell,
                    { height: hourHeight, borderTopColor: theme.border },
                  ]}
                >
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 10 }}
                  >
                    {formatTimetableAxisHour(h, clockFormat)}
                  </ThemedText>
                </View>
              ))}
            </View>

            {/* 요일 컬럼들 */}
            {Array.from({ length: dayCount }).map((_, dayIdx) => {
              const dayBlocks = semesterCourses.flatMap((course) =>
                course.slots
                  .filter((slot) => slot.day === dayIdx)
                  .map((slot, slotIdx) => ({
                    course,
                    slot,
                    key: `${course.id}-${slotIdx}`,
                  })),
              );
              return (
                <View
                  key={dayIdx}
                  style={[styles.dayColumn, { borderLeftColor: theme.border }]}
                >
                  {/* 배경 시간선 */}
                  {hours.map((h) => (
                    <View
                      key={h}
                      style={[
                        styles.gridLine,
                        { height: hourHeight, borderTopColor: theme.border },
                      ]}
                    />
                  ))}

                  {/* 과목 블록 */}
                  {dayBlocks.map(({ course, slot, key }) => {
                    const top =
                      ((slot.startMin - startHour * 60) / 60) * hourHeight;
                    const height = Math.max(
                      24,
                      ((slot.endMin - slot.startMin) / 60) * hourHeight,
                    );
                    const isPicked =
                      selectMode && selectedIds.includes(course.id);
                    return (
                      <Pressable
                        key={key}
                        onPress={() => {
                          if (selectMode) toggleCourseSelect(course.id);
                          else setSelectedCourse(course);
                        }}
                        style={({ pressed }) => [
                          styles.courseBlock,
                          {
                            top,
                            height: height - 2,
                            backgroundColor: course.color || "#4C6EF5",
                            opacity: selectMode
                              ? isPicked
                                ? 1
                                : 0.5
                              : pressed
                                ? 0.85
                                : 0.94,
                            borderWidth: isPicked ? 2 : 0,
                            borderColor: "#FFFFFF",
                          },
                        ]}
                      >
                        <ThemedText type="smallBold" style={styles.blockTitle}>
                          {isPicked ? `✓ ${course.name}` : course.name}
                        </ThemedText>
                        {course.room ? (
                          <ThemedText style={styles.blockSub}>
                            {course.room}
                          </ThemedText>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </View>

        {semesterCourses.length === 0 ? (
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.emptyHint}
          >
            우측 상단 + 버튼으로 과목을 추가하거나 ⋮ 메뉴에서 AI 프롬프트로
            시간표를 한 번에 불러올 수 있어요.
          </ThemedText>
        ) : null}
      </Card>

      {/* 과목 상세 팝업 */}
      {selectedCourse ? (
        <ThemedModal
          visible
          onClose={() => setSelectedCourse(null)}
          maxWidth={420}
          dismissOnBackdrop
        >
          <ModalHeader
            title={selectedCourse.name}
            icon={
              <View
                style={[
                  styles.detailColorBadge,
                  { backgroundColor: selectedCourse.color },
                ]}
              />
            }
            onClose={() => setSelectedCourse(null)}
          />

          {/* 한눈에 보는 핵심 정보 카드 (학점 · 교수 · 강의실) */}
          <View style={styles.detailSummaryGrid}>
            <View
              style={[
                styles.detailInfoTile,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.detailTileLabelRow}>
                <BookOpen size={12} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.detailTileLabel}
                >
                  학점
                </ThemedText>
              </View>
              <ThemedText type="smallBold" numberOfLines={1} style={styles.detailTileValue}>
                {selectedCourse.credits}학점
              </ThemedText>
            </View>

            <View
              style={[
                styles.detailInfoTile,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.detailTileLabelRow}>
                <User size={12} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.detailTileLabel}
                >
                  교수
                </ThemedText>
              </View>
              <ThemedText
                type="smallBold"
                numberOfLines={1}
                style={[
                  styles.detailTileValue,
                  !selectedCourse.professor && { color: theme.textSecondary, fontWeight: "500" },
                ]}
              >
                {selectedCourse.professor || "미입력"}
              </ThemedText>
            </View>

            <View
              style={[
                styles.detailInfoTile,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.detailTileLabelRow}>
                <MapPin size={12} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.detailTileLabel}
                >
                  강의실
                </ThemedText>
              </View>
              <ThemedText
                type="smallBold"
                numberOfLines={1}
                style={[
                  styles.detailTileValue,
                  !selectedCourse.room && { color: theme.textSecondary, fontWeight: "500" },
                ]}
              >
                {selectedCourse.room || "미입력"}
              </ThemedText>
            </View>
          </View>

          {/* 요일별 수업 시간 목록 */}
          <View
            style={[
              styles.detailScheduleBox,
              {
                backgroundColor: theme.backgroundSelected,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={styles.detailScheduleHeader}>
              <Clock size={13} color={theme.textSecondary} strokeWidth={2} />
              <ThemedText
                type="smallBold"
                themeColor="textSecondary"
                style={{ fontSize: 11 }}
              >
                수업 시간
              </ThemedText>
            </View>
            <View style={styles.detailScheduleList}>
              {[...selectedCourse.slots]
                .sort((a, b) => a.day - b.day || a.startMin - b.startMin)
                .map((slot, idx) => (
                  <View
                    key={`${slot.day}-${slot.startMin}-${idx}`}
                    style={[
                      styles.detailScheduleRow,
                      idx > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: theme.border,
                        paddingTop: 8,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.detailDayPill,
                        { backgroundColor: selectedCourse.color },
                      ]}
                    >
                      <ThemedText type="smallBold" style={styles.detailDayPillText}>
                        {DAY_LABELS[slot.day]}
                      </ThemedText>
                    </View>
                    <ThemedText
                      type="smallBold"
                      style={styles.detailTimeText}
                      numberOfLines={1}
                    >
                      {formatMinutesRange(slot.startMin, slot.endMin, clockFormat)}
                    </ThemedText>
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={styles.detailDurationText}
                    >
                      {formatDurationLabel(slot.startMin, slot.endMin)}
                    </ThemedText>
                  </View>
                ))}
            </View>
          </View>

          <View style={styles.detailActions}>
            <Button
              label="공부 타이머 시작"
              icon={(c) => <Play size={14} color={c} />}
              onPress={() => startTimerForCourse(selectedCourse)}
            />
            <Button
              label="과목 메모 작성"
              variant="secondary"
              icon={(c) => <FileText size={14} color={c} />}
              onPress={() => openNewNoteForCourse(selectedCourse)}
            />
          </View>

          {(() => {
            const matchedSubject = findMatchingStudySubject(selectedCourse);
            const linkedNotes = matchedSubject
              ? (notes.data ?? []).filter((n) => n.subject_id === matchedSubject.id)
              : [];
            if (!matchedSubject || linkedNotes.length === 0) return null;
            return (
              <View
                style={[
                  styles.linkedNotesBox,
                  {
                    backgroundColor: theme.backgroundSelected,
                    borderColor: theme.border,
                  },
                ]}
              >
                <View style={styles.linkedNotesHeader}>
                  <ThemedText type="smallBold">
                    연결된 메모 ({linkedNotes.length})
                  </ThemedText>
                  <Pressable
                    onPress={() => {
                      setSelectedCourse(null);
                      router.push({
                        pathname: "/notes",
                        params: { subjectId: matchedSubject.id },
                      });
                    }}
                  >
                    <ThemedText type="small" themeColor="tint">
                      전체 보기
                    </ThemedText>
                  </Pressable>
                </View>
                {linkedNotes.slice(0, 3).map((n) => (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      setSelectedCourse(null);
                      router.push(`/note/${n.id}`);
                    }}
                    style={({ pressed }) => [
                      styles.linkedNoteRow,
                      { opacity: pressed ? 0.65 : 1 },
                    ]}
                  >
                    <FileText size={13} color={theme.textSecondary} strokeWidth={1.9} />
                    <ThemedText type="small" numberOfLines={1} style={{ flex: 1 }}>
                      {n.title || "제목 없음"}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            );
          })()}

          <View style={styles.detailFooter}>
            <Button
              label="수정"
              size="small"
              variant="secondary"
              icon={(c) => <Edit3 size={13} color={c} />}
              onPress={() => {
                setEditingCourse(selectedCourse);
                setSelectedCourse(null);
              }}
            />
            <Button
              label="삭제"
              size="small"
              variant="danger"
              icon={(c) => <Trash2 size={13} color={c} />}
              onPress={() => deleteCourse(selectedCourse)}
            />
          </View>
        </ThemedModal>
      ) : null}

      {/* 과목 직접 입력 / 수정 모달 */}
      {editingCourse ? (
        <CourseEditorModal
          initial={editingCourse === "new" ? null : editingCourse}
          semesterId={activeSemester.id}
          existingCourses={semesterCourses}
          clockFormat={clockFormat}
          onClose={() => setEditingCourse(null)}
          onSave={saveCourse}
        />
      ) : null}

      {/* AI 프롬프트 복사 + JSON 코드 붙여넣기 모달 */}
      {aiImportOpen ? (
        <ThemedModal
          visible
          onClose={() => setAiImportOpen(false)}
          maxWidth={520}
        >
              <ModalHeader
                title="AI 프롬프트로 시간표 가져오기"
                icon={<Sparkles size={16} color={theme.tint} />}
                onClose={() => setAiImportOpen(false)}
              />

              <ScrollView
                style={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ gap: 12 }}
              >
                {/* 1단계: 전용 프롬프트 복사 */}
                <View
                  style={[
                    styles.stepBox,
                    {
                      backgroundColor: theme.backgroundSelected,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.detailHeader}>
                    <ThemedText type="smallBold" style={{ fontSize: 13 }}>
                      1. 전용 프롬프트 복사하기
                    </ThemedText>
                    <Button
                      label={
                        promptCopied
                          ? "복사됨 ✓"
                          : Platform.OS === "web"
                            ? "프롬프트 복사"
                            : "복사 / 공유"
                      }
                      size="small"
                      variant="secondary"
                      icon={(c) =>
                        promptCopied ? (
                          <Check size={13} color={c} />
                        ) : (
                          <Copy size={13} color={c} />
                        )
                      }
                      onPress={handleCopyPrompt}
                    />
                  </View>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 11, lineHeight: 16 }}
                  >
                    에브리타임 시간표 캡처 사진과 함께 본인이 쓰는 AI(ChatGPT,
                    Gemini, Claude 등)에 복사한 전용 프롬프트를 붙여넣으세요.
                  </ThemedText>
                </View>

                {/* 2단계: AI 응답 JSON 붙여넣기 */}
                <View
                  style={[
                    styles.stepBox,
                    {
                      backgroundColor: theme.backgroundSelected,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <ThemedText type="smallBold" style={{ fontSize: 13 }}>
                    2. AI가 만들어 준 코드 붙여넣기
                  </ThemedText>
                  <TextInput
                    value={importCode}
                    onChangeText={(txt) => {
                      setImportCode(txt);
                      setImportError(null);
                    }}
                    multiline
                    placeholder={
                      'AI 응답의 JSON 코드 전체를 여기에 붙여넣으세요\n예: { "courses": [ ... ] }'
                    }
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.codeInput,
                      {
                        color: theme.text,
                        backgroundColor: theme.backgroundElement,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  <Button
                    label="코드 분석하기"
                    size="small"
                    disabled={!importCode.trim()}
                    onPress={handleParseImportCode}
                  />
                  {importError ? (
                    <ThemedText
                      type="small"
                      style={{ color: theme.danger, fontSize: 12 }}
                    >
                      {importError}
                    </ThemedText>
                  ) : null}
                </View>

                {/* 3단계: 분석 결과 미리보기 및 선택 적용 */}
                {importCandidates ? (
                  <View style={{ gap: 8 }}>
                    <ThemedText
                      type="smallBold"
                      style={{ fontSize: 13, color: theme.tint }}
                    >
                      3. 인식된 과목 확인 (
                      {importCandidates.filter((c) => c.selected).length}과목)
                    </ThemedText>

                    {/* 기존 시간표가 있을 때 덮어쓰기 vs 추가 선택 (중첩 방지) */}
                    {semesterCourses.length > 0 ? (
                      <View style={styles.importModeRow}>
                        <Pressable
                          onPress={() => setImportMode("replace")}
                          style={[
                            styles.importModeChip,
                            {
                              backgroundColor:
                                importMode === "replace"
                                  ? theme.tintSoft
                                  : theme.backgroundSelected,
                              borderColor:
                                importMode === "replace"
                                  ? theme.tint
                                  : theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{
                              fontSize: 11,
                              color:
                                importMode === "replace"
                                  ? theme.tint
                                  : theme.textSecondary,
                            }}
                          >
                            기존 시간표 덮어쓰기 (권장)
                          </ThemedText>
                        </Pressable>
                        <Pressable
                          onPress={() => setImportMode("merge")}
                          style={[
                            styles.importModeChip,
                            {
                              backgroundColor:
                                importMode === "merge"
                                  ? theme.tintSoft
                                  : theme.backgroundSelected,
                              borderColor:
                                importMode === "merge"
                                  ? theme.tint
                                  : theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{
                              fontSize: 11,
                              color:
                                importMode === "merge"
                                  ? theme.tint
                                  : theme.textSecondary,
                            }}
                          >
                            기존에 추가 (겹침 제외)
                          </ThemedText>
                        </Pressable>
                      </View>
                    ) : null}
                    {importCandidates.map((item, idx) => (
                      <Pressable
                        key={`${item.name}-${idx}`}
                        onPress={() =>
                          setImportCandidates((prev) =>
                            prev
                              ? prev.map((c, i) =>
                                  i === idx
                                    ? { ...c, selected: !c.selected }
                                    : c,
                                )
                              : null,
                          )
                        }
                        style={[
                          styles.importItem,
                          {
                            backgroundColor: theme.backgroundSelected,
                            borderColor: item.selected
                              ? item.color
                              : theme.border,
                            opacity: item.selected ? 1 : 0.45,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.checkCircle,
                            {
                              backgroundColor: item.selected
                                ? item.color
                                : "transparent",
                              borderColor: item.color,
                            },
                          ]}
                        >
                          {item.selected ? (
                            <Check size={12} color="#FFFFFF" strokeWidth={3} />
                          ) : null}
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <ThemedText type="smallBold">{item.name}</ThemedText>
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            style={{ fontSize: 11 }}
                          >
                            {[item.professor, item.room, `${item.credits}학점`]
                              .filter(Boolean)
                              .join(" · ")}
                          </ThemedText>
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            style={{ fontSize: 11 }}
                          >
                            {item.slots
                              .map(
                                (s) =>
                                  `${DAY_LABELS[s.day]} ${formatMinutesRange(s.startMin, s.endMin, clockFormat, "~")}`,
                              )
                              .join(" / ")}
                          </ThemedText>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </ScrollView>

              <View style={styles.detailFooter}>
                <Button
                  label="닫기"
                  size="small"
                  variant="secondary"
                  onPress={() => {
                    Keyboard.dismiss();
                    setAiImportOpen(false);
                  }}
                />
                {importCandidates ? (
                  <Button
                    label="선택한 과목 시간표에 적용"
                    size="small"
                    disabled={importCandidates.every((c) => !c.selected)}
                    onPress={() => {
                      Keyboard.dismiss();
                      applyImportedCourses();
                    }}
                  />
                ) : (
                  <Button
                    label="코드 분석하기"
                    size="small"
                    disabled={!importCode.trim()}
                    onPress={() => {
                      Keyboard.dismiss();
                      handleParseImportCode();
                    }}
                  />
                )}
              </View>
        </ThemedModal>
      ) : null}

      {/* 시간표 과목을 타이머 과목 목록에 추가할지 묻는 팝업 */}
      {subjectSyncPrompt && subjectSyncPrompt.length > 0 ? (
        <ThemedModal
          visible
          onClose={() => setSubjectSyncPrompt(null)}
          maxWidth={420}
        >
          <ModalHeader
            title="타이머 과목에도 추가할까요?"
            onClose={() => setSubjectSyncPrompt(null)}
            closeDisabled={syncingSubjects}
          />
          <ThemedText type="small" themeColor="textSecondary">
            {subjectSyncPrompt.length === 1
              ? `'${subjectSyncPrompt[0].name}' 과목을 공부 타이머 과목 목록에도 추가할까요?`
              : `'${subjectSyncPrompt[0].name}' 외 ${subjectSyncPrompt.length - 1}개 과목을 공부 타이머 과목 목록에도 추가할까요?`}
          </ThemedText>
          <View style={styles.detailFooter}>
            <Button
              label="추가 안 함"
              size="small"
              variant="secondary"
              disabled={syncingSubjects}
              onPress={() => setSubjectSyncPrompt(null)}
            />
            <Button
              label={syncingSubjects ? "추가 중…" : "타이머 과목에 추가"}
              size="small"
              disabled={syncingSubjects}
              onPress={confirmAddTimerSubjects}
            />
          </View>
        </ThemedModal>
      ) : null}

      {/* 더보기 메뉴 모달 (AI 가져오기 · 시간 형식 · 알림 · 삭제 등) */}
      {menuOpen ? (
        <ThemedModal
          visible
          onClose={() => setMenuOpen(false)}
          maxWidth={380}
          dismissOnBackdrop
          cardStyle={{ gap: Spacing.two }}
        >
              <ModalHeader
                title="시간표 관리"
                onClose={() => setMenuOpen(false)}
              />

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  setImportError(null);
                  setImportMode("replace");
                  setAiImportOpen(true);
                }}
                style={[styles.menuItem, { borderBottomColor: theme.border }]}
              >
                <Sparkles size={16} color={theme.tint} />
                <ThemedText type="default" style={{ fontSize: 14, flex: 1 }}>
                  AI 프롬프트로 가져오기
                </ThemedText>
              </Pressable>

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  onOpenGrades(activeSemester.name);
                }}
                style={[styles.menuItem, { borderBottomColor: theme.border }]}
              >
                <GraduationCap size={16} color={theme.tint} />
                <ThemedText type="default" style={{ fontSize: 14, flex: 1 }}>
                  성적 정리
                </ThemedText>
              </Pressable>

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  setSemesterModalOpen(true);
                }}
                style={[styles.menuItem, { borderBottomColor: theme.border }]}
              >
                <Plus size={16} color={theme.textSecondary} />
                <ThemedText type="default" style={{ fontSize: 14, flex: 1 }}>
                  새 학기 추가
                </ThemedText>
              </Pressable>

              {semesterCourses.length > 0 ? (
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    setSelectMode(true);
                    setSelectedIds([]);
                  }}
                  style={[styles.menuItem, { borderBottomColor: theme.border }]}
                >
                  <CheckSquare size={16} color={theme.textSecondary} />
                  <ThemedText type="default" style={{ fontSize: 14, flex: 1 }}>
                    과목 선택 삭제
                  </ThemedText>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  handleDeleteCurrentTimetable();
                }}
                style={styles.menuItemLast}
              >
                <Trash2 size={16} color={theme.danger} />
                <ThemedText
                  type="default"
                  style={{ fontSize: 14, color: theme.danger, flex: 1 }}
                >
                  {store.semesters.length > 1
                    ? "현재 시간표 삭제"
                    : "현재 시간표 비우기"}
                </ThemedText>
              </Pressable>
        </ThemedModal>
      ) : null}

      {/* 학기 선택 시트 */}
      {semesterPickerOpen ? (
        <ThemedModal
          visible
          onClose={() => setSemesterPickerOpen(false)}
          maxWidth={380}
          dismissOnBackdrop
        >
              <ModalHeader
                title="학기 선택"
                onClose={() => setSemesterPickerOpen(false)}
              />

              <View style={{ gap: 6 }}>
                {store.semesters.map((sem) => {
                  const active = sem.id === activeSemester.id;
                  return (
                    <Pressable
                      key={sem.id}
                      onPress={() => {
                        switchSemester(sem.id);
                        setSemesterPickerOpen(false);
                      }}
                      style={[
                        styles.semesterOptionRow,
                        {
                          backgroundColor: active
                            ? theme.tintSoft
                            : theme.backgroundSelected,
                          borderColor: active ? theme.tint : theme.border,
                        },
                      ]}
                    >
                      <ThemedText
                        type="smallBold"
                        style={{
                          color: active ? theme.tint : theme.text,
                          flex: 1,
                        }}
                      >
                        {sem.name}
                      </ThemedText>
                      {active ? (
                        <Check size={15} color={theme.tint} strokeWidth={2.5} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>

              <Button
                label="새 학기 추가"
                size="small"
                variant="secondary"
                icon={(c) => <Plus size={14} color={c} />}
                onPress={() => {
                  setSemesterPickerOpen(false);
                  setSemesterModalOpen(true);
                }}
              />
        </ThemedModal>
      ) : null}

      {/* 통합 새 학기 추가 모달 */}
      {semesterModalOpen ? (
        <GradeSemesterForm
          existingSemesters={store.semesters.map((s) => s.name)}
          submitting={addSemester.isPending}
          onAdd={createSemester}
          onClose={() => setSemesterModalOpen(false)}
        />
      ) : null}
    </>
  );
}

function CourseEditorModal({
  initial,
  semesterId,
  existingCourses,
  clockFormat,
  onClose,
  onSave,
}: {
  initial: TimetableCourse | null;
  semesterId: string;
  existingCourses: readonly TimetableCourse[];
  clockFormat: ClockFormat;
  onClose: () => void;
  onSave: (draft: Omit<TimetableCourse, "updatedAt">) => void;
}) {
  const theme = useTheme();
  const [name, setName] = useState(initial?.name ?? "");
  const [professor, setProfessor] = useState(initial?.professor ?? "");
  const [room, setRoom] = useState(initial?.room ?? "");
  const [credits, setCredits] = useState(String(initial?.credits ?? 3));
  const [color, setColor] = useState(initial?.color ?? TIMETABLE_PALETTE[0]);
  const [slots, setSlots] = useState<
    { day: number; start: string; end: string }[]
  >(
    initial?.slots.length
      ? initial.slots.map((s) => ({
          day: s.day,
          start: formatMinutes(s.startMin),
          end: formatMinutes(s.endMin),
        }))
      : [{ day: 0, start: "09:00", end: "10:30" }],
  );
  const [err, setErr] = useState<string | null>(null);

  async function pickSlotTime(idx: number, field: "start" | "end") {
    const slot = slots[idx];
    if (!slot) return;
    const currentMin =
      parseTimeToMinutes(field === "start" ? slot.start : slot.end) ??
      (field === "start" ? 9 * 60 : 10 * 60 + 30);
    const res = await openTimePicker({
      title: field === "start" ? "시작 시간" : "종료 시간",
      initialHour: Math.floor(currentMin / 60),
      initialMinute: currentMin % 60,
    });
    if (res.kind !== "select") return;

    const pickedMin = res.hour * 60 + res.minute;
    const pickedStr = formatMinutes(pickedMin);
    setErr(null);
    setSlots((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === "start") {
          const curEndMin = parseTimeToMinutes(item.end);
          const nextEnd =
            curEndMin === null || curEndMin <= pickedMin
              ? formatMinutes(Math.min(23 * 60 + 59, pickedMin + 90))
              : item.end;
          return { ...item, start: pickedStr, end: nextEnd };
        }
        return { ...item, end: pickedStr };
      }),
    );
  }

  function handleSubmit() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErr("과목명을 입력해 주세요.");
      return;
    }
    const parsedSlots: TimetableSlot[] = [];
    for (const s of slots) {
      const startMin = parseTimeToMinutes(s.start);
      const endMin = parseTimeToMinutes(s.end);
      if (startMin === null || endMin === null || endMin <= startMin) {
        setErr(
          "수업 시작·종료 시간을 올바르게 입력해 주세요 (예: 0900 또는 09:00). 종료는 시작보다 늦어야 해요.",
        );
        return;
      }
      parsedSlots.push({ day: s.day, startMin, endMin });
    }
    if (parsedSlots.length === 0) {
      setErr("최소 1개의 수업 시간을 추가해 주세요.");
      return;
    }
    const overlap = findOverlappingCourse(
      parsedSlots,
      existingCourses,
      initial?.id,
    );
    if (overlap) {
      setErr(
        `'${overlap.course.name}' (${DAY_LABELS[overlap.slot.day]} ${formatMinutesRange(overlap.slot.startMin, overlap.slot.endMin, clockFormat, "~")}) 수업과 시간이 겹쳐요.`,
      );
      return;
    }
    const trimmedCredits = credits.trim();
    const parsedCredits = trimmedCredits === "" ? 0 : Number(trimmedCredits);
    if (
      !Number.isFinite(parsedCredits) ||
      parsedCredits < 0 ||
      parsedCredits > 12
    ) {
      setErr("학점은 0부터 12 사이의 숫자로 입력해 주세요.");
      return;
    }
    onSave({
      id: initial?.id ?? createTimetableId(),
      semesterId,
      subjectId: initial?.subjectId ?? null,
      name: trimmedName.slice(0, 60),
      professor: professor.trim().slice(0, 40),
      room: room.trim().slice(0, 60),
      credits: Math.round(parsedCredits * 10) / 10,
      color,
      slots: parsedSlots,
      memo: "",
    });
  }

  return (
    <ThemedModal
      visible
      onClose={() => {
        if (dismissActiveTimePicker()) return;
        onClose();
      }}
      maxWidth={520}
      overlaySlot={<TimePickerOverlaySlot />}
    >
          <ModalHeader
            title={initial ? "과목 수정" : "과목 직접 추가"}
            onClose={onClose}
          />

          <ScrollView
            style={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ gap: 12 }}
          >
            <View style={styles.field}>
              <ThemedText type="smallBold">과목명 *</ThemedText>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="예: 미적분학 I"
                placeholderTextColor={theme.textSecondary}
                style={[
                  styles.input,
                  {
                    color: theme.text,
                    borderColor: theme.border,
                    backgroundColor: theme.backgroundSelected,
                  },
                ]}
              />
            </View>

            <View style={styles.twoCol}>
              <View style={[styles.field, { flex: 1 }]}>
                <ThemedText type="smallBold">교수명</ThemedText>
                <TextInput
                  value={professor}
                  onChangeText={setProfessor}
                  placeholder="예: 김교수"
                  placeholderTextColor={theme.textSecondary}
                  style={[
                    styles.input,
                    {
                      color: theme.text,
                      borderColor: theme.border,
                      backgroundColor: theme.backgroundSelected,
                    },
                  ]}
                />
              </View>
              <View style={[styles.field, { flex: 1 }]}>
                <ThemedText type="smallBold">강의실</ThemedText>
                <TextInput
                  value={room}
                  onChangeText={setRoom}
                  placeholder="예: 공학관 302"
                  placeholderTextColor={theme.textSecondary}
                  style={[
                    styles.input,
                    {
                      color: theme.text,
                      borderColor: theme.border,
                      backgroundColor: theme.backgroundSelected,
                    },
                  ]}
                />
              </View>
              <View style={[styles.field, { width: 68 }]}>
                <ThemedText type="smallBold">학점</ThemedText>
                <TextInput
                  value={credits}
                  onChangeText={setCredits}
                  keyboardType="decimal-pad"
                  style={[
                    styles.input,
                    {
                      color: theme.text,
                      borderColor: theme.border,
                      backgroundColor: theme.backgroundSelected,
                    },
                  ]}
                />
              </View>
            </View>

            {/* 색상 선택 */}
            <View style={styles.field}>
              <ThemedText type="smallBold">블록 색상</ThemedText>
              <View style={styles.paletteRow}>
                {TIMETABLE_PALETTE.map((hex) => (
                  <Pressable
                    key={hex}
                    onPress={() => setColor(hex)}
                    style={[
                      styles.colorSwatch,
                      {
                        backgroundColor: hex,
                        borderColor: color === hex ? theme.text : "transparent",
                      },
                    ]}
                  />
                ))}
              </View>
            </View>

            {/* 수업 시간 슬롯 */}
            <View style={styles.field}>
              <View style={styles.detailHeader}>
                <ThemedText type="smallBold">수업 요일 · 시간</ThemedText>
                <Pressable
                  onPress={() =>
                    setSlots((prev) => [
                      ...prev,
                      { day: 2, start: "09:00", end: "10:30" },
                    ])
                  }
                >
                  <ThemedText
                    type="smallBold"
                    style={{ color: theme.tint, fontSize: 12 }}
                  >
                    + 시간 추가
                  </ThemedText>
                </Pressable>
              </View>

              {slots.map((slot, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.slotRow,
                    {
                      backgroundColor: theme.backgroundSelected,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.dayPickRow}>
                    {DAY_LABELS.slice(0, 6).map((label, d) => (
                      <Pressable
                        key={label}
                        onPress={() =>
                          setSlots((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, day: d } : item,
                            ),
                          )
                        }
                        style={[
                          styles.dayBtn,
                          {
                            backgroundColor:
                              slot.day === d ? color : theme.backgroundSelected,
                          },
                        ]}
                      >
                        <ThemedText
                          type="smallBold"
                          style={{
                            fontSize: 11,
                            color:
                              slot.day === d ? "#FFFFFF" : theme.textSecondary,
                          }}
                        >
                          {label}
                        </ThemedText>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.timeInputRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="시작 시간 선택"
                      onPress={() => {
                        void pickSlotTime(idx, "start");
                      }}
                      style={({ pressed }) => [
                        styles.timePickerBtn,
                        {
                          backgroundColor: theme.backgroundElement,
                          borderColor: theme.border,
                          opacity: pressed ? 0.76 : 1,
                        },
                      ]}
                    >
                      <ThemedText
                        type="small"
                        themeColor="textSecondary"
                        style={{ fontSize: 10 }}
                      >
                        시작
                      </ThemedText>
                      <View style={styles.timePickerValueRow}>
                        <Clock size={13} color={theme.tint} strokeWidth={2} />
                        <ThemedText
                          type="smallBold"
                          numberOfLines={1}
                          style={{ fontSize: 12, fontVariant: ["tabular-nums"] }}
                        >
                          {formatMinutesClock(
                            parseTimeToMinutes(slot.start) ?? 9 * 60,
                            clockFormat,
                          )}
                        </ThemedText>
                      </View>
                    </Pressable>
                    <ThemedText type="small" themeColor="textSecondary">
                      ~
                    </ThemedText>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="종료 시간 선택"
                      onPress={() => {
                        void pickSlotTime(idx, "end");
                      }}
                      style={({ pressed }) => [
                        styles.timePickerBtn,
                        {
                          backgroundColor: theme.backgroundElement,
                          borderColor: theme.border,
                          opacity: pressed ? 0.76 : 1,
                        },
                      ]}
                    >
                      <ThemedText
                        type="small"
                        themeColor="textSecondary"
                        style={{ fontSize: 10 }}
                      >
                        종료
                      </ThemedText>
                      <View style={styles.timePickerValueRow}>
                        <Clock size={13} color={theme.tint} strokeWidth={2} />
                        <ThemedText
                          type="smallBold"
                          numberOfLines={1}
                          style={{ fontSize: 12, fontVariant: ["tabular-nums"] }}
                        >
                          {formatMinutesClock(
                            parseTimeToMinutes(slot.end) ?? 10 * 60 + 30,
                            clockFormat,
                          )}
                        </ThemedText>
                      </View>
                    </Pressable>
                    {slots.length > 1 ? (
                      <Pressable
                        onPress={() =>
                          setSlots((prev) => prev.filter((_, i) => i !== idx))
                        }
                        style={{ padding: 4 }}
                      >
                        <Trash2 size={14} color={theme.danger} />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>

            {err ? (
              <ThemedText type="small" style={{ color: theme.danger }}>
                {err}
              </ThemedText>
            ) : null}
          </ScrollView>

          <View style={styles.detailFooter}>
            <Button
              label="취소"
              size="small"
              variant="secondary"
              onPress={onClose}
            />
            <Button label="저장" size="small" onPress={handleSubmit} />
          </View>
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  cleanHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  semesterTitleBtn: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  semesterTitleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  semesterTitleText: {
    fontSize: 17,
  },
  headerIconGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerActionBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: "center",
    justifyContent: "center",
  },
  gpaPillBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  menuCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuItemLast: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 12,
    paddingBottom: 4,
  },
  semesterOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  multiBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  multiTextBtn: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  importModeRow: {
    flexDirection: "row",
    gap: 8,
  },
  importModeChip: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  gridWrap: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    overflow: "hidden",
  },
  dayHeaderRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    height: 30,
  },
  timeAxisHeader: {
    width: 28,
  },
  dayHeaderCell: {
    flex: 1,
    borderLeftWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  gridBody: {
    flexDirection: "row",
  },
  timeAxis: {
    width: 28,
  },
  timeCell: {
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    paddingTop: 2,
  },
  dayColumn: {
    flex: 1,
    borderLeftWidth: 1,
    position: "relative",
  },
  gridLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  courseBlock: {
    position: "absolute",
    left: 1,
    right: 1,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 4,
    overflow: "hidden",
  },
  blockTitle: {
    color: "#FFFFFF",
    fontSize: 11,
    lineHeight: 14,
  },
  blockSub: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 10,
    lineHeight: 13,
    marginTop: 2,
  },
  emptyHint: {
    textAlign: "center",
    fontSize: 12,
    paddingVertical: 6,
  },
  modalScroll: {
    flexShrink: 1,
  },
  detailHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  detailTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  detailColorBadge: {
    width: 10,
    height: 22,
    borderRadius: Radius.full,
  },
  detailSummaryGrid: {
    flexDirection: "row",
    gap: 8,
  },
  detailInfoTile: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 4,
  },
  detailTileLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  detailTileLabel: {
    fontSize: 11,
  },
  detailTileValue: {
    fontSize: 13,
  },
  detailScheduleBox: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: 12,
    gap: 8,
  },
  detailScheduleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  detailScheduleList: {
    gap: 8,
  },
  detailScheduleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  detailDayPill: {
    width: 26,
    height: 24,
    borderRadius: Radius.small,
    alignItems: "center",
    justifyContent: "center",
  },
  detailDayPillText: {
    color: "#FFFFFF",
    fontSize: 11,
  },
  detailTimeText: {
    flex: 1,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
  },
  detailDurationText: {
    fontSize: 11,
  },
  detailActions: {
    gap: 8,
  },
  detailFooter: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  field: {
    gap: 6,
  },
  twoCol: {
    flexDirection: "row",
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  paletteRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  colorSwatch: {
    width: 26,
    height: 26,
    borderRadius: Radius.full,
    borderWidth: 2,
  },
  slotRow: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: 10,
    gap: 8,
  },
  dayPickRow: {
    flexDirection: "row",
    gap: 5,
  },
  dayBtn: {
    width: 30,
    height: 28,
    borderRadius: Radius.small,
    alignItems: "center",
    justifyContent: "center",
  },
  timeInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  timePickerBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 2,
  },
  timePickerValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  stepBox: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.three,
    gap: 8,
  },
  codeInput: {
    borderWidth: 1,
    borderRadius: Radius.small,
    padding: 10,
    fontSize: 12,
    minHeight: 110,
    maxHeight: 160,
    textAlignVertical: "top",
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
  },
  importItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: 10,
  },
  checkCircle: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  linkedNotesBox: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    padding: Spacing.two + 2,
    gap: Spacing.one + 2,
  },
  linkedNotesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  linkedNoteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: 4,
  },
});
