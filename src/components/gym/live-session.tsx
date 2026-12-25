import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, useFocusEffect } from 'expo-router';
import { Clock, Dumbbell, Settings2, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ProgressBar, useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { openTimePicker } from '@/components/ui/time-picker-modal';
import { Spacing } from '@/constants/theme';
import { useGymPrefs } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { todayISO } from '@/lib/dates';
import { confirm } from '@/lib/format';
import { formatClock, formatVolume, sessionTotals, sessionUnit } from '@/lib/gym';
import { draftProgress, toSavedExercises, typedButNotDone } from '@/lib/gym-draft';
import {
  discardLive,
  gymStore,
  setLiveStart,
  updateLive,
  useGymStore,
  type LiveWorkout,
} from '@/lib/gym-store';

import { IconButton } from './common';
import { liveDraftStore } from './draft-store';
import { EditorHeader } from './editor-header';
import { EmptyScreen } from './empty-screen';
import { FinishSheet } from './finish-sheet';
import { useWatchingLive } from './open-live';
import { GymSettingsSheet } from './settings-sheet';
import { leaveToWorkouts } from './use-leave-guard';
import { useStartWorkout } from './use-start-workout';
import { WorkoutEditor } from './workout-editor';

const KEEP_AWAKE_TAG = 'gym-session';

/** 이 화면을 보고 있는 동안 휴대폰 화면이 꺼지지 않게 한다. */
function useKeepAwake(enabled: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      // 켜기가 성공했을 때만 끈다. 켜지지 않은 것을 끄려고 하면 웹에서 오류가 난다.
      const activation = activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(
        () => true,
        () => false,
      );
      return () => {
        void activation.then((activated) =>
          activated ? deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {}) : undefined,
        );
      };
    }, [enabled]),
  );
}

/**
 * 이 화면을 떠나 있는 동안 다른 곳에서 운동을 끝냈으면, 돌아왔을 때 볼 것이 없으니 지나간다.
 * (운동 중 화면이 두 겹으로 떠 있다가 위쪽에서 끝낸 경우)
 * @returns 떠날 때 하고 있던 운동이 있었는지
 */
function usePassWhenDone(): boolean {
  const [leftLive, setLeftLive] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (leftLive && !gymStore().live) leaveToWorkouts();
      return () => setLeftLive(gymStore().live !== null);
    }, [leftLive]),
  );
  return leftLive;
}

/** 지금 하고 있는 운동을 적는 화면. 화면을 떠나도 운동은 계속되고, 돌아오면 이어서 적는다. */
export function LiveSession() {
  const { userId, live } = useGymStore();
  const start = useStartWorkout();
  const [leaving, setLeaving] = useState(false);
  const leftLive = usePassWhenDone();
  useWatchingLive();
  if (!live) {
    // 기기에서 아직 읽는 중이거나, 운동을 끝내고 다음 화면으로 넘어가는 중이면 바탕만 보여 준다.
    if (userId === null || leaving || leftLive) return <EmptyScreen />;
    return (
      <EmptyScreen text="지금 하고 있는 운동이 없어요.">
        <Button
          label="새 운동 시작"
          icon={(color) => <Dumbbell size={16} color={color} strokeWidth={2} />}
          onPress={start.blank}
        />
        <Button label="운동 화면으로" variant="secondary" onPress={leaveToWorkouts} />
      </EmptyScreen>
    );
  }
  return <LiveEditor live={live} onLeave={() => setLeaving(true)} />;
}

