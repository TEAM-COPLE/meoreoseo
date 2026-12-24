import { CalendarDays, ChevronRight, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GradeCourseForm } from '@/components/study/grade-course-form';
import { GradeSemesterForm } from '@/components/study/grade-semester-form';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card, ListStatus } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Radius, Spacing } from '@/constants/theme';
import {
  useAddGradeCourses,
  useGradeCourses,
  useGradeSettings,
  useLegacyGradeImport,
  useSaveGradeSettings,
} from '@/hooks/use-grades';
import { useTheme } from '@/hooks/use-theme';
import { useAddTimetableSemester, useTimetable } from '@/hooks/use-timetable';
import { errorMessage } from '@/lib/format';
import {
  formatAverage,
  GRADE_LEVELS,
  gradeLabel,
  mainAverage,
  SCHOOL_SEMESTERS,
  sortSemesters,
  summarizeCollege,
  summarizeHigh,
  summarizeMiddle,
  type GpaScale,
  type GradeCourse,
  type GradeLevel,
} from '@/lib/grades';
import { defaultSemesterName } from '@/lib/timetable';

const SCALES = [
  { value: '4.5', label: '4.5 만점' },
  { value: '4.3', label: '4.3 만점' },
] as const;

const FOOTNOTES: Record<GradeLevel, string> = {
  middle:
    '일반 과목은 A=5점부터 E=1점, 체육·예술은 A=3점부터 C=1점으로 바꿔 평균을 내요. 고등학교 입시용 내신 점수는 시·도 교육청마다 계산이 달라요.',
  high: '5등급제 기준이에요. (등급 × 학점)을 모두 더해 학점 합으로 나눠요. 성취도(A~E)만 있는 과목과 P는 평균에서 빠져요.',
  college:
    'P는 취득 학점에만 들어가고 평점에서는 빠져요. F는 0점으로 평점에 들어가고 취득 학점에서는 빠져요.',
};

/** 시간표의 "성적" 버튼으로 들어왔을 때 바로 보여 줄 대학교 학기 */
export type GradesRequest = { semester: string };

/**
 * 공부 탭의 "성적" 부분.
 * 중학생·고등학생은 학년·학기별 내신을, 대학생은 학기별 학점을 정리하고 평균을 본다.
 * 학생 구분은 보여 줄 화면만 바꾸고, 적어 둔 성적은 구분마다 그대로 남는다.
 */
