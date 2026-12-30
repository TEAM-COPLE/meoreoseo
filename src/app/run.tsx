import { useLocalSearchParams } from 'expo-router';
import { Image as ImageIcon, Pencil, Share2, Trash2, Trophy } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CardTitle, IconButton, StatTile, TileRow, useGold } from '@/components/gym/common';
import { EmptyScreen } from '@/components/gym/empty-screen';
import { leaveToWorkouts, useDeleteAndLeave } from '@/components/gym/use-leave-guard';
import { RouteCard } from '@/components/running/route-card';
import { SplitList } from '@/components/running/split-list';
import { StorySheet } from '@/components/running/story-sheet';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/loading-animation';
import { Card, Screen } from '@/components/ui/screen';
import { WorkoutForm } from '@/components/workout-form';
import { Spacing } from '@/constants/theme';
import { useBodyWeight } from '@/hooks/use-gym';
import { useRuns } from '@/hooks/use-runs';
import { useDeleteWorkout } from '@/hooks/use-workouts';
import { formatDate } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import { formatClock, numberText } from '@/lib/gym';
import { readRoute } from '@/lib/run-routes';
import type { Route } from '@/lib/run-track';
import {
  formatKm,
  formatPace,
  runKindLabel,
  runPlaceLabel,
  shoeTotals,
  type Run,
  type RunHistory,
} from '@/lib/running';
import { canShareImage } from '@/lib/share-image';
import { shareText } from '@/lib/share-text';
import { formatKcal, INTENSITY_LABELS, workoutCalories, type Workout } from '@/lib/workouts';

/** 웹에서 그림으로 바꿀 때 큰따옴표가 작은따옴표로 바뀌어서, 분·초 기호(′ ″)로 쓴다. */
const storyPace = (pace: number) => formatPace(pace).replaceAll("'", '′').replaceAll('"', '″');

/** 러닝 기록 하나를 자세히 보는 화면 */
export default function RunScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { history, rows, isPending, refetch } = useRuns();
  const { leaving, deleteAndLeave } = useDeleteAndLeave();
  const run = history.runs.find((item) => item.id === id);
  const row = id ? rows.get(id) : undefined;

  if (!run || !row) {
    if (leaving) return <EmptyScreen />;
    return isPending ? (
      <EmptyScreen>
        <SkeletonList />
      </EmptyScreen>
    ) : (
      <EmptyScreen text="러닝 기록을 찾을 수 없어요. 지웠거나 다른 운동으로 바꾼 기록이에요.">
        <Button label="운동 화면으로" variant="secondary" onPress={leaveToWorkouts} />
      </EmptyScreen>
    );
  }
  return (
    <RunDetail
      run={run}
      row={row}
      history={history}
      onRefresh={refetch}
      deleteAndLeave={deleteAndLeave}
    />
  );
}