function LiveEditor({
  live,
  onLeave,
}: {
  live: LiveWorkout;
  /** 운동을 끝내거나 버려서 이 화면을 떠나기 직전에 부른다 */
  onLeave: () => void;
}) {
  const theme = useTheme();
  const prefs = useGymPrefs();
  const [finishing, setFinishing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { draft } = live;
  useKeepAwake(prefs.keepAwake);

  /** 하던 운동을 치우고 다른 화면으로 간다. */
  function leave(go: () => void) {
    onLeave();
    go();
    discardLive();
  }

  async function finish() {
    const { doneSets } = draftProgress(draft);
    if (doneSets > 0 || typedButNotDone(draft) > 0) {
      setFinishing(true);
      return;
    }
    if (
      await confirm({
        title: '기록하지 않고 끝낼까요?',
        message: '아직 끝낸 세트가 없어서 저장할 내용이 없어요.',
        confirmLabel: '그냥 끝내기',
        cancelLabel: '계속 운동하기',
      })
    ) {
      leave(leaveToWorkouts);
    }
  }

  async function discard() {
    if (
      await confirm({
        title: '이 운동을 버릴까요?',
        message: '지금까지 적은 세트가 모두 사라지고 되돌릴 수 없어요.',
        confirmLabel: '버리기',
        cancelLabel: '계속 운동하기',
      })
    ) {
      leave(leaveToWorkouts);
    }
  }

  return (
    <>
      <WorkoutEditor
        store={liveDraftStore}
        mode="live"
        date={todayISO()}
        header={
          <View style={styles.header}>
            <EditorHeader
              onBack={leaveToWorkouts}
              title={
                <TextInput
                  accessibilityLabel="운동 제목"
                  value={draft.title}
                  onChangeText={(title) => updateLive((current) => ({ ...current, title }))}
                  placeholder="오늘의 운동"
                  placeholderTextColor={theme.textSecondary}
                  maxLength={60}
                  style={[styles.title, { color: theme.text }]}
                />
              }>
              <IconButton
                icon={Settings2}
                label="헬스 설정"
                onPress={() => setSettingsOpen(true)}
              />
              <Button label="끝내기" size="small" onPress={() => void finish()} />
            </EditorHeader>
            <Progress live={live} />
          </View>
        }
        outro={
          <Pressable
            accessibilityRole="button"
            onPress={() => void discard()}
            style={({ pressed }) => [styles.discard, { opacity: pressed ? 0.6 : 1 }]}>
            <Trash2 size={14} color={theme.danger} strokeWidth={2} />
            <ThemedText type="small" themeColor="danger">
              이 운동 버리기
            </ThemedText>
          </Pressable>
        }
      />
      {finishing ? (
        <FinishSheet
          live={live}
          onClose={() => setFinishing(false)}
          onSaved={() =>
            leave(() =>
              router.replace({ pathname: '/gym/workout', params: { id: draft.id, done: '1' } }),
            )
          }
        />
      ) : null}
      {settingsOpen ? <GymSettingsSheet onClose={() => setSettingsOpen(false)} /> : null}
    </>
  );
}

/** 지난 시간·볼륨·끝낸 세트. 시간을 누르면 시작한 시각을 고칠 수 있다. */
function Progress({ live }: { live: LiveWorkout }) {
  const theme = useTheme();
  const now = useNow();
  const { doneSets, totalSets } = draftProgress(live.draft);
  const saved = toSavedExercises(live.draft, false);
  const { volume } = sessionTotals(saved);

  async function pickStart() {
    const started = new Date(live.startedAt);
    const result = await openTimePicker({
      title: '운동을 시작한 시각',
      initialHour: started.getHours(),
      initialMinute: started.getMinutes(),
    });
    if (result.kind !== 'select') return;
    const next = new Date();
    next.setHours(result.hour, result.minute, 0, 0);
    // 자정 전에 시작한 운동이면 고른 시각이 지금보다 뒤로 나온다. 어제로 본다.
    if (next.getTime() > Date.now()) next.setDate(next.getDate() - 1);
    setLiveStart(next.getTime());
  }

  return (
    <View style={styles.progress}>
      <View style={styles.facts}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="시작한 시각 고치기"
          hitSlop={8}
          onPress={() => void pickStart()}
          style={({ pressed }) => [styles.clock, { opacity: pressed ? 0.6 : 1 }]}>
          <Clock size={13} color={theme.textSecondary} strokeWidth={2} />
          <ThemedText type="smallBold" style={styles.number}>
            {formatClock((now - live.startedAt) / 1000)}
          </ThemedText>
        </Pressable>
        <ThemedText type="small" themeColor="textSecondary" style={styles.number}>
          {volume > 0 ? `볼륨 ${formatVolume(volume, sessionUnit(saved))} · ` : ''}
          {doneSets}/{totalSets}세트
        </ThemedText>
      </View>
      <ProgressBar ratio={totalSets > 0 ? doneSets / totalSets : 0} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: Spacing.two,
    paddingBottom: Spacing.two,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    height: 38,
    paddingVertical: 0,
    paddingHorizontal: 4,
  },
  progress: {
    gap: 6,
  },
  facts: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  clock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  number: {
    fontVariant: ['tabular-nums'],
  },
  discard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.three,
  },
});
