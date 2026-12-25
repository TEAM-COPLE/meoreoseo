import { router, useLocalSearchParams } from 'expo-router';
import {
  BookmarkPlus,
  Ellipsis,
  PartyPopper,
  Pencil,
  RotateCcw,
  Share2,
  Trash2,
  Trophy,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BodyMap } from '@/components/gym/body-map';
import {
  CardTitle,
  GroupBadge,
  IconButton,
  MenuRow,
  Sheet,
  StatTile,
  TileRow,
  useGold,
} from '@/components/gym/common';
import { EmptyScreen } from '@/components/gym/empty-screen';
import { SetLines } from '@/components/gym/set-lines';
import { leaveToWorkouts, useDeleteAndLeave } from '@/components/gym/use-leave-guard';
import { useStartWorkout } from '@/components/gym/use-start-workout';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/loading-animation';
import { Card, Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useBodyWeight, useGymCatalog, useGymHistory } from '@/hooks/use-gym';
import { useDeleteWorkout } from '@/hooks/use-workouts';
import { formatIsoTimeOfDay, type ClockFormat } from '@/lib/clock-format';
import { formatDate, toISODate } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import { formatVolume, sessionTotals, sessionUnit } from '@/lib/gym';
import {
  formatRecord,
  mainMuscle,
  muscleSets,
  RECORD_LABELS,
  type GymHistory,
  type GymWorkout,
} from '@/lib/gym-history';
import { MUSCLE_LABELS } from '@/lib/gym-exercises';
import { workoutReport } from '@/lib/gym-report';
import { shareText } from '@/lib/share-text';
import { formatKcal, formatMinutes, INTENSITY_LABELS, workoutCalories, type Workout } from '@/lib/workouts';

/** 끝낸 헬스 기록 하나를 자세히 보는 화면. 운동을 막 끝냈을 때는 축하 인사도 함께 보여 준다. */
export default function GymWorkoutScreen() {
  const { id, done } = useLocalSearchParams<{ id?: string; done?: string }>();
  const { history, rows, isPending, refetch } = useGymHistory();
  const { leaving, deleteAndLeave } = useDeleteAndLeave();
  const workout = history.workouts.find((item) => item.id === id);
  const row = id ? rows.get(id) : undefined;

  if (!workout || !row) {
    if (leaving) return <EmptyScreen />;
    return isPending ? (
      <EmptyScreen>
        <SkeletonList />
      </EmptyScreen>
    ) : (
      <EmptyScreen text="운동 기록을 찾을 수 없어요. 이미 지웠을 수 있어요.">
        <Button label="운동 화면으로" variant="secondary" onPress={leaveToWorkouts} />
      </EmptyScreen>
    );
  }
  return (
    <WorkoutDetail
      workout={workout}
      row={row}
      history={history}
      justDone={done === '1'}
      onRefresh={refetch}
      deleteAndLeave={deleteAndLeave}
    />
  );
}

