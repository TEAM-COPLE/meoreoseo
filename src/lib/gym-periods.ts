import { addDays } from './dates';
import type { GymHistory } from './gym-history';
import { weekStartOf } from './gym-history';

/** 분석 화면에서 고르는 기간과, 그 기간을 그래프 막대로 나누는 방법 */

export type PeriodKey = '4w' | '13w' | '26w' | '12m';

export const PERIOD_OPTIONS: readonly { value: PeriodKey; label: string }[] = [
  { value: '4w', label: '4주' },
  { value: '13w', label: '3개월' },
  { value: '26w', label: '6개월' },
  { value: '12m', label: '1년' },
];

/** 막대 하나가 맡는 날짜들 */
export type Bucket = {
  from: string;
  to: string;
  /** 그래프 아래에 적는 짧은 이름. 예: "12.20", "3월" */
  label: string;
  /** 자세한 이름. 예: "12월 20일 ~ 12월 26일", "2026년 3월" */
  name: string;
};

export type Period = {
  from: string;
  to: string;
  /** 견주어 볼 바로 앞 기간. 오늘까지 지난 날수가 같도록 잘라서 공평하게 비교한다 */
  beforeFrom: string;
  beforeTo: string;
  beforeLabel: string;
  bucketName: '주' | '달';
  /** 오래된 것부터 */
  buckets: Bucket[];
};

const monthDay = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8, 10))}일`;

function weeksPeriod(weeks: number, label: string, today: string): Period {
  const from = addDays(weekStartOf(today), (1 - weeks) * 7);
  return {
    from,
    to: today,
    beforeFrom: addDays(from, -7 * weeks),
    beforeTo: addDays(today, -7 * weeks),
    beforeLabel: `앞선 ${label}`,
    bucketName: '주',
    buckets: Array.from({ length: weeks }, (_, index) => {
      const start = addDays(from, index * 7);
      const end = addDays(start, 6);
      return {
        from: start,
        to: end,
        label: `${Number(start.slice(5, 7))}.${Number(start.slice(8, 10))}`,
        name: `${monthDay(start)} ~ ${monthDay(end)}`,
      };
    }),
  };
}

function monthsPeriod(today: string): Period {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  // 날짜는 글자로만 비교하므로 "2월 31일"처럼 없는 날이어도 괜찮다.
  const iso = (y: number, m: number, day: string) =>
    `${y + Math.floor(m / 12)}-${String((((m % 12) + 12) % 12) + 1).padStart(2, '0')}-${day}`;
  const from = iso(year, month - 11, '01');
  return {
    from,
    to: today,
    beforeFrom: iso(year - 1, month - 11, '01'),
    beforeTo: iso(year - 1, month, today.slice(8, 10)),
    beforeLabel: '지난해',
    bucketName: '달',
    buckets: Array.from({ length: 12 }, (_, index) => {
      const start = iso(year, month - 11 + index, '01');
      return {
        from: start,
        to: iso(year, month - 11 + index, '31'),
        label: `${Number(start.slice(5, 7))}월`,
        name: `${start.slice(0, 4)}년 ${Number(start.slice(5, 7))}월`,
      };
    }),
  };
}

export function periodOf(key: PeriodKey, today: string): Period {
  switch (key) {
    case '4w':
      return weeksPeriod(4, '4주', today);
    case '13w':
      return weeksPeriod(13, '3개월', today);
    case '26w':
      return weeksPeriod(26, '6개월', today);
    case '12m':
      return monthsPeriod(today);
  }
}

/**
 * 이 기간이 몇 주인지. 주 평균을 낼 때 나누는 수다.
 * 운동을 처음 적은 지 얼마 안 됐으면 그날부터만 세어서, 평균이 실제보다 작아 보이지 않게 한다.
 */
export function weeksIn(period: Period, history: GymHistory): number {
  const first = history.workouts.at(-1)?.date ?? period.to;
  const from = first > period.from ? weekStartOf(first) : period.from;
  const days = Math.round((Date.parse(period.to) - Date.parse(from)) / (24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, days / 7);
}
