import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { isWorkingSet, setLabel, trackingOf } from '@/lib/gym';
import { topSet, type GymWorkout } from '@/lib/gym-history';
import { formatKcal, workoutSummary, type Workout } from '@/lib/workouts';

import { RecordBadge } from './common';

/** 카드에 이름까지 보여 줄 종목 수 */
const MAX_LINES = 6;

/** 헬스 기록 한 건. 종목마다 세트 수와 가장 잘한 세트를 보여 주고, 누르면 자세한 화면이 열린다. */
export function GymWorkoutCard({
  row,
  exercises,
  kcal,
  records,
}: {
  row: Workout;
  exercises: GymWorkout['exercises'];
  kcal: number | null;
  /** 이날 새로 세운 최고 기록 수 */
  records: number;
}) {
  return (
    <Card
      accessibilityLabel={`${row.title} 자세히 보기`}
      onPress={() => router.push({ pathname: '/gym/workout', params: { id: row.id } })}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <ThemedText type="default" style={styles.title} numberOfLines={1}>
            {row.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            헬스 · {workoutSummary(row)}
          </ThemedText>
        </View>
        {kcal !== null ? <ThemedText type="smallBold">{formatKcal(kcal)}</ThemedText> : null}
      </View>
      <View style={styles.lines}>
        {exercises.slice(0, MAX_LINES).map((entry, index) => {
          const best = topSet(entry);
          return (
            <View key={index} style={styles.line}>
              <ThemedText type="small" numberOfLines={1} style={styles.flex}>
                {entry.name}
                <ThemedText type="small" themeColor="textSecondary">
                  {'  '}
                  {entry.sets.filter(isWorkingSet).length}세트
                </ThemedText>
              </ThemedText>
              {best ? (
                <ThemedText type="small" style={styles.best}>
                  {setLabel(best, trackingOf(entry), entry.unit ?? 'kg')}
                </ThemedText>
              ) : null}
            </View>
          );
        })}
        {exercises.length > MAX_LINES ? (
          <ThemedText type="small" themeColor="textSecondary">
            그리고 {exercises.length - MAX_LINES}종목 더
          </ThemedText>
        ) : null}
      </View>
      {records > 0 ? <RecordBadge label={`새 최고 기록 ${records}개`} /> : null}
      {row.memo ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {row.memo}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontWeight: '600',
  },
  lines: {
    gap: 3,
  },
  line: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  best: {
    fontVariant: ['tabular-nums'],
  },
});
