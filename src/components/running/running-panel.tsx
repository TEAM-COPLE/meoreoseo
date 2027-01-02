import { router } from 'expo-router';
import { Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ChartCard, ColumnChart, LineChart } from '@/components/gym/charts';
import { CardTitle, Chip, ChipRow, StatTile, TileRow, useGold } from '@/components/gym/common';
import { datedPoint } from '@/components/gym/exercise-charts';
import { ThemedText } from '@/components/themed-text';
import { Card, ListStatus } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Spacing } from '@/constants/theme';
import { useRuns } from '@/hooks/use-runs';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { formatClock, numberText, shortDate } from '@/lib/gym';
import { weekStartOf } from '@/lib/gym-history';
import { PERIOD_OPTIONS, periodOf, type Period, type PeriodKey } from '@/lib/gym-periods';
import {
  formatKm,
  formatPace,
  RECORD_DISTANCES,
  runStats,
  shoeTotals,
  type RunHistory,
  type RunStats,
} from '@/lib/running';
import { formatMinutes } from '@/lib/workouts';

import { StartRunCard } from './start-run-card';

const openRun = (id: string) => router.push({ pathname: '/run', params: { id } });

/** 운동 화면의 분석 탭 가운데 러닝: 달린 거리, 페이스 흐름, 최고 기록, 신발 */
export function RunningPanel({ wide, onAdd }: { wide: boolean; onAdd: () => void }) {
  const { history, isPending, error, refetch } = useRuns();
  const today = useTodayISO();
  const [key, setKey] = useState<PeriodKey>('4w');
  const { runs } = history;

  if (runs.length === 0) {
    return (
      <>
        <ListStatus
          loading={isPending}
          error={error}
          empty
          emptyText="러닝을 적으면 달린 거리, 페이스 흐름, 최고 기록을 그래프로 보여 드려요."
          onRetry={() => refetch()}
        />
        {isPending || error ? null : <StartRunCard onAdd={onAdd} />}
      </>
    );
  }

  const period = periodOf(key, today);
  const side = (
    <>
      <StartRunCard onAdd={onAdd} />
      <NowCard history={history} today={today} />
      <BestCard history={history} today={today} />
      <ShoeCard history={history} today={today} />
    </>
  );
  const main = (
    <>
      <Segmented options={PERIOD_OPTIONS} value={key} onChange={setKey} singleLine />
      <PeriodTiles history={history} period={period} />
      <AmountChart history={history} period={period} />
      <PaceChart history={history} period={period} today={today} />
    </>
  );
  return wide ? (
    <View style={styles.columns}>
      <View style={styles.sideColumn}>{side}</View>
      <View style={styles.mainColumn}>{main}</View>
    </View>
  ) : (
    <>
      <StartRunCard onAdd={onAdd} />
      <NowCard history={history} today={today} />
      {main}
      <BestCard history={history} today={today} />
      <ShoeCard history={history} today={today} />
    </>
  );
}

/** 이번 주와 이번 달에 달린 거리 */
function NowCard({ history, today }: { history: RunHistory; today: string }) {
  const week = runStats(history.runs, weekStartOf(today), today);
  const month = runStats(history.runs, `${today.slice(0, 7)}-01`, today);
  return (
    <TileRow>
      <StatTile label="이번 주" value={formatKm(week.km)} note={`${week.count}번 달렸어요`} />
      <StatTile label="이번 달" value={formatKm(month.km)} note={`${month.count}번 달렸어요`} />
    </TileRow>
  );
}

function PeriodTiles({ history, period }: { history: RunHistory; period: Period }) {
  const now = runStats(history.runs, period.from, period.to);
  const before = runStats(history.runs, period.beforeFrom, period.beforeTo);

  /** 앞 기간과 견준 글. 앞 기간에 기록이 없으면 견주지 않는다 */
  function note(pick: (stats: RunStats) => number, format: (value: number) => string) {
    if (before.count === 0) return null;
    const change = pick(now) - pick(before);
    const text = format(Math.abs(change));
    if (text === format(0)) return `${period.beforeLabel}하고 같아요`;
    return `${period.beforeLabel}보다 ${change > 0 ? '+' : '−'}${text}`;
  }

  const paceChange =
    now.pace !== null && before.pace !== null ? Math.round(before.pace - now.pace) : null;
  const minutes = (seconds: number) => formatMinutes(Math.round(seconds / 60));
  return (
    <TileRow>
      <StatTile
        label="거리"
        value={formatKm(now.km)}
        note={note((stats) => stats.km, formatKm)}
      />
      <StatTile
        label="횟수"
        value={`${now.count}번`}
        note={note((stats) => stats.count, (value) => `${value}번`)}
      />
      <StatTile
        label="시간"
        value={minutes(now.seconds)}
        note={note((stats) => stats.seconds, minutes)}
      />
      <StatTile
        label="평균 페이스"
        value={now.pace === null ? '–' : `${formatPace(now.pace)}/km`}
        note={
          paceChange === null
            ? null
            : paceChange === 0
              ? `${period.beforeLabel}하고 같아요`
              : `${period.beforeLabel}보다 ${Math.abs(paceChange)}초 ${paceChange > 0 ? '빨라요' : '느려요'}`
        }
      />
    </TileRow>
  );
}

