import { router } from 'expo-router';
import { ChevronRight, CloudOff, Dumbbell, NotebookPen, Settings2 } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useGymHistory, useGymRoutines } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { formatMonthDayClock } from '@/lib/clock-format';
import { formatClock } from '@/lib/gym';
import { draftProgress } from '@/lib/gym-draft';
import { routineMinutes, suggestRoutines } from '@/lib/gym-routines';
import { flushGymStore, useGymSlice, type LiveWorkout } from '@/lib/gym-store';
import { formatMinutes } from '@/lib/workouts';

import { CardTitle, IconButton } from './common';
import { openLiveSession } from './open-live';
import { GymSettingsSheet } from './settings-sheet';
import { useStartWorkout } from './use-start-workout';

/** 이만큼 지났으면 끝내기를 잊은 운동으로 본다. */
const FORGOTTEN_AFTER = 6 * 60 * 60 * 1000;

/** 하고 있는 운동으로 돌아가는 띠. 하고 있는 운동이 없으면 아무것도 보이지 않는다. */
export function LiveBanner() {
  const live = useGymSlice('live');
  return live ? <LiveRow live={live} /> : null;
}

function LiveRow({ live }: { live: LiveWorkout }) {
  const theme = useTheme();
  const now = useNow();
  const { format } = useClockFormat();
  const elapsed = Math.max(0, now - live.startedAt);
  const { doneSets, totalSets } = draftProgress(live.draft);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="하고 있는 운동 이어서 하기"
      onPress={openLiveSession}
      style={({ pressed }) => [
        styles.live,
        { backgroundColor: theme.tint, opacity: pressed ? 0.8 : 1 },
      ]}>
      <Dumbbell size={20} color={theme.onTint} strokeWidth={2} />
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1} style={{ color: theme.onTint }}>
          {live.draft.title || '운동 중'}
        </ThemedText>
        <ThemedText type="small" style={[styles.liveText, { color: theme.onTint }]}>
          {elapsed > FORGOTTEN_AFTER
            ? `${formatMonthDayClock(new Date(live.startedAt).toISOString(), format)}에 시작했어요. 열어서 끝내 주세요.`
            : `${formatClock(elapsed / 1000)} · ${doneSets}/${totalSets}세트`}
        </ThemedText>
      </View>
      <ThemedText type="smallBold" style={{ color: theme.onTint }}>
        이어서 하기
      </ThemedText>
      <ChevronRight size={16} color={theme.onTint} strokeWidth={2.4} />
    </Pressable>
  );
}

/** 기록 탭 맨 위의 카드: 하던 운동 이어 하기, 오늘 할 루틴, 새로 시작하기 */
export function StartCard({ date, today }: { date: string; today: string }) {
  const live = useGymSlice('live');
  const start = useStartWorkout();
  const { routines } = useGymRoutines();
  const { history } = useGymHistory();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const theme = useTheme();
  const isToday = date === today;
  const suggestions = isToday ? suggestRoutines(routines, history.workouts, today) : [];

  if (live && isToday) return <LiveBanner />;
  return (
    <Card>
      <CardTitle
        title="헬스"
        right={
          <IconButton
            icon={Settings2}
            label="헬스 설정"
            plain
            onPress={() => setSettingsOpen(true)}
          />
        }
      />
      {suggestions.map(({ routine, reason }) => (
        <View
          key={routine.id}
          style={[styles.routine, { backgroundColor: theme.backgroundSelected }]}>
          <View style={styles.flex}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
              {reason}
            </ThemedText>
            <ThemedText type="smallBold" numberOfLines={1}>
              {routine.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
              {routine.exercises.length}종목 · 약 {formatMinutes(routineMinutes(routine.exercises))}
            </ThemedText>
          </View>
          <Button
            label="시작"
            size="small"
            disabled={!start.ready}
            onPress={() => start.routine(routine)}
          />
        </View>
      ))}
      <View style={styles.buttons}>
        {isToday ? (
          <Button
            label="빈 운동 시작"
            variant={suggestions.length > 0 ? 'secondary' : 'primary'}
            disabled={!start.ready}
            icon={(color) => <Dumbbell size={15} color={color} strokeWidth={2.2} />}
            onPress={() => start.blank()}
            style={styles.flex}
          />
        ) : null}
        <Button
          label={isToday ? '끝난 운동 적기' : '이날 한 헬스 적기'}
          variant="secondary"
          icon={(color) => <NotebookPen size={15} color={color} strokeWidth={2.2} />}
          onPress={() => router.push({ pathname: '/gym/session', params: { mode: 'log', date } })}
          style={styles.flex}
        />
      </View>
      {settingsOpen ? <GymSettingsSheet onClose={() => setSettingsOpen(false)} /> : null}
    </Card>
  );
}

/** 아직 서버로 못 보낸 기록이 있을 때 알려 주는 카드 */
export function OutboxNotice() {
  const theme = useTheme();
  const waiting = useGymSlice('outbox').filter((item) => item.waiting);
  const [sending, setSending] = useState(false);
  if (waiting.length === 0) return null;
  const refused = waiting.find((item) => item.error)?.error;

  async function send() {
    setSending(true);
    await flushGymStore().catch(() => {});
    setSending(false);
  }

  return (
    <Card>
      <View style={styles.notice}>
        <CloudOff size={18} color={theme.textSecondary} strokeWidth={2} />
        <View style={styles.flex}>
          <ThemedText type="smallBold">서버로 보내지 못한 기록 {waiting.length}개</ThemedText>
          <ThemedText
            type="small"
            themeColor={refused ? 'danger' : 'textSecondary'}
            style={styles.caption}>
            {refused
              ? `서버가 받지 않았어요: ${refused}`
              : '이 기기에는 잘 저장되어 있고, 인터넷이 연결되면 저절로 보내요.'}
          </ThemedText>
        </View>
        <Button
          label="지금 보내기"
          size="small"
          variant="secondary"
          loading={sending}
          onPress={() => void send()}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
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
  routine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.medium,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
