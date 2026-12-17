import {
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Button } from "@/components/ui/button";
import { getGlassSurfaceStyle } from "@/components/ui/glass-surface";
import { ThemedModal } from "@/components/ui/themed-modal";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme, useThemeMode } from "@/hooks/use-theme";
import {
  calculateCumulativeGpa,
  calculateSemesterGpa,
  createExtraGpaId,
  formatGpa,
  getGradesForScale,
  getMaxScaleValue,
  type ExtraGpaCourse,
  type GpaGrade,
  type GpaScale,
  type GpaStore,
} from "@/lib/gpa";
import type { TimetableCourse, TimetableSemester } from "@/lib/timetable";

type Props = {
  visible: boolean;
  semesters: TimetableSemester[];
  courses: TimetableCourse[];
  initialSemesterId: string;
  gpaStore: GpaStore;
  onChangeStore: (next: GpaStore) => void;
  onClose: () => void;
};

export function GpaCalculatorModal({
  visible,
  semesters,
  courses,
  initialSemesterId,
  gpaStore,
  onChangeStore,
  onClose,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insetSurface = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, "input")
    : { backgroundColor: theme.backgroundSelected, borderColor: theme.border };
  const [selectedSemesterId, setSelectedSemesterId] =
    useState(initialSemesterId);
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [addingExtra, setAddingExtra] = useState(false);
  const [extraName, setExtraName] = useState("");
  const [extraCredits, setExtraCredits] = useState("3");
  const [extraIsMajor, setExtraIsMajor] = useState(false);
  const [extraGrade, setExtraGrade] = useState<GpaGrade | null>("A+");

  const activeSemester = useMemo(
    () =>
      semesters.find((s) => s.id === selectedSemesterId) ??
      semesters[0] ??
      null,
    [semesters, selectedSemesterId],
  );

  const semesterId = activeSemester?.id ?? selectedSemesterId;

  const semesterCourses = useMemo(
    () => courses.filter((c) => c.semesterId === semesterId),
    [courses, semesterId],
  );

  const semesterExtras = useMemo(
    () => gpaStore.extras.filter((e) => e.semesterId === semesterId),
    [gpaStore.extras, semesterId],
  );

  const grades = useMemo(
    () => getGradesForScale(gpaStore.scale),
    [gpaStore.scale],
  );

  const cumulativeSummary = useMemo(
    () => calculateCumulativeGpa(semesters, courses, gpaStore),
    [semesters, courses, gpaStore],
  );

  const semesterSummary = useMemo(
    () => calculateSemesterGpa(semesterId, courses, gpaStore),
    [semesterId, courses, gpaStore],
  );

  const maxScale = getMaxScaleValue(gpaStore.scale);
  const semesterProgress =
    semesterSummary.gpa !== null
      ? Math.max(0, Math.min(1, semesterSummary.gpa / maxScale))
      : 0;

  function setScale(scale: GpaScale) {
    if (gpaStore.scale === scale) return;
    onChangeStore({ ...gpaStore, scale });
  }

  function updateCourseEntry(
    courseId: string,
    patch: Partial<{
      grade: GpaGrade | null;
      isMajor: boolean;
      creditsOverride: number | undefined;
    }>,
  ) {
    const prev = gpaStore.entries[courseId] ?? { grade: null, isMajor: false };
    const nextEntry = { ...prev, ...patch };
    onChangeStore({
      ...gpaStore,
      entries: {
        ...gpaStore.entries,
        [courseId]: nextEntry,
      },
    });
  }

  function updateExtra(
    extraId: string,
    patch: Partial<Omit<ExtraGpaCourse, "id" | "semesterId">>,
  ) {
    onChangeStore({
      ...gpaStore,
      extras: gpaStore.extras.map((item) =>
        item.id === extraId ? { ...item, ...patch } : item,
      ),
    });
  }

  function deleteExtra(extraId: string) {
    onChangeStore({
      ...gpaStore,
      extras: gpaStore.extras.filter((item) => item.id !== extraId),
    });
    if (expandedRowId === extraId) setExpandedRowId(null);
  }

  function handleAddExtra() {
    const trimmed = extraName.trim();
    if (!trimmed) return;
    const parsedCredits = Number(extraCredits);
    const credits =
      Number.isFinite(parsedCredits) && parsedCredits >= 0 && parsedCredits <= 12
        ? Math.round(parsedCredits * 10) / 10
        : 3;

    const created: ExtraGpaCourse = {
      id: createExtraGpaId(),
      semesterId,
      name: trimmed.slice(0, 40),
      credits,
      grade: extraGrade,
      isMajor: extraIsMajor,
    };

    onChangeStore({
      ...gpaStore,
      extras: [...gpaStore.extras, created],
    });

    setExtraName("");
    setExtraCredits("3");
    setExtraIsMajor(false);
    setExtraGrade("A+");
    setAddingExtra(false);
  }

  function resetCurrentSemesterGrades() {
    const nextEntries = { ...gpaStore.entries };
    for (const c of semesterCourses) {
      if (nextEntries[c.id]) {
        nextEntries[c.id] = { ...nextEntries[c.id], grade: null };
      }
    }
    const nextExtras = gpaStore.extras.map((ex) =>
      ex.semesterId === semesterId ? { ...ex, grade: null } : ex,
    );
    onChangeStore({
      ...gpaStore,
      entries: nextEntries,
      extras: nextExtras,
    });
  }

  function adjustCredits(current: number, delta: number): number {
    const next = Math.round((current + delta) * 10) / 10;
    return Math.max(0, Math.min(12, next));
  }

  if (!visible) return null;

  return (
    <ThemedModal visible={visible} onClose={onClose} maxWidth={520}>
          {/* 모달 헤더 */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <GraduationCap size={18} color={theme.tint} />
              <ThemedText type="smallBold" style={{ fontSize: 16 }}>
                학점 평점 계산기
              </ThemedText>
            </View>
            <View style={styles.headerRight}>
              <View
                style={[
                  styles.scaleToggle,
                  {
                    backgroundColor: theme.backgroundSelected,
                    borderColor: theme.border,
                  },
                ]}
              >
                {(["4.5", "4.3"] as const).map((sc) => {
                  const active = gpaStore.scale === sc;
                  return (
                    <Pressable
                      key={sc}
                      onPress={() => setScale(sc)}
                      style={[
                        styles.scaleBtn,
                        active && { backgroundColor: theme.tint },
                      ]}
                    >
                      <ThemedText
                        type="smallBold"
                        style={{
                          fontSize: 11,
                          color: active ? theme.onTint : theme.textSecondary,
                        }}
                      >
                        {sc}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable onPress={onClose} hitSlop={8}>
                <X size={20} color={theme.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* 전체 누적 평점 요약 카드 */}
            <View
              style={[
                styles.summaryBox,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.summaryTopRow}>
                <ThemedText
                  type="smallBold"
                  themeColor="textSecondary"
                  style={{ fontSize: 11 }}
                >
                  전체 누적 ({semesters.length}개 학기)
                </ThemedText>
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={{ fontSize: 11 }}
                >
                  취득 {cumulativeSummary.earnedCredits}학점
                </ThemedText>
              </View>
              <View style={styles.metricsRow}>
                <View style={styles.metricItem}>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 11 }}
                  >
                    전체 평점
                  </ThemedText>
                  <View style={styles.metricValueRow}>
                    <ThemedText
                      type="smallBold"
                      style={[styles.bigGpa, { color: theme.tint }]}
                    >
                      {formatGpa(cumulativeSummary.gpa)}
                    </ThemedText>
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={{ fontSize: 12 }}
                    >
                      / {gpaStore.scale}
                    </ThemedText>
                  </View>
                </View>

                <View
                  style={[
                    styles.metricDivider,
                    { backgroundColor: theme.border },
                  ]}
                />

                <View style={styles.metricItem}>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 11 }}
                  >
                    전공 평점
                  </ThemedText>
                  <View style={styles.metricValueRow}>
                    <ThemedText type="smallBold" style={styles.mediumGpa}>
                      {formatGpa(cumulativeSummary.majorGpa)}
                    </ThemedText>
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={{ fontSize: 11 }}
                    >
                      / {gpaStore.scale}
                    </ThemedText>
                  </View>
                </View>

                <View
                  style={[
                    styles.metricDivider,
                    { backgroundColor: theme.border },
                  ]}
                />

                <View style={styles.metricItem}>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 11 }}
                  >
                    취득 학점
                  </ThemedText>
                  <ThemedText type="smallBold" style={styles.mediumGpa}>
                    {cumulativeSummary.earnedCredits}
                  </ThemedText>
                </View>
              </View>
            </View>

            {/* 학기별 선택 탭 (각 학기 평점 미리보기 포함) */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.semesterTabs}
            >
              {semesters.map((sem) => {
                const active = sem.id === semesterId;
                const semSum = calculateSemesterGpa(sem.id, courses, gpaStore);
                return (
                  <Pressable
                    key={sem.id}
                    onPress={() => {
                      setSelectedSemesterId(sem.id);
                      setExpandedRowId(null);
                      setAddingExtra(false);
                    }}
                    style={[
                      styles.semesterChip,
                      {
                        backgroundColor: active
                          ? theme.tint
                          : theme.backgroundSelected,
                        borderColor: active ? theme.tint : theme.border,
                      },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 12,
                        color: active ? theme.onTint : theme.text,
                      }}
                    >
                      {sem.name}
                    </ThemedText>
                    <ThemedText
                      type="small"
                      style={{
                        fontSize: 11,
                        color: active ? theme.onTint : theme.textSecondary,
                        opacity: active ? 0.9 : 1,
                      }}
                    >
                      {semSum.gpa !== null ? formatGpa(semSum.gpa) : "-"}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* 선택 학기 평점 카드 */}
            <View style={[styles.semesterCard, insetSurface]}>
              <View style={styles.semesterCardHeader}>
                <View style={{ flex: 1 }}>
                  <ThemedText type="smallBold" style={{ fontSize: 14 }}>
                    {activeSemester?.name ?? "선택 학기"} 평점
                  </ThemedText>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 11, marginTop: 2 }}
                  >
                    전체 {formatGpa(semesterSummary.gpa)} · 전공{" "}
                    {formatGpa(semesterSummary.majorGpa)} · 취득{" "}
                    {semesterSummary.earnedCredits}학점
                  </ThemedText>
                </View>
                {semesterSummary.gradedCount > 0 ? (
                  <Pressable
                    onPress={resetCurrentSemesterGrades}
                    style={[
                      styles.iconTextBtn,
                      {
                        borderColor: theme.border,
                        backgroundColor: theme.backgroundSelected,
                      },
                    ]}
                  >
                    <RotateCcw size={12} color={theme.textSecondary} />
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={{ fontSize: 11 }}
                    >
                      성적 초기화
                    </ThemedText>
                  </Pressable>
                ) : null}
              </View>

              {/* 평점 게이지 바 */}
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: theme.backgroundSelected },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: theme.tint,
                      width: `${Math.round(semesterProgress * 100)}%`,
                    },
                  ]}
                />
              </View>
            </View>

            {/* 과목별 성적 입력 리스트 */}
            <View style={styles.courseListHeader}>
              <ThemedText
                type="smallBold"
                themeColor="textSecondary"
                style={{ fontSize: 12 }}
              >
                과목별 성적 ({semesterCourses.length + semesterExtras.length}과목)
              </ThemedText>
              <Pressable
                onPress={() => setAddingExtra((prev) => !prev)}
                style={[
                  styles.iconTextBtn,
                  {
                    borderColor: theme.tint,
                    backgroundColor: theme.tintSoft,
                  },
                ]}
              >
                <Plus size={12} color={theme.tint} />
                <ThemedText
                  type="smallBold"
                  style={{ fontSize: 11, color: theme.tint }}
                >
                  과목 직접 추가
                </ThemedText>
              </Pressable>
            </View>

            {/* 시간표 외 과목 추가 폼 */}
            {addingExtra ? (
              <View
                style={[
                  styles.extraForm,
                  insetSurface,
                  { borderColor: theme.tint },
                ]}
              >
                <View style={styles.extraFormRow}>
                  <TextInput
                    value={extraName}
                    onChangeText={setExtraName}
                    placeholder="과목명 (예: 사이버강의, 현장실습)"
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        color: theme.text,
                        borderColor: theme.border,
                        backgroundColor: theme.backgroundElement,
                      },
                    ]}
                  />
                  <TextInput
                    value={extraCredits}
                    onChangeText={setExtraCredits}
                    keyboardType="decimal-pad"
                    placeholder="학점"
                    placeholderTextColor={theme.textSecondary}
                    style={[
                      styles.input,
                      {
                        width: 58,
                        textAlign: "center",
                        color: theme.text,
                        borderColor: theme.border,
                        backgroundColor: theme.backgroundElement,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => setExtraIsMajor((v) => !v)}
                    style={[
                      styles.majorPill,
                      {
                        backgroundColor: extraIsMajor
                          ? theme.tint
                          : theme.backgroundSelected,
                        borderColor: extraIsMajor ? theme.tint : theme.border,
                      },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 11,
                        color: extraIsMajor
                          ? theme.onTint
                          : theme.textSecondary,
                      }}
                    >
                      전공
                    </ThemedText>
                  </Pressable>
                </View>

                <View style={styles.gradeChipWrap}>
                  {grades.map((g) => {
                    const picked = extraGrade === g;
                    return (
                      <Pressable
                        key={g}
                        onPress={() => setExtraGrade(picked ? null : g)}
                        style={[
                          styles.gradeChip,
                          {
                            backgroundColor: picked
                              ? theme.tint
                              : theme.backgroundSelected,
                            borderColor: picked ? theme.tint : theme.border,
                          },
                        ]}
                      >
                        <ThemedText
                          type="smallBold"
                          style={{
                            fontSize: 11,
                            color: picked ? theme.onTint : theme.text,
                          }}
                        >
                          {g}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.extraFormActions}>
                  <Button
                    label="취소"
                    size="small"
                    variant="secondary"
                    onPress={() => setAddingExtra(false)}
                  />
                  <Button
                    label="추가"
                    size="small"
                    disabled={!extraName.trim()}
                    onPress={handleAddExtra}
                  />
                </View>
              </View>
            ) : null}

            {semesterCourses.length === 0 && semesterExtras.length === 0 ? (
              <View style={[styles.emptyBox, insetSurface]}>
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={{ textAlign: "center", fontSize: 12 }}
                >
                  이 학기에 등록된 과목이 없어요.{"\n"}시간표에 과목을 추가하거나
                  위 &apos;과목 직접 추가&apos;로 성적을 입력해 보세요.
                </ThemedText>
              </View>
            ) : (
              <View style={styles.courseList}>
                {semesterCourses.map((course) => {
                  const entry = gpaStore.entries[course.id];
                  const grade = entry?.grade ?? null;
                  const isMajor = entry?.isMajor ?? false;
                  const credits =
                    typeof entry?.creditsOverride === "number"
                      ? entry.creditsOverride
                      : course.credits;
                  const isExpanded = expandedRowId === course.id;

                  return (
                    <View
                      key={course.id}
                      style={[styles.courseRowCard, insetSurface]}
                    >
                      <Pressable
                        onPress={() =>
                          setExpandedRowId(isExpanded ? null : course.id)
                        }
                        style={styles.courseRowTop}
                      >
                        <View
                          style={[
                            styles.colorDot,
                            { backgroundColor: course.color || theme.tint },
                          ]}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <ThemedText
                            type="smallBold"
                            numberOfLines={1}
                            style={{ fontSize: 13 }}
                          >
                            {course.name}
                          </ThemedText>
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            style={{ fontSize: 11 }}
                          >
                            {credits}학점{isMajor ? " · 전공" : ""}
                          </ThemedText>
                        </View>

                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            updateCourseEntry(course.id, { isMajor: !isMajor });
                          }}
                          style={[
                            styles.majorPill,
                            {
                              backgroundColor: isMajor
                                ? theme.tintSoft
                                : theme.backgroundSelected,
                              borderColor: isMajor ? theme.tint : theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{
                              fontSize: 10,
                              color: isMajor ? theme.tint : theme.textSecondary,
                            }}
                          >
                            전공
                          </ThemedText>
                        </Pressable>

                        <View
                          style={[
                            styles.gradeBadge,
                            {
                              backgroundColor: grade
                                ? theme.tint
                                : theme.backgroundSelected,
                              borderColor: grade ? theme.tint : theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{
                              fontSize: 12,
                              color: grade ? theme.onTint : theme.textSecondary,
                            }}
                          >
                            {grade ?? "성적"}
                          </ThemedText>
                          {isExpanded ? (
                            <ChevronUp
                              size={12}
                              color={grade ? theme.onTint : theme.textSecondary}
                            />
                          ) : (
                            <ChevronDown
                              size={12}
                              color={grade ? theme.onTint : theme.textSecondary}
                            />
                          )}
                        </View>
                      </Pressable>

                      {isExpanded ? (
                        <View
                          style={[
                            styles.courseRowExpand,
                            { borderTopColor: theme.border },
                          ]}
                        >
                          <View style={styles.creditStepperRow}>
                            <ThemedText
                              type="small"
                              themeColor="textSecondary"
                              style={{ fontSize: 11 }}
                            >
                              학점 조정
                            </ThemedText>
                            <View style={styles.stepperGroup}>
                              <Pressable
                                onPress={() =>
                                  updateCourseEntry(course.id, {
                                    creditsOverride: adjustCredits(
                                      credits,
                                      -0.5,
                                    ),
                                  })
                                }
                                style={[
                                  styles.stepperBtn,
                                  {
                                    borderColor: theme.border,
                                    backgroundColor: theme.backgroundSelected,
                                  },
                                ]}
                              >
                                <Minus size={12} color={theme.text} />
                              </Pressable>
                              <ThemedText
                                type="smallBold"
                                style={{
                                  fontSize: 12,
                                  minWidth: 42,
                                  textAlign: "center",
                                }}
                              >
                                {credits}학점
                              </ThemedText>
                              <Pressable
                                onPress={() =>
                                  updateCourseEntry(course.id, {
                                    creditsOverride: adjustCredits(
                                      credits,
                                      0.5,
                                    ),
                                  })
                                }
                                style={[
                                  styles.stepperBtn,
                                  {
                                    borderColor: theme.border,
                                    backgroundColor: theme.backgroundSelected,
                                  },
                                ]}
                              >
                                <Plus size={12} color={theme.text} />
                              </Pressable>
                            </View>
                          </View>

                          <View style={styles.gradeChipWrap}>
                            <Pressable
                              onPress={() =>
                                updateCourseEntry(course.id, { grade: null })
                              }
                              style={[
                                styles.gradeChip,
                                {
                                  backgroundColor:
                                    grade === null
                                      ? theme.tint
                                      : theme.backgroundSelected,
                                  borderColor:
                                    grade === null ? theme.tint : theme.border,
                                },
                              ]}
                            >
                              <ThemedText
                                type="smallBold"
                                style={{
                                  fontSize: 11,
                                  color:
                                    grade === null
                                      ? theme.onTint
                                      : theme.textSecondary,
                                }}
                              >
                                미입력
                              </ThemedText>
                            </Pressable>
                            {grades.map((g) => {
                              const picked = grade === g;
                              return (
                                <Pressable
                                  key={g}
                                  onPress={() => {
                                    updateCourseEntry(course.id, { grade: g });
                                    setExpandedRowId(null);
                                  }}
                                  style={[
                                    styles.gradeChip,
                                    {
                                      backgroundColor: picked
                                        ? theme.tint
                                        : theme.backgroundSelected,
                                      borderColor: picked
                                        ? theme.tint
                                        : theme.border,
                                    },
                                  ]}
                                >
                                  <ThemedText
                                    type="smallBold"
                                    style={{
                                      fontSize: 11,
                                      color: picked ? theme.onTint : theme.text,
                                    }}
                                  >
                                    {g}
                                  </ThemedText>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}

                {semesterExtras.map((extra) => {
                  const isExpanded = expandedRowId === extra.id;
                  return (
                    <View
                      key={extra.id}
                      style={[styles.courseRowCard, insetSurface]}
                    >
                      <Pressable
                        onPress={() =>
                          setExpandedRowId(isExpanded ? null : extra.id)
                        }
                        style={styles.courseRowTop}
                      >
                        <View
                          style={[
                            styles.colorDot,
                            { backgroundColor: theme.textSecondary },
                          ]}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <ThemedText
                            type="smallBold"
                            numberOfLines={1}
                            style={{ fontSize: 13 }}
                          >
                            {extra.name}
                          </ThemedText>
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            style={{ fontSize: 11 }}
                          >
                            {extra.credits}학점 · 직접 추가
                            {extra.isMajor ? " · 전공" : ""}
                          </ThemedText>
                        </View>

                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation();
                            updateExtra(extra.id, { isMajor: !extra.isMajor });
                          }}
                          style={[
                            styles.majorPill,
                            {
                              backgroundColor: extra.isMajor
                                ? theme.tintSoft
                                : theme.backgroundSelected,
                              borderColor: extra.isMajor
                                ? theme.tint
                                : theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{
                              fontSize: 10,
                              color: extra.isMajor
                                ? theme.tint
                                : theme.textSecondary,
                            }}
                          >
                            전공
                          </ThemedText>
                        </Pressable>

                        <View
                          style={[
                            styles.gradeBadge,
                            {
                              backgroundColor: extra.grade
                                ? theme.tint
                                : theme.backgroundSelected,
                              borderColor: extra.grade
                                ? theme.tint
                                : theme.border,
                            },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{
                              fontSize: 12,
                              color: extra.grade
                                ? theme.onTint
                                : theme.textSecondary,
                            }}
                          >
                            {extra.grade ?? "성적"}
                          </ThemedText>
                          {isExpanded ? (
                            <ChevronUp
                              size={12}
                              color={
                                extra.grade ? theme.onTint : theme.textSecondary
                              }
                            />
                          ) : (
                            <ChevronDown
                              size={12}
                              color={
                                extra.grade ? theme.onTint : theme.textSecondary
                              }
                            />
                          )}
                        </View>
                      </Pressable>

                      {isExpanded ? (
                        <View
                          style={[
                            styles.courseRowExpand,
                            { borderTopColor: theme.border },
                          ]}
                        >
                          <View style={styles.creditStepperRow}>
                            <View style={styles.stepperGroup}>
                              <Pressable
                                onPress={() =>
                                  updateExtra(extra.id, {
                                    credits: adjustCredits(extra.credits, -0.5),
                                  })
                                }
                                style={[
                                  styles.stepperBtn,
                                  {
                                    borderColor: theme.border,
                                    backgroundColor: theme.backgroundSelected,
                                  },
                                ]}
                              >
                                <Minus size={12} color={theme.text} />
                              </Pressable>
                              <ThemedText
                                type="smallBold"
                                style={{
                                  fontSize: 12,
                                  minWidth: 42,
                                  textAlign: "center",
                                }}
                              >
                                {extra.credits}학점
                              </ThemedText>
                              <Pressable
                                onPress={() =>
                                  updateExtra(extra.id, {
                                    credits: adjustCredits(extra.credits, 0.5),
                                  })
                                }
                                style={[
                                  styles.stepperBtn,
                                  {
                                    borderColor: theme.border,
                                    backgroundColor: theme.backgroundSelected,
                                  },
                                ]}
                              >
                                <Plus size={12} color={theme.text} />
                              </Pressable>
                            </View>

                            <Pressable
                              onPress={() => deleteExtra(extra.id)}
                              style={[
                                styles.iconTextBtn,
                                {
                                  borderColor: theme.danger,
                                  backgroundColor: theme.backgroundSelected,
                                },
                              ]}
                            >
                              <Trash2 size={12} color={theme.danger} />
                              <ThemedText
                                type="smallBold"
                                style={{ fontSize: 11, color: theme.danger }}
                              >
                                삭제
                              </ThemedText>
                            </Pressable>
                          </View>

                          <View style={styles.gradeChipWrap}>
                            <Pressable
                              onPress={() =>
                                updateExtra(extra.id, { grade: null })
                              }
                              style={[
                                styles.gradeChip,
                                {
                                  backgroundColor:
                                    extra.grade === null
                                      ? theme.tint
                                      : theme.backgroundSelected,
                                  borderColor:
                                    extra.grade === null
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
                                    extra.grade === null
                                      ? theme.onTint
                                      : theme.textSecondary,
                                }}
                              >
                                미입력
                              </ThemedText>
                            </Pressable>
                            {grades.map((g) => {
                              const picked = extra.grade === g;
                              return (
                                <Pressable
                                  key={g}
                                  onPress={() => {
                                    updateExtra(extra.id, { grade: g });
                                    setExpandedRowId(null);
                                  }}
                                  style={[
                                    styles.gradeChip,
                                    {
                                      backgroundColor: picked
                                        ? theme.tint
                                        : theme.backgroundSelected,
                                      borderColor: picked
                                        ? theme.tint
                                        : theme.border,
                                    },
                                  ]}
                                >
                                  <ThemedText
                                    type="smallBold"
                                    style={{
                                      fontSize: 11,
                                      color: picked ? theme.onTint : theme.text,
                                    }}
                                  >
                                    {g}
                                  </ThemedText>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            )}

            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.footnote}
            >
              * P는 취득 학점에만 포함되고 평점 계산에서는 제외됩니다. F는 평점에
              0.0으로 반영되며 취득 학점에서는 제외됩니다.
            </ThemedText>
          </ScrollView>
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexShrink: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  scaleToggle: {
    flexDirection: "row",
    borderRadius: Radius.full,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  scaleBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  scrollContent: {
    gap: Spacing.three,
    paddingBottom: Spacing.two,
  },
  summaryBox: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metricsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metricItem: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  metricValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
  },
  bigGpa: {
    fontSize: 22,
    lineHeight: 26,
  },
  mediumGpa: {
    fontSize: 17,
    lineHeight: 22,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
  },
  semesterTabs: {
    flexDirection: "row",
    gap: Spacing.two,
    paddingVertical: 2,
  },
  semesterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  semesterCard: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  semesterCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  progressTrack: {
    height: 6,
    borderRadius: Radius.full,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: Radius.full,
  },
  courseListHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  iconTextBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  extraForm: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  extraFormRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  input: {
    height: 38,
    borderRadius: Radius.small,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  extraFormActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: Spacing.two,
    marginTop: 2,
  },
  emptyBox: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.four,
  },
  courseList: {
    gap: Spacing.two,
  },
  courseRowCard: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: "hidden",
  },
  courseRowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
  },
  colorDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  majorPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  gradeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.small,
    borderWidth: 1,
    minWidth: 56,
    justifyContent: "center",
  },
  courseRowExpand: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  creditStepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepperGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepperBtn: {
    width: 26,
    height: 26,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  gradeChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  gradeChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.small,
    borderWidth: 1,
    minWidth: 38,
    alignItems: "center",
  },
  footnote: {
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
});
