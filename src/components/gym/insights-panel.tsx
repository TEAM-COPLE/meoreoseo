import { router } from 'expo-router';
import { ChevronRight, Settings2, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProgressBar } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card, ListStatus } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Spacing } from '@/constants/theme';
import { useBodyWeight, useGymCatalog, useGymHistory, useGymPrefs } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import {
  formatVolume,
  formatWeight,
  fromKg,
  numberText,
  shortDate,
  trackingOf,
  type WeightUnit,
} from '@/lib/gym';
import { MUSCLE_GROUPS, type ExerciseCatalog } from '@/lib/gym-exercises';
import {
  BIG_THREE,
  bigThreeTotals,
  formatRecord,
  groupSets,
  inPeriod,
  muscleSets,
  periodStats,
  RECORD_KINDS,
  RECORD_LABELS,
  sessionValue,
  timesDone,
  weekStartOf,
  weekStreak,
  type GymHistory,
  type PeriodStats,
} from '@/lib/gym-history';
import { PERIOD_OPTIONS, periodOf, weeksIn, type Period, type PeriodKey } from '@/lib/gym-periods';
import type { GymPrefs } from '@/lib/gym-prefs';
import { formatMinutes } from '@/lib/workouts';

import { BodyCard } from './body-card';
import { BodyMap } from './body-map';
import { ChartCard, ColumnChart, LineChart, MeterList } from './charts';
import { CardTitle, Chip, ChipRow, IconButton, StatTile, TileRow, useGold } from './common';
import { datedPoint } from './exercise-charts';
import { GymSettingsSheet } from './settings-sheet';
import { TrainingCalendar } from './training-calendar';

/** 분석 탭: 주간 목표, 기간별 운동량, 부위별 세트, 최고 기록, 3대 중량, 몸 변화 */
export function InsightsPanel({ wide }: { wide: boolean }) {
  const { history, isPending, error, refetch } = useGymHistory();
  const catalog = useGymCatalog();
  const prefs = useGymPrefs();
  const today = useTodayISO();

  if (history.workouts.length === 0) {
    return (
      <>
        <ListStatus
          loading={isPending}
          error={error}
          empty
          emptyText="헬스 기록이 쌓이면 운동량, 부위별 세트, 최고 기록을 그래프로 보여 드려요."
          onRetry={() => refetch()}
        />
        <BodyCard unit={prefs.unit} today={today} />
      </>
    );
  }

  const goal = <GoalCard history={history} goal={prefs.weeklyGoal} today={today} />;
  const byPeriod = (
    <PeriodSection history={history} catalog={catalog} prefs={prefs} today={today} />
  );
  const others = (
    <>
      <TrainingCalendar history={history} today={today} />
      <BigThreeCard history={history} unit={prefs.unit} today={today} />
      <BodyCard unit={prefs.unit} today={today} />
    </>
  );
  if (!wide) {
    return (
      <>
        {goal}
        {byPeriod}
        {others}
      </>
    );
  }
  return (
    <View style={styles.columns}>
      <View style={styles.sideColumn}>
        {goal}
        {others}
      </View>
      <View style={styles.mainColumn}>{byPeriod}</View>
    </View>
  );
}

// ───────────────────────── 주간 목표 ─────────────────────────

function GoalCard({ history, goal, today }: { history: GymHistory; goal: number; today: string }) {
  const theme = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { count } = periodStats(history, weekStartOf(today), today);
  const streak = weekStreak(history, goal, today);
  const left = goal - count;
  return (
    <Card>
      <CardTitle
        title={`이번 주 ${count}/${goal}회`}
        right={
          <IconButton
            icon={Settings2}
            label="일주일 목표 바꾸기"
            plain
            onPress={() => setSettingsOpen(true)}
          />
        }
      />
      <ProgressBar ratio={count / goal} color={theme.success} />
      <ThemedText type="small" themeColor="textSecondary">
        {left <= 0
          ? `이번 주 목표를 채웠어요!${streak > 1 ? ` ${streak}주 연속이에요.` : ''}`
          : `${left}번 더 하면 이번 주 목표를 채워요.${
              streak > 0 ? ` 지난주까지 ${streak}주 연속으로 채웠어요.` : ''
            }`}
      </ThemedText>
      {settingsOpen ? <GymSettingsSheet onClose={() => setSettingsOpen(false)} /> : null}
    </Card>
  );
}

