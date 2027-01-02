import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { Flag, Pause, Play, Satellite, Trash2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, View } from 'react-native';

import { CardTitle, IconButton, StatTile, TileRow } from '@/components/gym/common';
import { EmptyScreen } from '@/components/gym/empty-screen';
import { leaveToWorkouts } from '@/components/gym/use-leave-guard';
import { BatteryCard } from '@/components/running/battery-card';
import { RouteCard } from '@/components/running/route-card';
import { SplitList } from '@/components/running/split-list';
import { useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card, Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useBodyWeight } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { discardRun, finishRun } from '@/lib/finish-run';
import { confirm, errorMessage } from '@/lib/format';
import { formatClock } from '@/lib/gym';
import {
  activeSeconds,
  beginRun,
  clearRun,
  isRunning,
  loadLiveRun,
  pauseRun,
  resumeRun,
  useLiveRun,
  useLiveRunState,
  writeLiveRun,
  type LiveRun,
} from '@/lib/live-run';
import { hasNotificationPermission, requestNotificationPermission } from '@/lib/notifications';
import {
  askLocation,
  isLocationOn,
  startLocation,
  TRACKS_WITH_SCREEN_OFF,
  type LocationProblem,
} from '@/lib/run-location';
import { currentPace, kilometerMarks, routeOf } from '@/lib/run-track';
import { formatPace } from '@/lib/running';

const PROBLEMS: Record<LocationProblem, string> = {
  denied: '위치 권한이 없어서 거리를 잴 수 없어요. 설정에서 위치를 "앱 사용 중에만 허용"으로 바꿔 주세요.',
  coarse: '"정확한 위치"가 꺼져 있어요. 설정에서 이 앱의 위치 권한을 열고 "정확한 위치 사용"을 켜 주세요.',
  off: '휴대폰의 위치 기능이 꺼져 있어요. 켠 다음 다시 시작해 주세요.',
  unsupported: '이 기기에서는 위치를 받을 수 없어요.',
};

/** 신호가 이만큼(밀리초) 끊기면 다시 찾는 중이라고 알려 준다. */
const SIGNAL_LOST_AFTER = 20_000;
/** 오차가 이보다 크면(m) 거리에 넣지 않는다. lib/run-track.ts 의 기준과 같다. */
const USABLE_ACCURACY = 35;

/** 러닝을 실시간으로 재는 화면. 화면을 떠나도 계속 재고, 돌아오면 이어서 보여 준다. */
export default function LiveRunScreen() {
  const { userId } = useAuth();
  const { ready } = useLiveRunState();
  const run = useLiveRun(userId);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    void loadLiveRun();
  }, []);

  if (!ready || !userId || leaving) return <EmptyScreen />;
  return run ? (
    <RunningView run={run} onLeave={() => setLeaving(true)} />
  ) : (
    <ReadyView userId={userId} />
  );
}

