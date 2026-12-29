import type { RunJson, RunSplitJson, Tables } from './database.types';
import { formatClock, numberText, parseClock } from './gym';

/**
 * 러닝 기록 도우미: 페이스, 최고 기록, 기간별 합계, 신발별 거리, 입력한 글자 읽기.
 * 저장 모양(RunJson)의 뜻은 database.types.ts 에 있다. 합계와 최고 기록은 저장하지 않고 앱에서 계산한다.
 */

export type { RunJson, RunSplitJson };
export type RunKind = NonNullable<RunJson['kind']>;
export type RunPlace = NonNullable<RunJson['place']>;

/** 러닝 기록의 운동 이름표 (workouts.activity) */
export const RUNNING = 'running';

export const RUN_KINDS: readonly { value: RunKind; label: string }[] = [
  { value: 'easy', label: '편하게' },
  { value: 'long', label: '길게' },
  { value: 'tempo', label: '템포' },
  { value: 'interval', label: '인터벌' },
  { value: 'race', label: '대회' },
  { value: 'recovery', label: '회복' },
];

export const RUN_PLACES: readonly { value: RunPlace; label: string }[] = [
  { value: 'outdoor', label: '야외' },
  { value: 'treadmill', label: '러닝머신' },
  { value: 'track', label: '트랙' },
];

export function runKindLabel(kind: RunKind | undefined): string | null {
  return RUN_KINDS.find((item) => item.value === kind)?.label ?? null;
}

export function runPlaceLabel(place: RunPlace | undefined): string | null {
  return RUN_PLACES.find((item) => item.value === place)?.label ?? null;
}

type WorkoutRow = Tables<'workouts'>;

/** 초를 workouts.duration_minutes 에 남길 분으로 바꾼다. (1~1440) */
export function wholeMinutes(seconds: number): number {
  return Math.min(1440, Math.max(1, Math.round(seconds / 60)));
}

/**
 * 러닝 기록의 자세한 내용. 분만 적은 예전 기록이면 시간만 들어 있다. 러닝이 아니면 null
 *
 * run 칸을 모르는 예전 앱에서 시간을 고치면 분만 바뀐다.
 * 그때는 새로 고친 분을 믿고, 더는 맞지 않는 구간 기록은 쓰지 않는다.
 */
export function runOf(
  w: Pick<WorkoutRow, 'activity' | 'duration_minutes'> & Partial<Pick<WorkoutRow, 'run'>>,
): RunJson | null {
  if (w.activity !== RUNNING) return null;
  if (w.run && wholeMinutes(w.run.seconds) === w.duration_minutes) return w.run;
  if (!w.duration_minutes) return null;
  const { splits: _old, ...rest } = w.run ?? {};
  return { ...rest, seconds: w.duration_minutes * 60 };
}

// ───────────────────────── 화면에 보여 줄 글 ─────────────────────────

/** 1km 에 걸린 시간을 러닝에서 쓰는 모양으로. 예: 330 → 5'30" */
export function formatPace(secondsPerKm: number): string {
  const total = Math.round(secondsPerKm);
  return `${Math.floor(total / 60)}'${String(total % 60).padStart(2, '0')}"`;
}

export function formatKm(km: number): string {
  return `${numberText(km)}km`;
}

/** 예: "템포 · 5km · 27:36 · 5'31"/km" */
export function runLabel(run: RunJson, km: number): string {
  return [
    runKindLabel(run.kind),
    formatKm(km),
    formatClock(run.seconds),
    `${formatPace(run.seconds / km)}/km`,
  ]
    .filter(Boolean)
    .join(' · ');
}

// ───────────────────────── 지난 러닝 돌아보기 ─────────────────────────

/** 러닝 한 번 */
export type Run = {
  id: string;
  date: string;
  /** 거리를 적지 않았으면 null */
  km: number | null;
  detail: RunJson;
};

export type RecordKey = '1k' | '5k' | '10k' | 'half' | 'full';

/** 최고 기록을 따지는 거리들 */
export const RECORD_DISTANCES: readonly { key: RecordKey; km: number; label: string }[] = [
  { key: '1k', km: 1, label: '1km' },
  { key: '5k', km: 5, label: '5km' },
  { key: '10k', km: 10, label: '10km' },
  { key: 'half', km: 21.0975, label: '하프' },
  { key: 'full', km: 42.195, label: '풀코스' },
];

/** 하프를 21km 로 적는 것처럼 아주 조금 모자란 거리는 그 거리를 뛴 것으로 본다. */
const ENOUGH = 0.99;

/**
 * 이 러닝에서 target km 를 가장 빨리 뛴 시간(초). 그만큼 뛰지 않았으면 null
 *
 * 전체 평균 페이스와, 이어진 구간 기록 가운데 가장 빠른 것으로 어림한다.
 * 인터벌은 구간 사이에 쉬므로 이어 붙이지 않고, 구간 하나가 그 거리를 채울 때만 센다.
 */