// ───────────────────────── 기간별 분석 ─────────────────────────

function PeriodSection({
  history,
  catalog,
  prefs,
  today,
}: {
  history: GymHistory;
  catalog: ExerciseCatalog;
  prefs: GymPrefs;
  today: string;
}) {
  const [key, setKey] = useState<PeriodKey>('4w');
  const period = periodOf(key, today);
  const { unit } = prefs;
  const now = periodStats(history, period.from, period.to);
  const before = periodStats(history, period.beforeFrom, period.beforeTo);

  /** 앞 기간과 견준 글. 앞 기간에 기록이 없으면 견주지 않는다 */
  function note(pick: (stats: PeriodStats) => number, format: (value: number) => string) {
    if (before.count === 0) return null;
    const change = pick(now) - pick(before);
    if (change === 0) return `${period.beforeLabel}하고 같아요`;
    return `${period.beforeLabel}보다 ${change > 0 ? '+' : '−'}${format(Math.abs(change))}`;
  }

  return (
    <>
      <Segmented options={PERIOD_OPTIONS} value={key} onChange={setKey} singleLine />
      <TileRow>
        <StatTile
          label="운동"
          value={`${now.count}회`}
          note={note((stats) => stats.count, (value) => `${value}회`)}
        />
        <StatTile
          label="시간"
          value={formatMinutes(now.minutes)}
          note={note((stats) => stats.minutes, formatMinutes)}
        />
        <StatTile
          label="볼륨"
          value={formatVolume(now.volume, unit)}
          note={note((stats) => stats.volume, (value) => formatVolume(value, unit))}
        />
        <StatTile
          label="세트"
          value={`${now.sets.toLocaleString('ko-KR')}세트`}
          note={note((stats) => stats.sets, (value) => `${value}세트`)}
        />
      </TileRow>
      <VolumeChart history={history} period={period} prefs={prefs} />
      <MuscleCard history={history} catalog={catalog} period={period} />
      <TopExercisesCard history={history} period={period} />
      <RecordsCard key={key} history={history} period={period} today={today} />
    </>
  );
}

type Metric = 'volume' | 'count' | 'minutes' | 'sets';

const METRICS: readonly { value: Metric; label: string }[] = [
  { value: 'volume', label: '볼륨' },
  { value: 'count', label: '횟수' },
  { value: 'minutes', label: '시간' },
  { value: 'sets', label: '세트' },
];

/** 눈금에 쓰는 짧은 수. 예: 25000 → "2.5만" */
function shortNumber(value: number): string {
  return value >= 10000 ? `${numberText(value / 10000)}만` : value.toLocaleString('ko-KR');
}

/** 주마다(1년이면 달마다) 얼마나 했는지 */
function VolumeChart({
  history,
  period,
  prefs,
}: {
  history: GymHistory;
  period: Period;
  prefs: GymPrefs;
}) {
  const [metric, setMetric] = useState<Metric>('volume');
  const { unit, weeklyGoal } = prefs;
  const values = period.buckets.map((bucket) => {
    const value = periodStats(history, bucket.from, bucket.to)[metric];
    return metric === 'volume' ? fromKg(value, unit) : value;
  });
  // 두 시간이 넘으면 눈금을 시간으로 적는다.
  const inHours = metric === 'minutes' && Math.max(...values) > 120;
  const points = period.buckets.map((bucket, index) => ({
    key: bucket.from,
    label: bucket.label,
    name: bucket.name,
    value: inHours ? values[index] / 60 : values[index],
  }));
  const format = (value: number) => {
    switch (metric) {
      case 'volume':
        return `${Math.round(value).toLocaleString('ko-KR')}${unit}`;
      case 'count':
        return `${value}회`;
      case 'minutes':
        return formatMinutes(Math.round(inHours ? value * 60 : value));
      case 'sets':
        return `${value}세트`;
    }
  };
  const tick = (value: number) =>
    metric === 'minutes' ? `${numberText(value)}${inHours ? '시간' : '분'}` : shortNumber(value);

  return (
    <ChartCard
      title={`${period.bucketName}마다 ${METRICS.find((item) => item.value === metric)?.label}`}
      points={points}
      format={format}
      controls={
        <ChipRow>
          {METRICS.map((item) => (
            <Chip
              key={item.value}
              label={item.label}
              selected={item.value === metric}
              onPress={() => setMetric(item.value)}
            />
          ))}
        </ChipRow>
      }>
      <ColumnChart
        points={points}
        format={format}
        formatTick={tick}
        goal={
          metric === 'count' && period.bucketName === '주'
            ? { value: weeklyGoal, label: `목표 ${weeklyGoal}회` }
            : undefined
        }
      />
    </ChartCard>
  );
}

