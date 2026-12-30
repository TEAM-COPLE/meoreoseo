import { Redirect, router, useLocalSearchParams } from 'expo-router';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  NotebookPen,
  Plus,
  type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { BodyProfileForm } from '@/components/body-profile-form';
import { ExercisesPanel } from '@/components/gym/exercises-panel';
import { InsightsPanel } from '@/components/gym/insights-panel';
import { RoutinesPanel } from '@/components/gym/routines-panel';
import { OutboxNotice, StartCard } from '@/components/gym/start-card';
import { GymWorkoutCard } from '@/components/gym/workout-card';
import { RunCard } from '@/components/running/run-card';
import { RunningPanel } from '@/components/running/running-panel';
import { StartRunCard } from '@/components/running/start-run-card';
import { ProgressBar } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { openDatePicker } from '@/components/ui/date-picker-modal';
import { PanelTransition } from '@/components/ui/panel-transition';
import { Card, ListStatus, Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { WorkoutForm } from '@/components/workout-form';
import { Radius, Spacing } from '@/constants/theme';
import { useBodyWeight, useGymHistory } from '@/hooks/use-gym';
import { useRuns } from '@/hooks/use-runs';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { useBodyProfile, useWorkouts } from '@/hooks/use-workouts';
import { addDays, dayOf, formatDate, weekdayOf } from '@/lib/dates';
import { weekStartOf } from '@/lib/gym-history';
import { flushGymStore } from '@/lib/gym-store';
import { queryClient } from '@/lib/query';
import { RUNNING } from '@/lib/running';
import {
  CATEGORY_LABELS,
  dailyEnergy,
  formatKcal,
  formatMinutes,
  setsLabel,
  sumWorkouts,
  workoutCalories,
  workoutSummary,
  type BodyProfile,
  type Workout,
} from '@/lib/workouts';

/** 오늘 화면으로 돌아간다. 이 화면을 주소로 바로 연 경우에는 돌아갈 곳이 없으므로 새로 연다. */
function leave() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

type Section = 'log' | 'routines' | 'exercises' | 'insights';

const SECTIONS: readonly { value: Section; label: string; icon: LucideIcon }[] = [
  { value: 'log', label: '기록', icon: NotebookPen },
  { value: 'routines', label: '루틴', icon: ClipboardList },
  { value: 'exercises', label: '종목', icon: Dumbbell },
  { value: 'insights', label: '분석', icon: BarChart3 },
];

type Insight = 'gym' | 'run';

const INSIGHTS: readonly { value: Insight; label: string }[] = [
  { value: 'gym', label: '헬스' },
  { value: 'run', label: '러닝' },
];

/**
 * 운동 기록 화면. 오늘 화면의 운동 카드나 웹 왼쪽 메뉴에서 연다.
 * - 기록: 날짜별로 운동을 적고, 소모 칼로리와 하루에 쓰는 칼로리(기초대사량 + 활동 + 운동)를 본다
 * - 루틴·종목·분석: 헬스(근력 운동)를 세트까지 자세히 적고 돌아본다 (components/gym)
 * - 러닝은 분석 탭의 러닝 칸과 자세히 보기 화면(app/run.tsx)에서 돌아본다 (components/running)
 */
export default function WorkoutsScreen() {
  const { add, editId, section } = useLocalSearchParams<{
    add?: string;
    editId?: string;
    section?: string;
  }>();
  return <WorkoutsView add={add} editId={editId} section={section} onBack={leave} />;
}

/**
 * 운동 화면의 내용. 휴대폰 하단 탭(app-tabs.tsx)에서도 이걸 그대로 쓴다.
 * 탭에서는 뒤로 갈 곳이 없으므로 onBack 을 넘기지 않는다. 주소의 add·editId 도 넘기지 않는다.
 * (같은 이름의 값이 할 일·일정 탭에서 쓰여서, 읽으면 운동 양식까지 함께 열린다.)
 */
export function WorkoutsView({
  add,
  editId,
  section: firstSection,
  onBack,
}: {
  add?: string;
  editId?: string;
  /** 처음에 열어 둘 칸. 예: /workouts?section=routines */
  section?: string;
  onBack?: () => void;
}) {
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 960;
  const today = useTodayISO();
  // 고르지 않았으면(null) 항상 오늘. 자정이 지나도 저절로 새 오늘을 따라간다.
  const [picked, setPicked] = useState<string | null>(null);
  const selected = picked ?? today;
  const weekStart = weekStartOf(selected);
  const workouts = useWorkouts(weekStart, addDays(weekStart, 6));
  const profile = useBodyProfile();
  const { history } = useGymHistory();
  const { history: runHistory } = useRuns();
  const [section, setSection] = useState<Section>(
    () => SECTIONS.find((item) => item.value === firstSection)?.value ?? 'log',
  );
  const [editing, setEditing] = useState<Workout | 'new' | 'new-run' | null>(null);
  // 고르지 않았으면 기록이 있는 쪽을 보여 준다.
  const [pickedInsight, setPickedInsight] = useState<Insight | null>(null);
  const insight =
    pickedInsight ??
    (history.workouts.length === 0 && runHistory.runs.length > 0 ? 'run' : 'gym');
  const [profileOpen, setProfileOpen] = useState(false);

  // 오늘 화면에서 "+"나 운동 이름을 눌러 들어온 경우, 주소에 담긴 값으로 양식을 바로 연다.
  const paramKey = add || editId ? `${add ?? ''}|${editId ?? ''}` : '';
  const [dismissedParamKey, setDismissedParamKey] = useState('');
  const paramEditing: Workout | 'new' | null =
    paramKey && paramKey !== dismissedParamKey
      ? add
        ? 'new'
        : ((workouts.data ?? []).find((w) => w.id === editId) ?? null)
      : null;
  const activeEditing = editing ?? paramEditing;

  function closeForm() {
    setEditing(null);
    if (paramKey) {
      setDismissedParamKey(paramKey);
      router.setParams({ add: '', editId: '' });
    }
  }

  const bodyWeight = useBodyWeight();
  const dayList = useMemo(
    () => (workouts.data ?? []).filter((w) => w.workout_date === selected),
    [workouts.data, selected],
  );
  const dayTotals = sumWorkouts(dayList, bodyWeight);

  // 종목·세트로 적은 헬스 기록은 전용 화면에서 보고 고친다.
  if (paramEditing && paramEditing !== 'new' && paramEditing.exercises) {
    return <Redirect href={{ pathname: '/gym/workout', params: { id: paramEditing.id } }} />;
  }
  return (
    <Screen
      title="운동"
      wide={isWideWeb}
      onBack={onBack}
      onRefresh={() =>
        Promise.all([
          workouts.refetch(),
          profile.refetch(),
          flushGymStore(),
          ...['gym-history', 'runs', 'gym-routines', 'gym-exercises', 'gym-settings', 'body-logs'].map(
            (key) => queryClient.invalidateQueries({ queryKey: [key] }),
          ),
        ])
      }
      action={
        section === 'log' ? (
          <Button
            label="추가"
            icon={(color) => <Plus size={14} color={color} strokeWidth={2.4} />}
            size="small"
            onPress={() => setEditing('new')}
          />
        ) : undefined
      }>
      <Segmented options={SECTIONS} value={section} onChange={setSection} singleLine />
      <PanelTransition
        transitionKey={section}
        orderedKeys={SECTIONS.map((item) => item.value)}
        style={styles.stackCol}>
        <OutboxNotice />
        {section === 'routines' ? <RoutinesPanel wide={isWideWeb} /> : null}
        {section === 'exercises' ? <ExercisesPanel /> : null}
        {section === 'insights' ? (
          <>
            <Segmented options={INSIGHTS} value={insight} onChange={setPickedInsight} singleLine />
            {insight === 'gym' ? (
              <InsightsPanel wide={isWideWeb} />
            ) : (
              <RunningPanel wide={isWideWeb} onAdd={() => setEditing('new-run')} />
            )}
          </>
        ) : null}
        {section === 'log' ? (
          <View style={isWideWeb ? styles.webSplit : styles.stackCol}>
            {isWideWeb ? null : <StartCard date={selected} today={today} />}
            {!isWideWeb && selected === today ? (
              <StartRunCard onAdd={() => setEditing('new-run')} />
            ) : null}
            <View style={isWideWeb ? styles.webSide : styles.stackCol}>
              <WeekCard
                weekStart={weekStart}
                selected={selected}
                today={today}
                list={workouts.data ?? []}
                bodyWeight={bodyWeight}
                onSelect={(iso) => setPicked(iso === today ? null : iso)}
              />
              {isWideWeb ? (
                <EnergyCard
                  query={profile}
                  workoutKcal={dayTotals.calories}
                  year={Number(selected.slice(0, 4))}
                  onEdit={() => setProfileOpen(true)}
                />
              ) : null}
            </View>

            <View style={isWideWeb ? styles.webMain : styles.stackCol}>
              {isWideWeb ? <StartCard date={selected} today={today} /> : null}
              {isWideWeb && selected === today ? (
                <StartRunCard onAdd={() => setEditing('new-run')} />
              ) : null}
              <View style={styles.dayHeader}>
                <ThemedText type="default" style={styles.dayTitle}>
                  {selected === today ? `오늘 · ${formatDate(selected)}` : formatDate(selected)}
                </ThemedText>
                {dayList.length > 0 ? (
                  <ThemedText type="smallBold" themeColor="textSecondary">
                    {formatMinutes(dayTotals.minutes)}
                    {dayTotals.calories > 0 ? ` · ${formatKcal(dayTotals.calories)}` : ''}
                  </ThemedText>
                ) : null}
              </View>

              <ListStatus
                loading={workouts.isPending}
                error={workouts.error}
                empty={dayList.length === 0}
                emptyText={
                  '이날 적은 운동이 없어요. 헬스는 위에서 시작하고, 달리기나 축구 같은 운동은 "+ 추가"로 적어 보세요.'
                }
                onRetry={() => workouts.refetch()}
              />

              {dayList.map((workout) =>
                workout.exercises ? (
                  <GymWorkoutCard
                    key={workout.id}
                    row={workout}
                    exercises={workout.exercises}
                    kcal={workoutCalories(workout, bodyWeight)}
                    records={history.records.get(workout.id)?.length ?? 0}
                  />
                ) : workout.activity === RUNNING ? (
                  <RunCard
                    key={workout.id}
                    row={workout}
                    kcal={workoutCalories(workout, bodyWeight)}
                    hits={runHistory.hits.get(workout.id) ?? []}
                  />
                ) : (
                  <WorkoutCard
                    key={workout.id}
                    workout={workout}
                    bodyWeight={bodyWeight}
                    onPress={() => setEditing(workout)}
                  />
                ),
              )}

              {!isWideWeb ? (
                <EnergyCard
                  query={profile}
                  workoutKcal={dayTotals.calories}
                  year={Number(selected.slice(0, 4))}
                  onEdit={() => setProfileOpen(true)}
                />
              ) : null}
            </View>
          </View>
        ) : null}
      </PanelTransition>

      {activeEditing ? (
        <WorkoutForm
          key={typeof activeEditing === 'string' ? activeEditing : activeEditing.id}
          workout={typeof activeEditing === 'string' ? null : activeEditing}
          startWith={activeEditing === 'new-run' ? RUNNING : undefined}
          date={selected}
          bodyWeight={bodyWeight}
          onClose={closeForm}
        />
      ) : null}
      {profileOpen ? (
        <BodyProfileForm profile={profile.data ?? null} onClose={() => setProfileOpen(false)} />
      ) : null}
    </Screen>
  );
}

/** 한 주의 날짜 줄과 합계. 날짜를 누르면 그날 기록이 보이고, 가운데 글자를 누르면 달력이 열린다. */
function WeekCard({
  weekStart,
  selected,
  today,
  list,
  bodyWeight,
  onSelect,
}: {
  weekStart: string;
  selected: string;
  today: string;
  list: readonly Workout[];
  bodyWeight: number | null;
  onSelect: (iso: string) => void;
}) {
  const theme = useTheme();
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = days[6];
  const activeDays = new Set(list.map((w) => w.workout_date));
  const totals = sumWorkouts(list, bodyWeight);

  async function pickDate() {
    const result = await openDatePicker({ title: '날짜 고르기', initialDate: selected });
    if (result.kind === 'select') onSelect(result.iso > today ? today : result.iso);
  }

  function moveWeek(amount: number) {
    const next = addDays(selected, amount * 7);
    onSelect(next > today ? today : next);
  }

  return (
    <Card>
      <View style={styles.weekHeader}>
        <ArrowButton label="지난주" Icon={ChevronLeft} onPress={() => moveWeek(-1)} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="달력에서 날짜 고르기"
          hitSlop={8}
          onPress={pickDate}
          style={({ pressed }) => pressed && styles.pressed}>
          <ThemedText type="smallBold">
            {formatDate(weekStart).slice(0, -4)} – {formatDate(weekEnd).slice(0, -4)}
          </ThemedText>
        </Pressable>
        <ArrowButton
          label="다음 주"
          Icon={ChevronRight}
          disabled={weekEnd >= today}
          onPress={() => moveWeek(1)}
        />
      </View>

      <View style={styles.weekRow}>
        {days.map((iso) => {
          const isSelected = iso === selected;
          const color = isSelected ? theme.onTint : theme.text;
          return (
            <Pressable
              key={iso}
              accessibilityRole="button"
              accessibilityLabel={`${formatDate(iso)}${activeDays.has(iso) ? ', 운동함' : ''}`}
              accessibilityState={{ selected: isSelected, disabled: iso > today }}
              disabled={iso > today}
              onPress={() => onSelect(iso)}
              style={({ pressed }) => [
                styles.weekDay,
                {
                  backgroundColor: isSelected ? theme.tint : 'transparent',
                  borderColor: iso === today ? theme.tint : 'transparent',
                  opacity: iso > today ? 0.35 : pressed ? 0.6 : 1,
                },
              ]}>
              <ThemedText type="small" style={{ color: isSelected ? color : theme.textSecondary }}>
                {weekdayOf(iso)}
              </ThemedText>
              <ThemedText type="smallBold" style={{ color }}>
                {dayOf(iso)}
              </ThemedText>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: activeDays.has(iso) ? color : 'transparent' },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <ThemedText type="small" themeColor="textSecondary">
        {totals.count === 0
          ? '이 주에는 아직 기록이 없어요.'
          : `이 주 ${activeDays.size}일 운동 · ${formatMinutes(totals.minutes)}${
              totals.calories > 0 ? ` · ${formatKcal(totals.calories)}` : ''
            }`}
      </ThemedText>
    </Card>
  );
}

function ArrowButton({
  label,
  Icon,
  disabled = false,
  onPress,
}: {
  label: string;
  Icon: LucideIcon;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        {
          backgroundColor: theme.backgroundSelected,
          opacity: disabled ? 0.35 : pressed ? 0.7 : 1,
        },
      ]}>
      <Icon size={17} color={theme.text} strokeWidth={2} />
    </Pressable>
  );
}

/** 운동 기록 한 건. 누르면 수정 양식이 열린다. */
function WorkoutCard({
  workout,
  bodyWeight,
  onPress,
}: {
  workout: Workout;
  bodyWeight: number | null;
  onPress: () => void;
}) {
  const kcal = workoutCalories(workout, bodyWeight);
  return (
    <Card onPress={onPress} accessibilityLabel={`${workout.title} 수정`}>
      <View style={styles.cardTop}>
        <View style={styles.cardBody}>
          <ThemedText type="default" style={styles.cardTitle} numberOfLines={1}>
            {workout.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {CATEGORY_LABELS[workout.category]} · {workoutSummary(workout)}
          </ThemedText>
        </View>
        {kcal !== null ? <ThemedText type="smallBold">{formatKcal(kcal)}</ThemedText> : null}
      </View>
      {workout.sets.length > 0 ? (
        <ThemedText type="small">{setsLabel(workout.sets)}</ThemedText>
      ) : null}
      {workout.memo ? (
        <ThemedText type="small" themeColor="textSecondary">
          {workout.memo}
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** 고른 날에 쓴 칼로리: 기초대사량 + 평소 활동 + 운동 */
function EnergyCard({
  query,
  workoutKcal,
  year,
  onEdit,
}: {
  query: {
    data: BodyProfile | null | undefined;
    isPending: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  workoutKcal: number;
  year: number;
  onEdit: () => void;
}) {
  const theme = useTheme();
  if (query.isPending) return null;

  if (query.error && !query.data) {
    return (
      <Card>
        <ThemedText type="small" themeColor="danger">
          신체 정보를 불러오지 못했습니다.
        </ThemedText>
        <View style={styles.buttonRow}>
          <Button
            label="다시 시도"
            variant="secondary"
            size="small"
            onPress={() => query.refetch()}
          />
        </View>
      </Card>
    );
  }

  if (!query.data) {
    return (
      <Card>
        <ThemedText type="smallBold">하루에 쓰는 칼로리</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          키와 몸무게를 적으면 기초대사량과 운동으로 쓴 칼로리를 계산해 드려요.
        </ThemedText>
        <View style={styles.buttonRow}>
          <Button label="신체 정보 적기" size="small" onPress={onEdit} />
        </View>
      </Card>
    );
  }

  const energy = dailyEnergy(query.data, workoutKcal, year);
  const rows = [
    { label: '기초대사량', value: energy.basal },
    { label: '평소 활동', value: energy.living },
    { label: '운동', value: energy.workout },
  ];
  return (
    <Card>
      <View style={styles.dayHeader}>
        <ThemedText type="smallBold">하루에 쓰는 칼로리</ThemedText>
        <Button label="신체 정보" variant="secondary" size="small" onPress={onEdit} />
      </View>
      <ThemedText type="default" style={styles.bigMetric}>
        약 {formatKcal(energy.total)}
      </ThemedText>
      {rows.map((row) => (
        <View key={row.label} style={styles.energyRow}>
          <View style={styles.dayHeader}>
            <ThemedText type="small" themeColor="textSecondary">
              {row.label}
            </ThemedText>
            <ThemedText type="smallBold">{formatKcal(row.value)}</ThemedText>
          </View>
          <ProgressBar ratio={row.value / energy.total} color={theme.tint} />
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        공식으로 계산한 추정값이라 실제와 다를 수 있어요. 운동 칼로리는 가만히 있을 때보다 더 쓴
        만큼만 계산해요.
      </ThemedText>
    </Card>
  );
}

const styles = StyleSheet.create({
  stackCol: {
    gap: Spacing.three,
  },
  webSplit: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  webSide: {
    width: 340,
    gap: Spacing.three,
    ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 24 } as unknown as ViewStyle) : null),
  },
  webMain: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekRow: {
    flexDirection: 'row',
    gap: 2,
  },
  weekDay: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.one + 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 1,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 2,
  },
  arrow: {
    width: 32,
    height: 32,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  dayTitle: {
    fontWeight: '700',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
  cardTitle: {
    fontWeight: '600',
  },
  buttonRow: {
    flexDirection: 'row',
  },
  bigMetric: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
  },
  energyRow: {
    gap: Spacing.one,
  },
});