export function bestTime(run: Pick<Run, 'km' | 'detail'>, target: number): number | null {
  const need = target * ENOUGH;
  const interval = run.detail.kind === 'interval';
  const times: number[] = [];
  if (run.km && run.km >= need && !interval) {
    times.push((run.detail.seconds * target) / run.km);
  }
  const splits = run.detail.splits ?? [];
  for (let from = 0; from < splits.length; from += 1) {
    let km = 0;
    let seconds = 0;
    const last = interval ? from : splits.length - 1;
    for (let to = from; to <= last; to += 1) {
      km += splits[to].km;
      seconds += splits[to].seconds;
      if (km >= need) {
        times.push((seconds * target) / km);
        break;
      }
    }
  }
  return times.length > 0 ? Math.round(Math.min(...times)) : null;
}

export type RunRecord = { key: RecordKey; label: string; seconds: number };
export type RunRecordHit = RunRecord & {
  /** 바로 전까지의 최고 기록(초) */
  previous: number;
};

export type RunHistory = {
  /** 최근 것부터 */
  runs: readonly Run[];
  bests: ReadonlyMap<RecordKey, RunRecord & { run: Run }>;
  /** 러닝 id → 그날 새로 세운 최고 기록. 그 거리를 처음 뛴 날은 넣지 않는다 */
  hits: ReadonlyMap<string, readonly RunRecordHit[]>;
};

type HistoryRow = Pick<
  WorkoutRow,
  'id' | 'workout_date' | 'created_at' | 'activity' | 'duration_minutes' | 'distance_km' | 'run'
>;

export function buildRunHistory(rows: readonly HistoryRow[]): RunHistory {
  const oldest = rows
    .filter((row) => row.activity === RUNNING)
    .sort((a, b) =>
      a.workout_date === b.workout_date
        ? a.created_at < b.created_at
          ? -1
          : 1
        : a.workout_date < b.workout_date
          ? -1
          : 1,
    );
  const runs: Run[] = [];
  const bests = new Map<RecordKey, RunRecord & { run: Run }>();
  const hits = new Map<string, RunRecordHit[]>();
  for (const row of oldest) {
    const detail = runOf(row);
    if (!detail) continue;
    const run: Run = { id: row.id, date: row.workout_date, km: row.distance_km, detail };
    runs.push(run);
    for (const { key, km, label } of RECORD_DISTANCES) {
      const seconds = bestTime(run, km);
      if (seconds === null) continue;
      const before = bests.get(key);
      if (before && before.seconds <= seconds) continue;
      bests.set(key, { key, label, seconds, run });
      if (before) {
        hits.set(run.id, [
          ...(hits.get(run.id) ?? []),
          { key, label, seconds, previous: before.seconds },
        ]);
      }
    }
  }
  return { runs: runs.reverse(), bests, hits };
}

export type RunStats = {
  count: number;
  km: number;
  seconds: number;
  /** 평균 페이스(초/km). 거리를 적은 러닝이 없으면 null */
  pace: number | null;
};

export function runStats(runs: readonly Run[], from: string, to: string): RunStats {
  const list = runs.filter((run) => run.date >= from && run.date <= to);
  const measured = list.filter((run) => run.km);
  const km = measured.reduce((sum, run) => sum + (run.km ?? 0), 0);
  const measuredSeconds = measured.reduce((sum, run) => sum + run.detail.seconds, 0);
  return {
    count: list.length,
    km,
    seconds: list.reduce((sum, run) => sum + run.detail.seconds, 0),
    pace: km > 0 ? measuredSeconds / km : null,
  };
}

export type ShoeTotal = { name: string; km: number; count: number; last: string };

/** 신발마다 달린 거리. 최근에 신은 것부터 */
export function shoeTotals(runs: readonly Run[]): ShoeTotal[] {
  const totals = new Map<string, ShoeTotal>();
  for (const run of runs) {
    const name = run.detail.shoe;
    if (!name) continue;
    const total = totals.get(name);
    if (total) {
      total.km += run.km ?? 0;
      total.count += 1;
    } else {
      totals.set(name, { name, km: run.km ?? 0, count: 1, last: run.date });
    }
  }
  return [...totals.values()];
}

// ───────────────────────── 입력 양식 ─────────────────────────

/** 구간 기록 한 줄. 다 쓰기 전에는 숫자가 아닐 수 있어서 글자로 들고 있는다. */
export type SplitDraft = { key: number; km: string; clock: string };

export type RunDraft = {
  /** 달린 시간. 예: "27:36" */
  clock: string;
  kind: RunKind | null;
  place: RunPlace | null;
  splits: readonly SplitDraft[];
  avgHr: string;
  maxHr: string;
  cadence: string;
  climb: string;
  shoe: string;
};

