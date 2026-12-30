import { router } from 'expo-router';
import { ChevronRight, Footprints, HeartPulse, Timer } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CardTitle } from '@/components/gym/common';
import { useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { formatClock, numberText } from '@/lib/gym';
import { healthSupported } from '@/lib/health-connect';
import { activeSeconds, isRunning, loadLiveRun, useLiveRun, type LiveRun } from '@/lib/live-run';
import { locationSupported } from '@/lib/run-location';

const openLiveRun = () => router.push('/run-live');

/** 재고 있는 러닝으로 돌아가는 띠. 재고 있지 않으면 아무것도 보이지 않는다. */
export function LiveRunBanner() {
  const run = useMyLiveRun();
  return run ? <LiveRunRow run={run} /> : null;
}

/** 재고 있는 러닝. 앱을 다시 켰으면 기기에서 읽어 온다. */
function useMyLiveRun(): LiveRun | null {
  const { userId } = useAuth();
  useEffect(() => {
    void loadLiveRun();
  }, []);
  return useLiveRun(userId);
}

function LiveRunRow({ run }: { run: LiveRun }) {
  const theme = useTheme();
  const running = isRunning(run);
  const now = useNow(running);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="재고 있는 러닝 보기"
      onPress={openLiveRun}
      style={({ pressed }) => [
        styles.live,
        { backgroundColor: theme.tint, opacity: pressed ? 0.8 : 1 },
      ]}>
      <Footprints size={20} color={theme.onTint} strokeWidth={2} />
      <View style={styles.flex}>
        <ThemedText type="smallBold" style={{ color: theme.onTint }}>
          {running ? '달리는 중' : '잠깐 멈춤'}
        </ThemedText>
        <ThemedText type="small" style={[styles.liveText, { color: theme.onTint }]}>
          {numberText(run.track.km)}km · {formatClock(activeSeconds(run, now))}
        </ThemedText>
      </View>
      <ChevronRight size={16} color={theme.onTint} strokeWidth={2.4} />
    </Pressable>
  );
}

/** 러닝을 실시간으로 재거나, 적거나, 삼성 헬스에서 가져오는 카드 */
export function StartRunCard({ onAdd }: { onAdd: () => void }) {
  const run = useMyLiveRun();
  if (run) return <LiveRunRow run={run} />;
  return (
    <Card>
      <CardTitle title="러닝" />
      <View style={styles.buttons}>
        {locationSupported ? (
          <Button
            label="실시간 측정"
            icon={(color) => <Timer size={15} color={color} strokeWidth={2.2} />}
            onPress={openLiveRun}
            style={styles.flex}
          />
        ) : null}
        <Button label="러닝 적기" variant="secondary" onPress={onAdd} style={styles.flex} />
      </View>
      {healthSupported ? (
        <Button
          label="삼성 헬스에서 운동 가져오기"
          variant="secondary"
          icon={(color) => <HeartPulse size={15} color={color} strokeWidth={2.2} />}
          onPress={() => router.push('/health-import')}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  live: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    borderRadius: Radius.large,
  },
  liveText: {
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
