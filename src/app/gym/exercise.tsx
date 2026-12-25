import { router, useLocalSearchParams } from 'expo-router';
import { Pencil, Pin, Play, Scale, Star, Timer, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { MuscleGuide } from '@/components/gym/body-map';
import { CardTitle, IconButton, MenuRow, useGold } from '@/components/gym/common';
import { CustomExerciseForm } from '@/components/gym/custom-exercise-form';
import { PinnedMemoSheet, RestSheet } from '@/components/gym/editor-sheets';
import { EmptyScreen } from '@/components/gym/empty-screen';
import { ExerciseCharts } from '@/components/gym/exercise-charts';
import { toggleFavorite } from '@/components/gym/exercise-picker';
import { RmTable } from '@/components/gym/one-rm';
import { SetLines } from '@/components/gym/set-lines';
import { leaveToWorkouts, useDeleteAndLeave } from '@/components/gym/use-leave-guard';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { PanelTransition } from '@/components/ui/panel-transition';
import { Card, ListStatus, Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Radius, Spacing } from '@/constants/theme';
import {
  useDeleteGymExercise,
  useGymCatalog,
  useGymHistory,
  useGymPrefs,
} from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { formatDate } from '@/lib/dates';
import {
  agoText,
  formatRest,
  formatWeight,
  setLabel,
  shortDate,
  TRACKING_OPTIONS,
  trackingOf,
  weightForReps,
  type Tracking,
  type WeightUnit,
} from '@/lib/gym';
import { restFor, unitFor } from '@/lib/gym-draft';
import { equipmentLabel, isMuscle, MUSCLE_LABELS, type ExerciseInfo } from '@/lib/gym-exercises';
import {
  formatRecord,
  heaviestByReps,
  RECORD_KINDS,
  RECORD_LABELS,
  timesDone,
  type Bests,
  type ExerciseSession,
} from '@/lib/gym-history';
import type { GymPrefs } from '@/lib/gym-prefs';
import { changePrefs } from '@/lib/gym-store';

type Tab = 'history' | 'chart' | 'best' | 'guide';

const TABS: readonly { value: Tab; label: string }[] = [
  { value: 'history', label: '기록' },
  { value: 'chart', label: '그래프' },
  { value: 'best', label: '최고 기록' },
  { value: 'guide', label: '방법' },
];

/** 한 번에 보여 줄 지난 기록 수 */
const PAGE = 10;

/** 종목 하나의 지난 기록·그래프·최고 기록·하는 방법 */
export default function GymExerciseScreen() {
  const { key = '' } = useLocalSearchParams<{ key?: string }>();
  const today = useTodayISO();
  const catalog = useGymCatalog();
  const prefs = useGymPrefs();
  const { history, isPending, error, refetch } = useGymHistory();
  const deleteExercise = useDeleteGymExercise();
  const { leaving, deleteAndLeave } = useDeleteAndLeave();
  const info = catalog.byKey.get(key) ?? null;
  const sessions = history.byExercise.get(key) ?? [];
  const latest = sessions[0]?.entry;
  // 지운 종목이나 예전 방식으로 적은 종목은 사전에 없으므로 기록에 남은 이름을 쓴다.
  const name = info?.name ?? latest?.name ?? '종목';
  const tracking = info?.tracking ?? (latest ? trackingOf(latest) : 'weight');
  const unit = unitFor(prefs, key);
  const muscle = info?.muscle ?? (isMuscle(latest?.muscle) ? latest.muscle : null);
  const favorite = prefs.favorites.includes(key);
  const theme = useTheme();
  const gold = useGold();

  const [picked, setPicked] = useState<Tab | null>(null);
  const [editing, setEditing] = useState(false);
  // 한 번도 안 해 본 종목이면 하는 방법부터 보여 준다.
  const tab = picked ?? (sessions.length === 0 && !isPending && info ? 'guide' : 'history');
  const tabs = info ? TABS : TABS.filter((item) => item.value !== 'guide');
  const facts = [
    muscle ? MUSCLE_LABELS[muscle] : null,
    info ? equipmentLabel(info.equipment) : null,
    sessions.length > 0
      ? `${timesDone(sessions)}번 함 · 최근 ${agoText(sessions[0].date, today)}`
      : '아직 한 적 없음',
  ].filter(Boolean);

  if (leaving && !info) return <EmptyScreen />;
  return (
    <Screen
      title={name}
      onBack={leaveToWorkouts}
      hideSettings
      onRefresh={refetch}
      action={
        info ? (
          <View style={styles.actions}>
            {info.customId ? (
              <IconButton icon={Pencil} label="종목 고치기" onPress={() => setEditing(true)} />
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="즐겨찾기"
              accessibilityState={{ selected: favorite }}
              hitSlop={8}
              onPress={() => toggleFavorite(info, !favorite)}
              style={({ pressed }) => [styles.star, { opacity: pressed ? 0.5 : 1 }]}>
              <Star
                size={20}
                color={favorite ? gold : theme.textSecondary}
                fill={favorite ? gold : 'transparent'}
                strokeWidth={1.9}
              />
            </Pressable>
          </View>
        ) : null
      }>
      <ThemedText type="small" themeColor="textSecondary">
        {facts.join(' · ')}
      </ThemedText>
      <Segmented options={tabs} value={tab} onChange={setPicked} singleLine />
      <PanelTransition
        transitionKey={tab}
        orderedKeys={tabs.map((item) => item.value)}
        style={styles.panel}>
        {tab === 'guide' && info ? (
          <GuideTab info={info} prefs={prefs} unit={unit} />
        ) : sessions.length === 0 ? (
          <ListStatus
            loading={isPending}
            error={error}
            empty
            emptyText="아직 이 종목으로 적은 기록이 없어요."
            onRetry={() => refetch()}
          />
        ) : tab === 'history' ? (
          <HistoryTab sessions={sessions} />
        ) : tab === 'chart' ? (
          <ExerciseCharts sessions={sessions} tracking={tracking} unit={unit} today={today} />
        ) : (
          <BestTab
            bests={history.bests.get(key)}
            sessions={sessions}
            tracking={tracking}
            unit={unit}
            today={today}
          />
        )}
      </PanelTransition>
      {editing && info ? (
        <CustomExerciseForm
          editing={info}
          used={sessions.length > 0}
          onClose={() => setEditing(false)}
          onDelete={(id) => deleteAndLeave(() => deleteExercise.mutateAsync(id))}
        />
      ) : null}
    </Screen>
  );
}

function HistoryTab({ sessions }: { sessions: readonly ExerciseSession[] }) {
  const { history } = useGymHistory();
  const [count, setCount] = useState(PAGE);
  return (
    <>
      {sessions.slice(0, count).map(({ workoutId, date, title, entry, entryIndex }) => (
        <Card
          key={`${workoutId}-${entryIndex}`}
          accessibilityLabel={`${formatDate(date)} ${title} 자세히 보기`}
          onPress={() => router.push({ pathname: '/gym/workout', params: { id: workoutId } })}>
          <View style={styles.sessionTop}>
            <ThemedText type="smallBold" style={styles.flex}>
              {formatDate(date)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {title}
            </ThemedText>
          </View>
          {entry.memo ? (
            <ThemedText type="small" themeColor="textSecondary">
              {entry.memo}
            </ThemedText>
          ) : null}
          <SetLines
            entry={entry}
            records={(history.records.get(workoutId) ?? []).filter(
              (hit) => hit.entryIndex === entryIndex,
            )}
          />
        </Card>
      ))}
      {sessions.length > count ? (
        <Button
          label={`지난 기록 더 보기 (${sessions.length - count}개)`}
          variant="secondary"
          onPress={() => setCount(count + PAGE)}
        />
      ) : null}
    </>
  );
}

const TABLE_REPS = [1, 2, 3, 4, 5, 6, 8, 10, 12] as const;

function BestTab({
  bests,
  sessions,
  tracking,
  unit,
  today,
}: {
  bests: Bests | undefined;
  sessions: readonly ExerciseSession[];
  tracking: Tracking;
  unit: WeightUnit;
  today: string;
}) {
  const theme = useTheme();
  const gold = useGold();
  const oneRm = tracking === 'weight' ? (bests?.get('oneRm')?.value ?? null) : null;
  const heaviest = tracking === 'weight' ? heaviestByReps(sessions, 12) : [];

  return (
    <>
      <Card>
        <CardTitle title="최고 기록" />
        {RECORD_KINDS[tracking].map((kind) => {
          const best = bests?.get(kind);
          if (!best) return null;
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              accessibilityLabel={`${RECORD_LABELS[kind]} 기록을 세운 운동 보기`}
              onPress={() =>
                router.push({ pathname: '/gym/workout', params: { id: best.workoutId } })
              }
              style={({ pressed }) => [styles.best, { opacity: pressed ? 0.6 : 1 }]}>
              <Trophy size={16} color={gold} strokeWidth={2} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">{RECORD_LABELS[kind]}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  {shortDate(best.date, today)}
                  {best.set ? ` · ${setLabel(best.set, tracking, unit)}` : ''}
                </ThemedText>
              </View>
              <ThemedText style={styles.bestValue}>
                {formatRecord(kind, best.value, tracking, unit)}
              </ThemedText>
            </Pressable>
          );
        })}
      </Card>

      {oneRm ? (
        <Card>
          <CardTitle title="횟수마다 들어 본 무게" />
          <View style={styles.repRow}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.repCell}>
              횟수
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.repCell}>
              해 본 최고
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.repCell}>
              예상
            </ThemedText>
          </View>
          {TABLE_REPS.map((reps) => {
            const actual = heaviest[reps - 1];
            return (
              <View key={reps} style={[styles.repRow, { borderTopColor: theme.border }, styles.repLine]}>
                <ThemedText type="small" style={styles.repCell}>
                  {reps}회
                </ThemedText>
                <ThemedText type="smallBold" style={styles.repCell}>
                  {actual === null ? '–' : formatWeight(actual, unit)}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.repCell}>
                  {formatWeight(Math.round(weightForReps(oneRm, reps) * 10) / 10, unit)}
                </ThemedText>
              </View>
            );
          })}
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            예상은 추정 1RM({formatWeight(Math.round(oneRm * 10) / 10, unit)})으로 계산한 값이에요.
          </ThemedText>
        </Card>
      ) : null}

      {oneRm ? (
        <Card>
          <CardTitle title="훈련 무게 정하기" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            근력은 1~5회(85% 이상), 근육 크기는 6~12회(65~85%)를 많이 써요.
          </ThemedText>
          <RmTable oneRm={oneRm} unit={unit} />
        </Card>
      ) : null}
    </>
  );
}