function RunDetail({
  run,
  row,
  history,
  onRefresh,
  deleteAndLeave,
}: {
  run: Run;
  row: Workout;
  history: RunHistory;
  onRefresh: () => Promise<unknown>;
  deleteAndLeave: ReturnType<typeof useDeleteAndLeave>['deleteAndLeave'];
}) {
  const gold = useGold();
  const bodyWeight = useBodyWeight();
  const deleteWorkout = useDeleteWorkout();
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [story, setStory] = useState(false);
  /** 이 기기에서 잰 기록이면 달린 길이 남아 있다 */
  const [route, setRoute] = useState<Route | null>(null);

  useEffect(() => {
    let stale = false;
    void readRoute(run.id).then((saved) => {
      if (!stale) setRoute(saved);
    });
    return () => {
      stale = true;
    };
  }, [run.id]);

  const { detail, km } = run;
  const pace = km ? detail.seconds / km : null;
  const kcal = workoutCalories(row, bodyWeight);
  const hits = history.hits.get(run.id) ?? [];
  const shoe = shoeTotals(history.runs).find((item) => item.name === detail.shoe);
  const facts = [
    formatDate(run.date),
    runKindLabel(detail.kind),
    runPlaceLabel(detail.place),
    INTENSITY_LABELS[row.intensity],
  ].filter(Boolean);

  async function share() {
    const result = await shareText(
      [
        `🏃 ${row.title} · ${formatDate(run.date)}`,
        [km ? formatKm(km) : null, formatClock(detail.seconds), pace ? `${formatPace(pace)}/km` : null]
          .filter(Boolean)
          .join(' · '),
        ...hits.map((hit) => `🏆 ${hit.label} 최고 기록 ${formatClock(hit.seconds)}`),
        '멀어서 앱으로 기록했어요.',
      ].join('\n'),
    );
    if (result === 'copied') setNotice('러닝 기록을 복사했어요. 원하는 곳에 붙여 넣으세요.');
  }

  async function remove() {
    if (
      !(await confirm({
        title: '이 러닝 기록을 지울까요?',
        message: '최고 기록과 신발 거리에서도 빠지고, 되돌릴 수 없어요.',
        confirmLabel: '지우기',
      }))
    ) {
      return;
    }
    try {
      await deleteAndLeave(() => deleteWorkout.mutateAsync(run.id));
    } catch (e) {
      setNotice(errorMessage(e));
    }
  }

  return (
    <Screen
      title={row.title}
      onBack={leaveToWorkouts}
      hideSettings
      onRefresh={onRefresh}
      action={
        <View style={styles.actions}>
          <IconButton icon={Share2} label="기록 공유하기" onPress={() => void share()} />
          <IconButton icon={Pencil} label="기록 고치기" onPress={() => setEditing(true)} />
          <IconButton icon={Trash2} label="기록 지우기" onPress={() => void remove()} />
        </View>
      }>
      {notice ? (
        <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
          {notice}
        </ThemedText>
      ) : null}
      <ThemedText type="small" themeColor="textSecondary">
        {facts.join(' · ')}
      </ThemedText>

      <TileRow>
        <StatTile
          label="거리"
          value={km ? formatKm(km) : '–'}
          note={km ? null : '거리를 적으면 페이스가 보여요'}
        />
        <StatTile label="달린 시간" value={formatClock(detail.seconds)} />
        <StatTile
          label="평균 페이스"
          value={pace ? `${formatPace(pace)}/km` : '–'}
          note={pace ? `시속 ${numberText(3600 / pace, 1)}km` : null}
        />
        <StatTile
          label="소모 칼로리"
          value={kcal === null ? '–' : formatKcal(kcal)}
          note={kcal === null ? '몸무게를 적어 두면 보여요' : null}
        />
        {detail.avgHr || detail.maxHr ? (
          <StatTile
            label={detail.avgHr ? '평균 심박수' : '최고 심박수'}
            value={`${detail.avgHr ?? detail.maxHr}bpm`}
            note={detail.avgHr && detail.maxHr ? `최고 ${detail.maxHr}bpm` : null}
          />
        ) : null}
        {detail.cadence ? (
          <StatTile label="케이던스" value={`${detail.cadence}spm`} note="1분 동안의 걸음 수" />
        ) : null}
        {detail.climb !== undefined ? (
          <StatTile label="오른 높이" value={`${detail.climb.toLocaleString('ko-KR')}m`} />
        ) : null}
        {detail.shoe ? (
          <StatTile
            label="신발"
            value={detail.shoe}
            note={shoe ? `지금까지 ${formatKm(shoe.km)}` : null}
          />
        ) : null}
      </TileRow>

      {canShareImage ? (
        <Button
          label="인스타 스토리 카드 만들기"
          variant="secondary"
          icon={(color) => <ImageIcon size={16} color={color} strokeWidth={2.2} />}
          onPress={() => setStory(true)}
        />
      ) : null}

      {route ? (
        <RouteCard
          route={route}
          note="초록 점에서 출발해 빨간 점에 도착했어요. 달린 길은 이 기기에만 있어요."
        />
      ) : null}

      {hits.length > 0 ? (
        <Card>
          <CardTitle title={`새 최고 기록 ${hits.length}개`} />
          {hits.map((hit) => (
            <View key={hit.key} style={styles.record}>
              <Trophy size={16} color={gold} strokeWidth={2} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">{hit.label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  이전 {formatClock(hit.previous)}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={{ color: gold }}>
                {formatClock(hit.seconds)}
              </ThemedText>
            </View>
          ))}
        </Card>
      ) : null}

      {detail.splits ? (
        <Card>
          <CardTitle title="구간 기록" />
          <SplitList splits={detail.splits} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            막대가 길수록 빨리 달린 구간이에요. 굵은 글자는 1km에 걸린 시간이에요.
          </ThemedText>
        </Card>
      ) : null}

      {row.memo ? (
        <Card>
          <CardTitle title="메모" />
          <ThemedText type="small">{row.memo}</ThemedText>
        </Card>
      ) : null}

      {story ? (
        <StorySheet
          data={{
            title: row.title,
            date: formatDate(run.date),
            km: km ? numberText(km) : null,
            time: formatClock(detail.seconds),
            stats: [
              ...(pace ? [{ label: '평균 페이스', value: storyPace(pace) }] : []),
              ...(detail.avgHr ? [{ label: '평균 심박수', value: `${detail.avgHr}` }] : []),
              ...(kcal !== null ? [{ label: '칼로리', value: formatKcal(kcal) }] : []),
            ],
            record: hits.length > 0 ? `${hits.map((hit) => hit.label).join(', ')} 최고 기록` : null,
            route,
            splits: detail.splits ?? [],
          }}
          onClose={() => setStory(false)}
        />
      ) : null}
      {editing ? (
        <WorkoutForm
          workout={row}
          date={run.date}
          bodyWeight={bodyWeight}
          onClose={() => setEditing(false)}
          onDeleted={leaveToWorkouts}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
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
});