function ReadyView({ userId }: { userId: string }) {
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<LocationProblem | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setProblem(null);
    setError(null);
    try {
      const found = await askLocation();
      if (found) {
        setProblem(found);
        return;
      }
      // 알림을 거절해도 잴 수는 있다. 다만 재고 있다는 표시가 알림창에 보이지 않는다.
      if (!(await hasNotificationPermission())) {
        await requestNotificationPermission().catch(() => false);
      }
      // 재고 있는 러닝이 있어야 위치를 받으므로 먼저 시작한다.
      await beginRun(userId);
      try {
        await startLocation();
      } catch (cause) {
        await clearRun();
        throw cause;
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setStarting(false);
    }
  }

  return (
    <Screen title="러닝 측정" onBack={leaveToWorkouts} hideSettings>
      <Card>
        <CardTitle title="GPS로 거리와 페이스를 재요" />
        <ThemedText type="small" themeColor="textSecondary">
          {TRACKS_WITH_SCREEN_OFF
            ? '화면을 끄거나 앱을 닫아도 계속 재요. 재는 동안에는 알림창에 표시가 떠 있어요.'
            : '웹에서는 이 화면을 켜 둔 동안만 잴 수 있어요. 화면을 끄거나 다른 탭을 보면 거리가 빠져요.'}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          달린 길은 이 기기에만 저장하고 서버로 보내지 않아요. 서버에는 거리, 시간, 구간 기록만
          남아요.
        </ThemedText>
        <Button
          label="달리기 시작"
          loading={starting}
          icon={(color) => <Play size={16} color={color} strokeWidth={2.4} />}
          onPress={() => void start()}
        />
      </Card>
      <BatteryCard />
      {problem || error ? (
        <Card>
          <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
            {problem ? PROBLEMS[problem] : error}
          </ThemedText>
          {Platform.OS !== 'web' && (problem === 'denied' || problem === 'coarse') ? (
            <Button
              label="앱 설정 열기"
              variant="secondary"
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const KEEP_AWAKE_TAG = 'run-live';

function RunningView({ run, onLeave }: { run: LiveRun; onLeave: () => void }) {
  const theme = useTheme();
  const weight = useBodyWeight();
  const { signal } = useLiveRunState();
  const running = isRunning(run);
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 앱이 꺼졌다 다시 켜졌거나 웹을 새로고침했으면 위치 받기를 다시 시작한다.
  useEffect(() => {
    if (!running) return;
    void (async () => {
      if (!(await isLocationOn())) await startLocation();
    })().catch((cause: unknown) => setError(errorMessage(cause)));
  }, [running]);

  // 웹은 화면이 꺼지면 위치가 끊기므로 켜 둔다. 휴대폰 앱은 꺼져도 되므로 배터리를 아낀다.
  useEffect(() => {
    if (TRACKS_WITH_SCREEN_OFF || !running) return;
    const activation = activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(
      () => true,
      () => false,
    );
    return () => {
      void activation.then((on) => (on ? deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}) : null));
    };
  }, [running]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') void writeLiveRun();
    });
    return () => subscription.remove();
  }, []);

  const seconds = activeSeconds(run, now);
  const { km } = run.track;
  const pace = km >= 0.05 ? seconds / km : null;
  const nowPace = running ? currentPace(run.track, seconds) : null;
  const route = routeOf(run.track);
  const splits = kilometerMarks(run.track, seconds).filter((split) => split.km === 1);
  const searching =
    running &&
    (!signal ||
      now - signal.at > SIGNAL_LOST_AFTER ||
      (signal.accuracy !== null && signal.accuracy > USABLE_ACCURACY));

  async function finish() {
    const short = km < 0.05;
    const ok = await confirm({
      title: short ? '거의 움직이지 않았어요' : '러닝을 끝낼까요?',
      message: short
        ? `거리가 잡히지 않았어요. 시간(${formatClock(seconds)})만 저장할까요?`
        : `${km.toFixed(2)}km · ${formatClock(seconds)}을 저장해요.`,
      confirmLabel: '끝내고 저장',
      cancelLabel: '계속 달리기',
      destructive: false,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      const id = await finishRun(run, weight);
      onLeave();
      router.replace({ pathname: '/run', params: { id } });
    } catch (cause) {
      setBusy(false);
      setError(errorMessage(cause));
    }
  }

  async function discard() {
    if (
      await confirm({
        title: '이 러닝을 버릴까요?',
        message: '지금까지 잰 거리와 시간이 사라지고 되돌릴 수 없어요.',
        confirmLabel: '버리기',
        cancelLabel: '계속 달리기',
        destructive: true,
      })
    ) {
      onLeave();
      await discardRun();
      leaveToWorkouts();
    }
  }

  return (
    <Screen
      title={running ? '달리는 중' : '잠깐 멈춤'}
      onBack={leaveToWorkouts}
      hideSettings
      action={<IconButton icon={Trash2} label="이 러닝 버리기" onPress={() => void discard()} />}>
      {searching ? (
        <View style={styles.signal}>
          <Satellite size={16} color={theme.textSecondary} strokeWidth={2} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            GPS 신호를 찾고 있어요. 하늘이 트인 곳이면 더 빨리 잡혀요.
          </ThemedText>
        </View>
      ) : null}

      <View accessible accessibilityLabel={`${km.toFixed(2)}킬로미터`} style={styles.distance}>
        <ThemedText style={styles.km}>{km.toFixed(2)}</ThemedText>
        <ThemedText type="smallBold" themeColor="textSecondary">
          킬로미터
        </ThemedText>
      </View>

      <TileRow>
        <StatTile label="시간" value={formatClock(seconds)} />
        <StatTile label="평균 페이스" value={pace ? `${formatPace(pace)}/km` : '–'} />
        <StatTile
          label="지금 페이스"
          value={nowPace ? `${formatPace(nowPace)}/km` : '–'}
          note="최근 30초"
        />
      </TileRow>

      {error ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}

      <View style={styles.buttons}>
        {running ? (
          <Button
            label="잠깐 멈추기"
            variant="secondary"
            disabled={busy}
            icon={(color) => <Pause size={16} color={color} strokeWidth={2.4} />}
            onPress={() => void pauseRun()}
            style={styles.flex}
          />
        ) : (
          <Button
            label="다시 달리기"
            variant="secondary"
            disabled={busy}
            icon={(color) => <Play size={16} color={color} strokeWidth={2.4} />}
            onPress={() => void resumeRun()}
            style={styles.flex}
          />
        )}
        <Button
          label="끝내기"
          loading={busy}
          icon={(color) => <Flag size={16} color={color} strokeWidth={2.4} />}
          onPress={() => void finish()}
          style={styles.flex}
        />
      </View>

      {route.length > 0 ? (
        <RouteCard route={route} follow />
      ) : null}
      {splits.length > 0 ? (
        <Card>
          <CardTitle title="1km마다의 기록" />
          <SplitList splits={splits} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  signal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  distance: {
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  km: {
    fontSize: 84,
    lineHeight: 92,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
});
