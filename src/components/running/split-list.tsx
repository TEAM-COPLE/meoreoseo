import { StyleSheet, View } from 'react-native';

import { useChartColor } from '@/components/gym/charts';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock, numberText } from '@/lib/gym';
import { formatPace, type RunSplitJson } from '@/lib/running';

/** 구간마다의 페이스. 막대가 길수록 빨리 뛴 구간이고, 가장 빠른 구간은 진하게 보여 준다. */
export function SplitList({ splits }: { splits: readonly RunSplitJson[] }) {
  const theme = useTheme();
  const color = useChartColor();
  const paces = splits.map((split) => split.seconds / split.km);
  const fastest = Math.min(...paces);
  return (
    <View style={styles.list}>
      {splits.map((split, index) => (
        <View
          key={index}
          accessible
          accessibilityLabel={`${index + 1}번째 구간 ${numberText(split.km)}km, 1km에 ${formatPace(paces[index])}`}
          style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.index}>
            {index + 1}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.km}>
            {numberText(split.km)}km
          </ThemedText>
          <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
            <View
              style={[
                styles.fill,
                {
                  width: `${(fastest / paces[index]) * 100}%`,
                  backgroundColor: color,
                  opacity: paces[index] === fastest ? 1 : 0.5,
                },
              ]}
            />
          </View>
          <ThemedText type="smallBold" style={styles.pace}>
            {formatPace(paces[index])}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.time}>
            {formatClock(split.seconds)}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  index: {
    width: 18,
    fontSize: 12,
    textAlign: 'right',
  },
  km: {
    width: 48,
    fontSize: 12,
  },
  track: {
    flex: 1,
    height: 10,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  fill: {
    height: 10,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  pace: {
    width: 50,
    fontSize: 13,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  time: {
    width: 50,
    fontSize: 12,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
