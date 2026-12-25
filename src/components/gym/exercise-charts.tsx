import { useState } from 'react';

import { addDays } from '@/lib/dates';
import { formatClock, fromKg, shortDate, trackingOf, type Tracking, type WeightUnit } from '@/lib/gym';
import {
  RECORD_KINDS,
  RECORD_LABELS,
  sessionValue,
  type ExerciseSession,
  type RecordKind,
} from '@/lib/gym-history';

import { ChartCard, LineChart, type DatedPoint } from './charts';
import { Chip, ChipRow } from './common';

/** 종목 하나가 날마다 어떻게 늘었는지 보여 주는 그래프 */

const RANGES = [
  { days: 91, label: '3개월' },
  { days: 182, label: '6개월' },
  { days: 365, label: '1년' },
  { days: 0, label: '전체' },
] as const;

/** 처음에 보여 줄 기간(일) */
export const DEFAULT_RANGE = RANGES[0].days;

/** 그래프에 며칠 치를 그릴지 고르는 단추들. 0 이면 전체 */
export function RangeChips({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  return (
    <ChipRow>
      {RANGES.map((range) => (
        <Chip
          key={range.label}
          label={range.label}
          selected={days === range.days}
          onPress={() => onChange(range.days)}
        />
      ))}
    </ChipRow>
  );
}

/** 그래프의 점 하나로 바꾼다. */
export function datedPoint(date: string, value: number, today: string): DatedPoint {
  return {
    key: date,
    date,
    label: `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`,
    name: shortDate(date, today),
    value,
  };
}

/** 저장된 값을 그래프에 그릴 숫자와 글로 바꾼다. 무게는 화면 단위로 바꿔야 눈금이 딱 떨어진다. */
function displayOf(kind: RecordKind, tracking: Tracking, unit: WeightUnit) {
  const number = (value: number) => value.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  switch (kind) {
    case 'reps':
      return { read: (value: number) => value, text: (value: number) => `${number(value)}회`, tick: number };
    case 'seconds':
      return { read: (value: number) => value, text: formatClock, tick: formatClock };
    case 'distance': {
      const scale = tracking === 'carry' ? 1000 : 1;
      const name = tracking === 'carry' ? 'm' : 'km';
      return {
        read: (value: number) => value * scale,
        text: (value: number) => `${number(value)}${name}`,
        tick: number,
      };
    }
    case 'speed':
      return { read: (value: number) => value, text: (value: number) => `${number(value)}km/h`, tick: number };
    default:
      return {
        // 도움받은 무게는 음수로 담겨 있어서 되돌려 놓는다.
        read: (value: number) => fromKg(Math.abs(value), unit),
        text: (value: number) => `${number(value)}${unit}`,
        tick: number,
      };
  }
}

export function ExerciseCharts({
  sessions,
  tracking,
  unit,
  today,
}: {
  /** 최근 것이 먼저 */
  sessions: readonly ExerciseSession[];
  tracking: Tracking;
  unit: WeightUnit;
  today: string;
}) {
  const kinds: readonly RecordKind[] = RECORD_KINDS[tracking].filter(
    (item) => item !== 'setVolume',
  );
  const [picked, setPicked] = useState<RecordKind>(kinds[0]);
  const [days, setDays] = useState<number>(DEFAULT_RANGE);
  const kind = kinds.includes(picked) ? picked : kinds[0];
  const { read, text, tick } = displayOf(kind, tracking, unit);
  const from = days > 0 ? addDays(today, -days) : '';

  // 같은 날 두 번 했으면 더 좋은 기록을 그린다.
  const byDate = new Map<string, number>();
  for (const { date, entry } of [...sessions].reverse()) {
    if (date < from || trackingOf(entry) !== tracking) continue;
    const value = sessionValue(entry, kind);
    if (value !== null) byDate.set(date, Math.max(byDate.get(date) ?? -Infinity, value));
  }
  const points = [...byDate].map(([date, value]) => datedPoint(date, read(value), today));

  return (
    <ChartCard
      title={RECORD_LABELS[kind]}
      points={points}
      format={text}
      emptyText={points.length === 0 ? '이 기간에는 그릴 기록이 없어요.' : null}
      controls={
        <>
          <RangeChips days={days} onChange={setDays} />
          {kinds.length > 1 ? (
            <ChipRow>
              {kinds.map((item) => (
                <Chip
                  key={item}
                  label={RECORD_LABELS[item]}
                  selected={item === kind}
                  onPress={() => setPicked(item)}
                />
              ))}
            </ChipRow>
          ) : null}
        </>
      }>
      {points.length > 0 ? <LineChart points={points} format={text} formatTick={tick} /> : null}
    </ChartCard>
  );
}