export const MAX_SPLITS = 100;
export const MAX_SHOE_LENGTH = 40;

const textOf = (value: number | undefined) => (value === undefined ? '' : String(value));

export function runDraftOf(run: RunJson | null): RunDraft {
  return {
    clock: run ? formatClock(run.seconds) : '',
    kind: run?.kind ?? null,
    place: run?.place ?? null,
    splits: (run?.splits ?? []).map((split, key) => ({
      key,
      km: String(split.km),
      clock: formatClock(split.seconds),
    })),
    avgHr: textOf(run?.avgHr),
    maxHr: textOf(run?.maxHr),
    cadence: textOf(run?.cadence),
    climb: textOf(run?.climb),
    shoe: run?.shoe ?? '',
  };
}

/** 시간과 거리 말고 더 적은 것이 있는지. 있으면 양식을 펼친 채로 연다. */
export function hasRunDetail(draft: RunDraft): boolean {
  return Boolean(
    draft.kind ||
      draft.place ||
      draft.splits.length > 0 ||
      draft.avgHr ||
      draft.maxHr ||
      draft.cadence ||
      draft.climb ||
      draft.shoe,
  );
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** 소수점까지 쓸 수 있는 양수. 숫자가 아니면 null */
export function readKm(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const km = round2(Number(trimmed));
  return km > 0 ? km : null;
}

/** 다 적은 구간만 골라 숫자로 바꾼다. */
export function readSplits(splits: readonly SplitDraft[]): RunSplitJson[] {
  return splits.flatMap((split) => {
    const km = readKm(split.km);
    const seconds = parseClock(split.clock);
    return km && seconds ? [{ km, seconds }] : [];
  });
}

/** 전체 거리를 1km 씩 나눈 빈 줄들. 남는 거리는 마지막 줄에 넣는다. 예: 5.4 → 1, 1, 1, 1, 1, 0.4 */
export function kilometerSplits(km: number): SplitDraft[] {
  const whole = Math.min(MAX_SPLITS - 1, Math.floor(km));
  const rest = round2(km - whole);
  const parts = Array.from({ length: whole }, () => 1);
  if (rest > 0 && rest < 1) parts.push(rest);
  return parts.map((part, key) => ({ key, km: String(part), clock: '' }));
}

/** 입력한 글자들을 저장할 모양으로 바꾼다. 잘못된 칸이 있으면 안내 문장을 돌려준다. */
export function readRunDraft(draft: RunDraft): { run: RunJson } | { problem: string } {
  const seconds = parseClock(draft.clock);
  if (!seconds) return { problem: '달린 시간을 적어 주세요. 27분 36초면 2736 이라고 적으면 돼요.' };
  if (seconds > 86400) return { problem: '달린 시간은 24시간까지 적을 수 있어요.' };

  // 끝쪽에 비워 둔 구간은 적지 않은 것으로 본다. 가운데가 비면 이어 달린 기록을 잘못 세게 되므로 알려 준다.
  const lastFilled = draft.splits.findLastIndex((split) => parseClock(split.clock));
  for (const [index, split] of draft.splits.slice(0, lastFilled + 1).entries()) {
    const km = readKm(split.km);
    if (!km || km > 1000) {
      return { problem: `${index + 1}번째 구간의 거리를 숫자로 적어 주세요.` };
    }
    if (!parseClock(split.clock)) {
      return { problem: `${index + 1}번째 구간의 시간을 적어 주세요.` };
    }
  }

  const numbers = [
    { key: 'avgHr', label: '평균 심박수', min: 30, max: 250 },
    { key: 'maxHr', label: '최고 심박수', min: 30, max: 250 },
    { key: 'cadence', label: '케이던스', min: 50, max: 300 },
    { key: 'climb', label: '오른 높이', min: 0, max: 10000 },
  ] as const;
  const read: Partial<Record<(typeof numbers)[number]['key'], number>> = {};
  for (const { key, label, min, max } of numbers) {
    const text = draft[key].trim();
    if (!text) continue;
    const value = Number(text);
    if (!/^\d+$/.test(text) || value < min || value > max) {
      return { problem: `${label}는 ${min}~${max} 사이 숫자로 적어 주세요.` };
    }
    read[key] = value;
  }
  if (read.avgHr && read.maxHr && read.avgHr > read.maxHr) {
    return { problem: '평균 심박수가 최고 심박수보다 높아요. 다시 확인해 주세요.' };
  }

  const splits = readSplits(draft.splits);
  const shoe = draft.shoe.trim();
  return {
    run: {
      seconds,
      ...(draft.kind ? { kind: draft.kind } : null),
      ...(draft.place ? { place: draft.place } : null),
      ...(splits.length > 0 ? { splits } : null),
      ...read,
      ...(shoe ? { shoe } : null),
    },
  };
}