function GuideTab({
  info,
  prefs,
  unit,
}: {
  info: ExerciseInfo;
  prefs: GymPrefs;
  unit: WeightUnit;
}) {
  const [sheet, setSheet] = useState<'rest' | 'memo' | null>(null);
  const own = prefs.exercises[info.key];
  const rest = restFor(prefs, info.key);
  const tracking = TRACKING_OPTIONS.find((option) => option.value === info.tracking);
  const hasBody = info.muscle !== 'cardio' && info.muscle !== 'full';
  const usesWeight = !['reps', 'time', 'cardio'].includes(info.tracking);

  function openVideos() {
    const query = encodeURIComponent(`${info.name} 자세`);
    Linking.openURL(`https://www.youtube.com/results?search_query=${query}`).catch(() => {});
  }

  return (
    <>
      <Card>
        <CardTitle title="하는 방법" />
        <ThemedText type="small">
          {info.tip || '적어 둔 방법이 없어요. 오른쪽 위의 연필을 눌러 적어 보세요.'}
        </ThemedText>
        {tracking ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            적는 것: {tracking.label}
          </ThemedText>
        ) : null}
        <Button
          label="유튜브에서 자세 찾아보기"
          variant="secondary"
          size="small"
          icon={(color) => <Play size={13} color={color} strokeWidth={2.2} />}
          onPress={openVideos}
          style={styles.video}
        />
      </Card>
      {hasBody ? (
        <Card>
          <CardTitle title="쓰는 근육" />
          <MuscleGuide main={info.muscle} secondary={info.secondary} />
        </Card>
      ) : null}
      <Card>
        <CardTitle title="이 종목 설정" />
        <View>
          <MenuRow
            icon={Timer}
            label="세트 사이 쉬는 시간"
            value={own?.rest === undefined ? `${formatRest(rest)} (기본)` : formatRest(rest)}
            onPress={() => setSheet('rest')}
          />
          {usesWeight ? (
            <MenuRow
              icon={Scale}
              label="무게 단위"
              description={`눌러서 ${unit === 'kg' ? 'lb(파운드)' : 'kg'}로 바꾸기`}
              value={unit}
              onPress={() => {
                const next = unit === 'kg' ? 'lb' : 'kg';
                changePrefs({
                  exercises: { [info.key]: { unit: next === prefs.unit ? null : next, bar: null } },
                });
              }}
            />
          ) : null}
          <MenuRow
            icon={Pin}
            label="늘 보이는 메모"
            description={own?.memo || '의자 높이처럼 할 때마다 볼 것을 적어 두어요.'}
            onPress={() => setSheet('memo')}
          />
        </View>
      </Card>
      {sheet === 'rest' ? (
        <RestSheet
          note={`${info.name}에 쓸 시간이에요. 다음에 이 종목을 할 때부터 써요.`}
          rest={rest}
          onChange={(seconds) => changePrefs({ exercises: { [info.key]: { rest: seconds } } })}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'memo' ? (
        <PinnedMemoSheet
          initial={own?.memo ?? ''}
          onSave={(memo) => {
            changePrefs({ exercises: { [info.key]: { memo: memo || null } } });
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  star: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    gap: Spacing.three - 4,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  sessionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  best: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: Radius.small,
  },
  bestValue: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '800',
  },
  repRow: {
    flexDirection: 'row',
    paddingVertical: 5,
  },
  repLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  repCell: {
    flex: 1,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  video: {
    alignSelf: 'flex-start',
  },
});