export function GradesPanel({ request }: { request: GradesRequest | null }) {
  useLegacyGradeImport();
  const courses = useGradeCourses();
  const settings = useGradeSettings();
  const saveSettings = useSaveGradeSettings();
  // 이번에 화면에서 고른 구분. 아직 안 골랐으면 저장된 구분을 따른다.
  const [picked, setPicked] = useState<GradeLevel | null>(request ? 'college' : null);
  const level = picked ?? settings.data?.level ?? null;

  if (!courses.data || settings.data === undefined) {
    return (
      <ListStatus
        loading={courses.isLoading || settings.isLoading}
        error={courses.error ?? settings.error}
        empty={false}
        emptyText=""
        onRetry={() => {
          courses.refetch();
          settings.refetch();
        }}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <Card>
        {level === null ? (
          <ThemedText type="smallBold">어떤 학생인가요? 고르면 알맞은 성적표가 나와요.</ThemedText>
        ) : null}
        <Segmented<GradeLevel | ''>
          options={GRADE_LEVELS}
          value={level ?? ''}
          onChange={(next) => {
            if (next === '') return;
            setPicked(next);
            saveSettings.mutate({ level: next });
          }}
        />
        <ThemedText type="small" themeColor="textSecondary">
          구분을 바꿔도 적어 둔 성적은 지워지지 않아요.
        </ThemedText>
      </Card>

      {level !== null ? (
        <LevelGrades
          // 구분이 바뀌면 고른 학기를 처음부터 다시 정한다.
          key={level}
          level={level}
          scale={settings.data?.gpa_scale ?? '4.5'}
          onChangeScale={(gpa_scale) => saveSettings.mutate({ gpa_scale })}
          courses={courses.data}
          initialSemester={level === 'college' ? (request?.semester ?? null) : null}
        />
      ) : null}
    </View>
  );
}

function LevelGrades({
  level,
  scale,
  onChangeScale,
  courses: allCourses,
  initialSemester,
}: {
  level: GradeLevel;
  scale: GpaScale;
  onChangeScale: (scale: GpaScale) => void;
  courses: GradeCourse[];
  initialSemester: string | null;
}) {
  const theme = useTheme();
  const timetable = useTimetable();
  const addSemester = useAddTimetableSemester();
  const add = useAddGradeCourses();
  const [pickedSemester, setPickedSemester] = useState<string | null>(initialSemester);
  const [editing, setEditing] = useState<GradeCourse | 'new' | null>(null);
  const [addingSemester, setAddingSemester] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const courses = useMemo(() => allCourses.filter((c) => c.level === level), [allCourses, level]);

  // 따로 고르지 않았으면 성적이 있는 가장 최근 학기를 보여 준다.
  const lastUsed = sortSemesters(courses.map((c) => c.semester)).at(-1);
  const semester =
    pickedSemester ?? lastUsed ?? (level === 'college' ? defaultSemesterName() : SCHOOL_SEMESTERS[0]);

  const timetableSemesters = level === 'college' ? (timetable.data?.semesters ?? []) : [];
  const semesters =
    level === 'college'
      ? sortSemesters([
          ...courses.map((c) => c.semester),
          ...timetableSemesters.map((s) => s.name),
          semester,
        ])
      : SCHOOL_SEMESTERS;

  const semesterCourses = courses.filter((c) => c.semester === semester);

  // 이 학기 시간표에는 있는데 아직 성적표에 없는 과목
  const matchingIds = new Set(
    timetableSemesters.filter((s) => s.name === semester).map((s) => s.id),
  );
  const importable = (timetable.data?.courses ?? []).filter(
    (t) =>
      matchingIds.has(t.semesterId) &&
      !semesterCourses.some((c) => c.source_id === t.id || c.name === t.name),
  );

  async function importFromTimetable() {
    setImportError(null);
    try {
      await add.mutateAsync(
        importable.map((t) => ({
          level: 'college',
          semester,
          name: t.name,
          kind: 'general',
          credits: t.credits,
          grade: null,
          score: null,
          source_id: t.id,
        })),
      );
    } catch (e) {
      setImportError(errorMessage(e));
    }
  }

  return (
    <>
      <Card>
        <ThemedText type="smallBold">전체 평균</ThemedText>
        <Summary level={level} courses={courses} scale={scale} highlight />
        {level === 'college' ? (
          <Segmented options={SCALES} value={scale} onChange={onChangeScale} />
        ) : null}
      </Card>

      <View style={styles.semesters} accessibilityRole="radiogroup">
        {semesters.map((name) => {
          const selected = name === semester;
          const color = selected ? theme.onTint : theme.text;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => setPickedSemester(name)}
              style={({ pressed }) => [
                styles.semester,
                {
                  backgroundColor: selected ? theme.tint : theme.backgroundElement,
                  borderColor: selected ? theme.tint : theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}>
              <ThemedText type="smallBold" style={{ color }}>
                {name}
              </ThemedText>
              <ThemedText type="small" style={{ color: selected ? color : theme.textSecondary }}>
                {formatAverage(
                  mainAverage(level, courses.filter((c) => c.semester === name), scale),
                )}
              </ThemedText>
            </Pressable>
          );
        })}
        {level === 'college' ? (
          <Button
            label="학기 추가"
            size="small"
            variant="secondary"
            icon={(color) => <Plus size={14} color={color} strokeWidth={2.2} />}
            onPress={() => setAddingSemester(true)}
          />
        ) : null}
      </View>

      <Card>
        <View style={styles.header}>
          <ThemedText type="smallBold" style={styles.flex}>
            {semester} · {semesterCourses.length}과목
          </ThemedText>
          <Button
            label="과목 추가"
            size="small"
            icon={(color) => <Plus size={14} color={color} strokeWidth={2.2} />}
            onPress={() => setEditing('new')}
          />
        </View>
        {semesterCourses.length > 0 ? (
          <Summary level={level} courses={semesterCourses} scale={scale} />
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            아직 적은 과목이 없어요. &apos;과목 추가&apos;를 눌러 성적을 적어 보세요.
          </ThemedText>
        )}
        {semesterCourses.map((course) => (
          <CourseRow key={course.id} course={course} onPress={() => setEditing(course)} />
        ))}
        {importable.length > 0 ? (
          <Button
            label={`시간표에서 ${importable.length}과목 불러오기`}
            size="small"
            variant="secondary"
            icon={(color) => <CalendarDays size={14} color={color} strokeWidth={2} />}
            loading={add.isPending}
            onPress={importFromTimetable}
          />
        ) : null}
        {importError ? (
          <ThemedText type="small" themeColor="danger">
            {importError}
          </ThemedText>
        ) : null}
      </Card>

      <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
        {FOOTNOTES[level]}
      </ThemedText>

      {editing ? (
        <GradeCourseForm
          course={editing === 'new' ? null : editing}
          level={level}
          semester={semester}
          scale={scale}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {addingSemester ? (
        <GradeSemesterForm
          existingSemesters={semesters}
          submitting={addSemester.isPending}
          onAdd={async (name) => {
            await addSemester.mutateAsync({ name, activate: false });
            setPickedSemester(name);
            setAddingSemester(false);
          }}
          onClose={() => setAddingSemester(false)}
        />
      ) : null}
    </>
  );
}

/** 학생 구분에 맞는 평균 세 칸 */
function Summary({
  level,
  courses,
  scale,
  highlight = false,
}: {
  level: GradeLevel;
  courses: GradeCourse[];
  scale: GpaScale;
  highlight?: boolean;
}) {
  const theme = useTheme();
  let items: { label: string; value: string; unit?: string }[];
  if (level === 'middle') {
    const s = summarizeMiddle(courses);
    items = [
      { label: '성취도 평균', value: formatAverage(s.average), unit: '/ 5' },
      { label: '체육·예술', value: formatAverage(s.artsAverage), unit: '/ 3' },
      { label: '원점수 평균', value: formatAverage(s.scoreAverage) },
    ];
  } else if (level === 'high') {
    const s = summarizeHigh(courses);
    items = [
      { label: '평균 등급', value: formatAverage(s.average), unit: '등급' },
      { label: '반영 학점', value: String(s.rankedCredits) },
      { label: '원점수 평균', value: formatAverage(s.scoreAverage) },
    ];
  } else {
    const s = summarizeCollege(courses, scale);
    items = [
      { label: '전체 평점', value: formatAverage(s.average), unit: `/ ${scale}` },
      { label: '전공 평점', value: formatAverage(s.majorAverage), unit: `/ ${scale}` },
      { label: '취득 학점', value: String(s.earnedCredits) },
    ];
  }
  return (
    <View style={styles.summary}>
      {items.map((item, index) => (
        <View key={item.label} style={styles.metric}>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {item.label}
          </ThemedText>
          <View style={styles.metricValue}>
            <ThemedText
              type="smallBold"
              style={[
                highlight ? styles.big : styles.medium,
                highlight && index === 0 && { color: theme.tint },
              ]}>
              {item.value}
            </ThemedText>
            {item.unit && item.value !== '-' ? (
              <ThemedText type="small" themeColor="textSecondary">
                {item.unit}
              </ThemedText>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

function CourseRow({ course, onPress }: { course: GradeCourse; onPress: () => void }) {
  const theme = useTheme();
  const details = [
    course.level !== 'middle' ? `${course.credits}학점` : null,
    course.kind === 'major' ? '전공' : course.kind === 'arts' ? '체육·예술' : null,
    course.score !== null ? `원점수 ${course.score}` : null,
  ].filter(Boolean);
  const grade = gradeLabel(course.level, course.grade);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${course.name} ${grade}, 수정하기`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.course,
        { borderTopColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {course.name}
        </ThemedText>
        {details.length > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {details.join(' · ')}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText
        type="smallBold"
        style={{ color: course.grade === null ? theme.textSecondary : theme.tint }}>
        {grade}
      </ThemedText>
      <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.three,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  semesters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  semester: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  summary: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  metric: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  big: {
    fontSize: 22,
    lineHeight: 28,
  },
  medium: {
    fontSize: 16,
    lineHeight: 22,
  },
  course: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footnote: {
    fontSize: 12,
    lineHeight: 18,
  },
});