/** 근육을 키우기에 알맞다고 알려진 한 주 세트 수 */
const GOOD_SETS = { from: 10, to: 20 };

function MuscleCard({
  history,
  catalog,
  period,
}: {
  history: GymHistory;
  catalog: ExerciseCatalog;
  period: Period;
}) {
  const weeks = weeksIn(period, history);
  const exercises = inPeriod(history.workouts, period.from, period.to).flatMap(
    (workout) => workout.exercises,
  );
  const muscles = new Map(
    [...muscleSets(exercises, catalog)].map(([muscle, count]) => [muscle, count / weeks]),
  );
  const groups = groupSets(exercises, catalog);
  const rows = MUSCLE_GROUPS.filter(
    ({ value }) => value !== 'cardio' && value !== 'full',
  ).map(({ value, label }) => {
    const average = (groups.get(value) ?? 0) / weeks;
    return { key: value, label, value: average, text: `${numberText(average, 1)}세트` };
  });
  return (
    <Card>
      <CardTitle title="부위별 한 주 평균 세트" />
      <BodyMap sets={muscles} scale="week" />
      <MeterList
        rows={rows}
        max={Math.max(GOOD_SETS.to * 1.25, ...rows.map((row) => row.value))}
        range={GOOD_SETS}
      />
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        옅은 띠는 근육을 키우기에 알맞다고 알려진 한 주 {GOOD_SETS.from}~{GOOD_SETS.to}세트예요.
        워밍업은 빼고, 함께 쓰는 부위는 반 세트로 세요.
      </ThemedText>
    </Card>
  );
}

const TOP_COUNT = 5;

