import { StyleSheet, View } from 'react-native';

import { ProgressBar, useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { formatClock } from '@/lib/gym';
import { adjustRest, clearRest, type RestTimer } from '@/lib/gym-store';

/** 세트 사이에 쉬는 시간. 화면 아래에 떠 있다. */
export function RestBar({ rest, next }: { rest: RestTimer; next: string | null }) {
  const now = useNow(true, 250);
  const left = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  return (
    <View style={styles.wrapper}>
      <ProgressBar ratio={left / rest.total} />
      {next ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.next}>
          다음 · {next}
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        <ThemedText style={styles.time} accessibilityLabel={`쉬는 시간 ${left}초 남음`}>
          {formatClock(left)}
        </ThemedText>
        <Button label="−15" size="small" variant="secondary" onPress={() => adjustRest(-15)} style={styles.step} />
        <Button label="+15" size="small" variant="secondary" onPress={() => adjustRest(15)} style={styles.step} />
        <Button label="건너뛰기" size="small" onPress={clearRest} style={styles.step} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  time: {
    flex: 1,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  next: {
    fontSize: 13,
    lineHeight: 18,
  },
  step: {
    paddingHorizontal: 11,
  },
});