function WorkoutDetail({
  workout,
  row,
  history,
  justDone,
  onRefresh,
  deleteAndLeave,
}: {
  workout: GymWorkout;
  row: Workout;
  history: GymHistory;
  justDone: boolean;
  onRefresh: () => Promise<unknown>;
  deleteAndLeave: ReturnType<typeof useDeleteAndLeave>['deleteAndLeave'];
}) {
  const gold = useGold();
  const catalog = useGymCatalog();
  const start = useStartWorkout();
  const bodyWeight = useBodyWeight();
  const deleteWorkout = useDeleteWorkout();
  const { format: clockFormat } = useClockFormat();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const { exercises } = workout;
  const totals = sessionTotals(exercises);
  const unit = sessionUnit(exercises);
  const records = history.records.get(workout.id) ?? [];
  const muscles = muscleSets(exercises, catalog);
  const kcal = workoutCalories(row, bodyWeight);
  const before = previousSame(history, workout);
  const change = before ? totals.volume - sessionTotals(before.exercises).volume : 0;
  const groups = [...new Set(exercises.flatMap((entry) => entry.group ?? []))];

  async function share() {
    setMenuOpen(false);
    const result = await shareText(workoutReport(workout, records));
    if (result === 'copied') setNotice('운동 기록을 복사했어요. 원하는 곳에 붙여 넣으세요.');
  }

  async function remove() {
    if (
      !(await confirm({
        title: '이 운동 기록을 지울까요?',
        message: '세트와 최고 기록에서도 빠지고, 되돌릴 수 없어요.',
        confirmLabel: '지우기',
      }))
    ) {
      return;
    }
    setMenuOpen(false);
    try {
      await deleteAndLeave(() => deleteWorkout.mutateAsync(workout.id));
    } catch (e) {
      setNotice(errorMessage(e));
    }
  }

  return (
    <Screen
      title={workout.title || '헬스'}
      onBack={leaveToWorkouts}
      hideSettings
      onRefresh={onRefresh}
      action={
        <View style={styles.actions}>
          <IconButton icon={Share2} label="기록 공유하기" onPress={() => void share()} />
          <IconButton icon={Ellipsis} label="더 보기" onPress={() => setMenuOpen(true)} />
        </View>
      }>
      {justDone ? (
        <Card style={styles.cheer}>
          <PartyPopper size={30} color={gold} strokeWidth={1.8} />
          <ThemedText style={styles.cheerText}>수고했어요!</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {history.workouts.length - history.workouts.indexOf(workout)}번째 근력 운동을 끝냈어요.
          </ThemedText>
        </Card>
      ) : null}
      {notice ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {notice}
        </ThemedText>
      ) : null}

      <View style={styles.when}>
        <ThemedText type="small" themeColor="textSecondary">
          {formatDate(workout.date)}
          {timeRange(row, clockFormat)} · {INTENSITY_LABELS[row.intensity]}
        </ThemedText>
      </View>

      <TileRow>
        <StatTile
          label="운동 시간"
          value={workout.minutes > 0 ? formatMinutes(workout.minutes) : '–'}
          note={row.duration_minutes ? null : '세트 수로 어림한 시간'}
        />
        <StatTile
          label="볼륨"
          value={formatVolume(totals.volume, unit)}
          note={
            before && change !== 0
              ? `지난번보다 ${change > 0 ? '+' : '−'}${formatVolume(Math.abs(change), unit)}`
              : null
          }
        />
        <StatTile label="세트" value={`${totals.sets}세트`} note={`${totals.exercises}종목`} />
        <StatTile
          label="소모 칼로리"
          value={kcal === null ? '–' : formatKcal(kcal)}
          note={kcal === null ? '몸무게를 적어 두면 보여요' : null}
        />
      </TileRow>

      {records.length > 0 ? (
        <Card>
          <CardTitle title={`새 최고 기록 ${records.length}개`} />
          {records.map((hit) => (
            <View key={`${hit.entryIndex}-${hit.kind}`} style={styles.record}>
              <Trophy size={16} color={gold} strokeWidth={2} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">{hit.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  {RECORD_LABELS[hit.kind]} · 이전 {formatRecord(hit.kind, hit.previous, hit.tracking, hit.unit)}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={{ color: gold }}>
                {formatRecord(hit.kind, hit.value, hit.tracking, hit.unit)}
              </ThemedText>
            </View>
          ))}
        </Card>
      ) : null}

      {exercises.map((entry, index) => {
        const muscle = mainMuscle(entry, catalog);
        return (
          <Card key={index}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${entry.name} 지난 기록 보기`}
              onPress={() =>
                router.push({ pathname: '/gym/exercise', params: { key: entry.exercise } })
              }
              style={({ pressed }) => [styles.exercise, { opacity: pressed ? 0.6 : 1 }]}>
              {entry.group ? <GroupBadge group={groups.indexOf(entry.group) + 1} /> : null}
              <ThemedText style={styles.exerciseName}>{entry.name}</ThemedText>
              {muscle ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  {MUSCLE_LABELS[muscle]}
                </ThemedText>
              ) : null}
            </Pressable>
            {entry.memo ? (
              <ThemedText type="small" themeColor="textSecondary">
                {entry.memo}
              </ThemedText>
            ) : null}
            <SetLines entry={entry} records={records.filter((hit) => hit.entryIndex === index)} />
          </Card>
        );
      })}

      {muscles.size > 0 ? (
        <Card>
          <CardTitle title="쓴 근육" />
          <BodyMap sets={muscles} scale="session" />
        </Card>
      ) : null}

      {row.memo ? (
        <Card>
          <CardTitle title="메모" />
          <ThemedText type="small">{row.memo}</ThemedText>
        </Card>
      ) : null}

      {exercises.length > 0 ? (
        <Button
          label="이 운동 다시 하기"
          disabled={!start.ready}
          icon={(color) => <RotateCcw size={15} color={color} strokeWidth={2.2} />}
          onPress={() => start.repeat(workout.title, exercises)}
        />
      ) : null}

      {menuOpen ? (
        <Sheet title={workout.title || '헬스'} onClose={() => setMenuOpen(false)}>
          <View>
            <MenuRow
              icon={Pencil}
              label="기록 고치기"
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/gym/session', params: { id: workout.id } });
              }}
            />
            <MenuRow
              icon={BookmarkPlus}
              label="루틴으로 저장"
              description="같은 종목과 세트로 언제든 다시 시작할 수 있어요."
              onPress={() => {
                setMenuOpen(false);
                router.push({ pathname: '/gym/routine', params: { from: workout.id } });
              }}
            />
            <MenuRow icon={Share2} label="기록 공유하기" onPress={() => void share()} />
            <MenuRow icon={Trash2} label="기록 지우기" danger onPress={() => void remove()} />
          </View>
        </Sheet>
      ) : null}
    </Screen>
  );
}

/** 같은 루틴(루틴이 없으면 같은 제목)으로 바로 전에 한 운동 */
function previousSame(history: GymHistory, workout: GymWorkout): GymWorkout | null {
  const index = history.workouts.indexOf(workout);
  return (
    history.workouts
      .slice(index + 1)
      .find((item) =>
        workout.routineId
          ? item.routineId === workout.routineId
          : item.routineId === null && item.title === workout.title,
      ) ?? null
  );
}

/** 시작과 끝 시각. 적혀 있지 않으면 빈 글자 */
function timeRange(row: Workout, format: ClockFormat): string {
  if (!row.started_at || !row.ended_at) return '';
  const nextDay = toISODate(new Date(row.started_at)) !== toISODate(new Date(row.ended_at));
  return ` · ${formatIsoTimeOfDay(row.started_at, format)} ~ ${nextDay ? '다음 날 ' : ''}${formatIsoTimeOfDay(row.ended_at, format)}`;
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  cheer: {
    alignItems: 'center',
  },
  cheerText: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '800',
  },
  when: {
    flexDirection: 'row',
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  record: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  exercise: {
    gap: 1,
  },
  exerciseName: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
  },
});