/** 이 기간에 많이 한 종목과, 처음과 견주어 얼마나 늘었는지 */
function TopExercisesCard({ history, period }: { history: GymHistory; period: Period }) {
  const theme = useTheme();
  const rows = [...history.byExercise]
    .map(([key, sessions]) => ({
      key,
      sessions: sessions.filter(({ date }) => date >= period.from && date <= period.to),
    }))
    .map((row) => ({ ...row, times: timesDone(row.sessions) }))
    .filter(({ times }) => times > 0)
    .sort((a, b) => b.times - a.times)
    .slice(0, TOP_COUNT);
  if (rows.length === 0) return null;
  return (
    <Card>
      <CardTitle title="많이 한 종목" />
      <View>
        {rows.map(({ key, sessions, times }) => {
          const { entry } = sessions[0];
          const tracking = trackingOf(entry);
          // 무게 종목은 1RM 으로 견준다. 횟수가 많아 어림할 수 없으면 무게로 견준다.
          const kind =
            sessionValue(entry, 'oneRm') === null ? RECORD_KINDS[tracking][0] : 'oneRm';
          const last = sessionValue(entry, kind);
          const first = sessionValue(sessions[sessions.length - 1].entry, kind);
          const text = (value: number) => formatRecord(kind, value, tracking, entry.unit ?? 'kg');
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`${entry.name} 지난 기록 보기`}
              onPress={() => router.push({ pathname: '/gym/exercise', params: { key } })}
              style={({ pressed }) => [
                styles.row,
                { borderTopColor: theme.border, opacity: pressed ? 0.6 : 1 },
              ]}>
              <View style={styles.flex}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {entry.name}
                </ThemedText>
                {last !== null ? (
                  <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                    {RECORD_LABELS[kind]}{' '}
                    {first !== null && first !== last ? `${text(first)} → ${text(last)}` : text(last)}
                  </ThemedText>
                ) : null}
              </View>
              <ThemedText type="smallBold">{times}번</ThemedText>
              <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

function RecordsCard({
  history,
  period,
  today,
}: {
  history: GymHistory;
  period: Period;
  today: string;
}) {
  const theme = useTheme();
  const gold = useGold();
  const [count, setCount] = useState(5);
  const hits = inPeriod(history.workouts, period.from, period.to).flatMap((workout) =>
    (history.records.get(workout.id) ?? []).map((hit) => ({ hit, workout })),
  );
  return (
    <Card>
      <CardTitle title={`새 최고 기록 ${hits.length}개`} />
      {hits.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          이 기간에는 아직 없어요. 같은 종목을 두 번 이상 하면 지난 기록을 넘을 때마다 알려 드려요.
        </ThemedText>
      ) : (
        <View>
          {hits.slice(0, count).map(({ hit, workout }) => (
            <Pressable
              key={`${workout.id}-${hit.entryIndex}-${hit.kind}`}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/gym/workout', params: { id: workout.id } })}
              style={({ pressed }) => [
                styles.row,
                { borderTopColor: theme.border, opacity: pressed ? 0.6 : 1 },
              ]}>
              <Trophy size={16} color={gold} strokeWidth={2} />
              <View style={styles.flex}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {hit.name}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  {shortDate(workout.date, today)} · {RECORD_LABELS[hit.kind]}
                </ThemedText>
              </View>
              <View style={styles.values}>
                <ThemedText type="smallBold">
                  {formatRecord(hit.kind, hit.value, hit.tracking, hit.unit)}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  이전 {formatRecord(hit.kind, hit.previous, hit.tracking, hit.unit)}
                </ThemedText>
              </View>
            </Pressable>
          ))}
        </View>
      )}
      {hits.length > count ? (
        <Button
          label={`${hits.length - count}개 더 보기`}
          size="small"
          variant="secondary"
          onPress={() => setCount(count + 10)}
        />
      ) : null}
    </Card>
  );
}

// ───────────────────────── 3대 중량 ─────────────────────────

function BigThreeCard({
  history,
  unit,
  today,
}: {
  history: GymHistory;
  unit: WeightUnit;
  today: string;
}) {
  const bodyWeight = useBodyWeight();
  const lifts = BIG_THREE.map(({ key, label }) => ({
    key,
    label,
    oneRm: history.bests.get(key)?.get('oneRm')?.value ?? null,
  }));
  if (lifts.every((lift) => lift.oneRm === null)) return null;

  const whole = (kg: number) => formatWeight(Math.round(kg), unit);
  const total = lifts.reduce((sum, lift) => sum + (lift.oneRm ?? 0), 0);
  const complete = lifts.every((lift) => lift.oneRm !== null);
  const points = bigThreeTotals(history).map(({ date, total: kg }) =>
    datedPoint(date, fromKg(kg, unit), today),
  );
  const format = (value: number) => `${Math.round(value).toLocaleString('ko-KR')}${unit}`;

  return (
    <ChartCard
      title="3대 중량"
      points={points}
      format={format}
      emptyText={
        points.length < 2
          ? complete
            ? '한 번 더 최고 기록을 세우면 합계가 늘어나는 그래프를 그려 드려요.'
            : '스쿼트, 벤치프레스, 데드리프트를 모두 하면 합계를 보여 드려요.'
          : null
      }
      controls={
        <View style={styles.lifts}>
          {lifts.map((lift) => (
            <Pressable
              key={lift.key}
              accessibilityRole="button"
              accessibilityLabel={`${lift.label} 지난 기록 보기`}
              onPress={() => router.push({ pathname: '/gym/exercise', params: { key: lift.key } })}
              style={({ pressed }) => [styles.lift, { opacity: pressed ? 0.6 : 1 }]}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                {lift.label}
              </ThemedText>
              <ThemedText type="smallBold" style={styles.liftValue}>
                {lift.oneRm === null ? '–' : whole(lift.oneRm)}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      }
      footer={
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {complete
            ? `합계 ${whole(total)}${
                bodyWeight ? ` · 몸무게의 ${numberText(total / bodyWeight, 1)}배` : ''
              }. `
            : ''}
          적어 둔 무게와 횟수로 어림한 1RM이에요.
        </ThemedText>
      }>
      {points.length > 1 ? (
        <LineChart
          points={points}
          format={format}
          formatTick={(value) => value.toLocaleString('ko-KR')}
        />
      ) : null}
    </ChartCard>
  );
}

const styles = StyleSheet.create({
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  sideColumn: {
    width: 380,
    gap: Spacing.three,
  },
  mainColumn: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.three,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  values: {
    alignItems: 'flex-end',
  },
  lifts: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  lift: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  liftValue: {
    fontSize: 17,
    lineHeight: 23,
  },
});