type Metric = 'km' | 'count' | 'minutes';

const METRICS: readonly { value: Metric; label: string }[] = [
  { value: 'km', label: '거리' },
  { value: 'count', label: '횟수' },
  { value: 'minutes', label: '시간' },
];

/** 주마다(1년이면 달마다) 얼마나 달렸는지 */
function AmountChart({ history, period }: { history: RunHistory; period: Period }) {
  const [metric, setMetric] = useState<Metric>('km');
  const values = period.buckets.map((bucket) => {
    const stats = runStats(history.runs, bucket.from, bucket.to);
    return metric === 'minutes' ? Math.round(stats.seconds / 60) : stats[metric];
  });
  // 두 시간이 넘으면 눈금을 시간으로 적는다.
  const inHours = metric === 'minutes' && Math.max(...values) > 120;
  const points = period.buckets.map((bucket, index) => ({
    key: bucket.from,
    label: bucket.label,
    name: bucket.name,
    value: inHours ? values[index] / 60 : values[index],
  }));
  const format = (value: number) =>
    metric === 'km'
      ? formatKm(value)
      : metric === 'count'
        ? `${value}번`
        : formatMinutes(Math.round(inHours ? value * 60 : value));
  const tick = (value: number) =>
    metric === 'km'
      ? `${numberText(value)}km`
      : metric === 'minutes'
        ? `${numberText(value)}${inHours ? '시간' : '분'}`
        : numberText(value);
  return (
    <ChartCard
      title={`${period.bucketName}마다 달린 ${METRICS.find((item) => item.value === metric)?.label}`}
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
      <ColumnChart points={points} format={format} formatTick={tick} />
    </ChartCard>
  );
}

/** 러닝마다의 평균 페이스. 빠를수록 위에 오도록, 1km 에 걸린 분을 음수로 바꿔 그린다. */
function PaceChart({
  history,
  period,
  today,
}: {
  history: RunHistory;
  period: Period;
  today: string;
}) {
  const points = history.runs
    .filter((run) => run.km && run.date >= period.from && run.date <= period.to)
    .map((run) => ({
      ...datedPoint(run.date, -(run.detail.seconds / (run.km ?? 1)) / 60, today),
      key: run.id,
    }))
    .reverse();
  const format = (value: number) => `${formatPace(-value * 60)}/km`;
  return (
    <ChartCard
      title="페이스 흐름"
      points={points}
      format={format}
      emptyText={
        points.length < 2 ? '이 기간에 거리를 적은 러닝이 두 번 이상이면 그래프를 그려 드려요.' : null
      }
      footer={
        points.length < 2 ? null : (
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            위로 올라갈수록 빨리 달린 거예요.
          </ThemedText>
        )
      }>
      {points.length > 1 ? (
        <LineChart
          points={points}
          format={format}
          formatTick={(value) => formatPace(-value * 60)}
        />
      ) : null}
    </ChartCard>
  );
}

/** 거리마다 가장 빨리 달린 시간. 누르면 그날 기록이 열린다. */
function BestCard({ history, today }: { history: RunHistory; today: string }) {
  const theme = useTheme();
  const gold = useGold();
  const rows = RECORD_DISTANCES.flatMap(({ key }) => history.bests.get(key) ?? []);
  return (
    <Card>
      <CardTitle title="최고 기록" />
      {rows.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          1km 넘게 달린 거리를 적으면 보여 드려요.
        </ThemedText>
      ) : (
        <View>
          {rows.map(({ key, label, seconds, run }) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={`${label} 최고 기록 ${formatClock(seconds)}. 그날 기록 보기`}
              onPress={() => openRun(run.id)}
              style={({ pressed }) => [
                styles.row,
                { borderTopColor: theme.border, opacity: pressed ? 0.6 : 1 },
              ]}>
              <Trophy size={16} color={gold} strokeWidth={2} />
              <View style={styles.flex}>
                <ThemedText type="smallBold">{label}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                  {shortDate(run.date, today)}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={styles.tabular}>
                {formatClock(seconds)}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      )}
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        평균 페이스와 구간 기록으로 어림한 시간이에요. 구간을 적으면 더 정확해져요.
      </ThemedText>
    </Card>
  );
}

function ShoeCard({ history, today }: { history: RunHistory; today: string }) {
  const theme = useTheme();
  const shoes = shoeTotals(history.runs);
  if (shoes.length === 0) return null;
  return (
    <Card>
      <CardTitle title="신발마다 달린 거리" />
      <View>
        {shoes.map((shoe) => (
          <View key={shoe.name} style={[styles.row, { borderTopColor: theme.border }]}>
            <View style={styles.flex}>
              <ThemedText type="smallBold" numberOfLines={1}>
                {shoe.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                {shoe.count}번 · 마지막 {shortDate(shoe.last, today)}
              </ThemedText>
            </View>
            <ThemedText type="smallBold" style={styles.tabular}>
              {formatKm(shoe.km)}
            </ThemedText>
          </View>
        ))}
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        러닝화는 보통 500~800km를 달리면 바꾸는 것이 좋다고 해요.
      </ThemedText>
    </Card>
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
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
