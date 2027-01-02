import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { LiveBanner } from '@/components/gym/start-card';
import { LiveRunBanner } from '@/components/running/start-run-card';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { SectionSkeleton } from '@/components/ui/loading-animation';
import { Spacing } from '@/constants/theme';
import { useBodyWeight } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { useWorkouts } from '@/hooks/use-workouts';
import { RUNNING } from '@/lib/running';
import {
  formatKcal,
  formatMinutes,
  sumWorkouts,
  workoutCalories,
  workoutSummary,
} from '@/lib/workouts';

/** 오늘 화면 운동 카드의 내용: 하고 있는 헬스와 러닝, 오늘 한 운동과 합계 */
export function TodayWorkoutBody({ today }: { today: string }) {
  return (
    <>
      <LiveBanner />
      <LiveRunBanner />
      <TodayWorkouts today={today} />
    </>
  );
}

function TodayWorkouts({ today }: { today: string }) {
  const theme = useTheme();
  const workouts = useWorkouts(today, today);
  const weight = useBodyWeight();

  if (workouts.isPending) return <SectionSkeleton variant="list" />;
  if (workouts.error) {
    return (
      <View style={styles.row}>
        <ThemedText type="small" themeColor="danger" style={styles.body}>
          불러오지 못했습니다.
        </ThemedText>
        <Button
          label="다시 시도"
          variant="secondary"
          size="small"
          onPress={() => workouts.refetch()}
        />
      </View>
    );
  }

  const items = workouts.data;
  if (items.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {'오늘 한 운동이 아직 없습니다. "+"를 눌러 적어 보세요.'}
      </ThemedText>
    );
  }

  const totals = sumWorkouts(items, weight);
  return (
    <View style={styles.list}>
      <ThemedText type="smallBold" themeColor="tint">
        {formatMinutes(totals.minutes)}
        {totals.calories > 0 ? ` · ${formatKcal(totals.calories)}` : ''}
      </ThemedText>
      {items.map((workout) => {
        const kcal = workoutCalories(workout, weight);
        return (
          <Pressable
            key={workout.id}
            accessibilityRole="button"
            accessibilityLabel={`${workout.title} ${workout.exercises || workout.activity === RUNNING ? '자세히 보기' : '수정'}`}
            onPress={() =>
              workout.exercises
                ? router.push({ pathname: '/gym/workout', params: { id: workout.id } })
                : workout.activity === RUNNING
                  ? router.push({ pathname: '/run', params: { id: workout.id } })
                  : router.push({ pathname: '/workouts', params: { editId: workout.id } })
            }
            style={({ pressed }) => [
              styles.row,
              styles.item,
              { borderTopColor: theme.border, opacity: pressed ? 0.6 : 1 },
            ]}>
            <View style={styles.body}>
              <ThemedText type="default" numberOfLines={1}>
                {workout.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {workoutSummary(workout)}
              </ThemedText>
            </View>
            {kcal !== null ? <ThemedText type="smallBold">{formatKcal(kcal)}</ThemedText> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  item: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
});
