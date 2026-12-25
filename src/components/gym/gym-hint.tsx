import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { todayISO } from '@/lib/dates';
import { gymStore } from '@/lib/gym-store';

import { openLiveSession } from './open-live';
import { useStartWorkout } from './use-start-workout';

/** 간단 양식에서 근력 운동을 고른 사람에게, 세트까지 자세히 적는 헬스 기록을 알려 준다. */
export function GymHint({ date, onLeave }: { date: string; onLeave: () => void }) {
  const theme = useTheme();
  const start = useStartWorkout();
  const canStart = date === todayISO();

  function startNow() {
    onLeave();
    if (gymStore().live) openLiveSession();
    else start.blank();
  }

  return (
    <View style={[styles.box, { backgroundColor: theme.tintSoft }]}>
      <ThemedText type="small">
        헬스장에서 여러 종목을 했다면 헬스 기록을 써 보세요. 종목마다 세트를 적고, 지난 기록과 최고
        기록을 함께 볼 수 있어요.
      </ThemedText>
      <View style={styles.buttons}>
        {canStart ? (
          <Button
            label="헬스 시작하기"
            size="small"
            disabled={!start.ready}
            onPress={startNow}
          />
        ) : null}
        <Button
          label="끝난 헬스 적기"
          size="small"
          variant="secondary"
          onPress={() => {
            onLeave();
            router.push({ pathname: '/gym/session', params: { mode: 'log', date } });
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    padding: 12,
    gap: Spacing.two,
    borderRadius: Radius.medium,
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
