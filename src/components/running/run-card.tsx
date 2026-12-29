import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { RecordBadge } from '@/components/gym/common';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import type { RunRecordHit } from '@/lib/running';
import { formatKcal, workoutSummary, type Workout } from '@/lib/workouts';

/** 러닝 기록 한 건. 거리와 페이스를 보여 주고, 누르면 자세한 화면이 열린다. */
export function RunCard({
  row,
  kcal,
  hits,
}: {
  row: Workout;
  kcal: number | null;
  /** 이날 새로 세운 최고 기록 */
  hits: readonly RunRecordHit[];
}) {
  return (
    <Card
      accessibilityLabel={`${row.title} 자세히 보기`}
      onPress={() => router.push({ pathname: '/run', params: { id: row.id } })}>
      <View style={styles.top}>
        <View style={styles.flex}>
          <ThemedText type="default" style={styles.title} numberOfLines={1}>
            {row.title}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {workoutSummary(row)}
          </ThemedText>
        </View>
        {kcal !== null ? <ThemedText type="smallBold">{formatKcal(kcal)}</ThemedText> : null}
      </View>
      {hits.length > 0 ? (
        <View style={styles.badges}>
          {hits.map((hit) => (
            <RecordBadge key={hit.key} label={`${hit.label} 최고 기록`} />
          ))}
        </View>
      ) : null}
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
    gap: Spacing.half,
  },
  title: {
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
});
