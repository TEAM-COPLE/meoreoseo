import type { GymExerciseJson, GymSetJson, GymTracking } from './database.types';
import { formatDate, parseISODate } from './dates';

/**
 * 헬스 기록의 기본 규칙: 무엇을 적는지, 무게 단위, 1RM·볼륨 계산, 화면에 보여 줄 글.
 *
 * 저장할 때 무게는 항상 kg, 시간은 초, 거리는 km 로 남긴다.
 * 파운드(lb)로 보는 사람에게는 보여 줄 때와 입력받을 때만 바꾼다.
 */

export type Tracking = GymTracking;
export type GymSet = GymSetJson;
export type GymExercise = GymExerciseJson;
export type SetKind = NonNullable<GymSet['kind']>;
export type WeightUnit = 'kg' | 'lb';
/** 세트에서 숫자를 적는 칸 */
export type SetField = 'weight' | 'reps' | 'seconds' | 'distance';

// ───────────────────────── 종목마다 적는 칸 ─────────────────────────

export const TRACKING_FIELDS: Record<Tracking, readonly SetField[]> = {
  weight: ['weight', 'reps'],
  bodyweight: ['weight', 'reps'],
  assisted: ['weight', 'reps'],
  reps: ['reps'],
  time: ['seconds'],
  'weight-time': ['weight', 'seconds'],
  cardio: ['distance', 'seconds'],
  carry: ['weight', 'distance'],
};

/** 세트를 끝내려면 꼭 있어야 하는 칸. 유산소는 거리와 시간 중 하나만 있으면 된다. */
const REQUIRED_FIELDS: Record<Tracking, readonly SetField[]> = {
  weight: ['weight', 'reps'],
  bodyweight: ['reps'],
  assisted: ['reps'],
  reps: ['reps'],
  time: ['seconds'],
  'weight-time': ['seconds'],
  cardio: [],
  carry: ['distance'],
};

export const TRACKING_OPTIONS: readonly { value: Tracking; label: string; example: string }[] = [
  { value: 'weight', label: '무게 × 횟수', example: '60kg × 10회 (벤치프레스, 랫풀다운)' },
  { value: 'bodyweight', label: '맨몸 + 더한 무게', example: '+10kg × 8회 (턱걸이, 딥스)' },
  { value: 'assisted', label: '맨몸 − 도움받은 무게', example: '−20kg × 8회 (어시스트 턱걸이)' },
  { value: 'reps', label: '횟수만', example: '20회 (팔굽혀펴기, 버피)' },
  { value: 'time', label: '시간만', example: '1분 30초 (플랭크)' },
  { value: 'weight-time', label: '무게 + 시간', example: '10kg으로 1분 (무게 얹은 플랭크)' },
  { value: 'cardio', label: '거리 + 시간', example: '3km, 20분 (러닝머신)' },
  { value: 'carry', label: '무게 + 거리', example: '24kg으로 40m (파머스 워크)' },
];

/** 이 종목에서 무엇을 적는지. 보통 종목은 저장할 때 생략한다. */
export function trackingOf(entry: Pick<GymExercise, 'tracking'>): Tracking {
  return entry.tracking ?? 'weight';
}

/** 세트를 끝낼 수 있을 만큼 적었는지. 빠진 칸이 있으면 그 칸을, 다 적었으면 null 을 돌려준다. */
export function missingField(set: GymSet, tracking: Tracking): SetField | null {
  if (tracking === 'cardio') {
    return set.seconds || set.distance ? null : 'seconds';
  }
  return (
    REQUIRED_FIELDS[tracking].find((field) =>
      // 무게는 0kg 도 적은 것으로 친다. 나머지는 1 이상이어야 뜻이 있다.
      field === 'weight' ? set.weight === undefined : !set[field],
    ) ?? null
  );
}

/** 무게 칸의 이름. 맨몸 종목은 "더한 무게", 보조 종목은 "도움받은 무게"다. */
export function weightHeader(tracking: Tracking, unit: WeightUnit): string {
  if (tracking === 'bodyweight' || tracking === 'weight-time') return `+${unit}`;
  if (tracking === 'assisted') return `−${unit}`;
  return unit;
}

export function fieldHeader(field: SetField, tracking: Tracking, unit: WeightUnit): string {
  switch (field) {
    case 'weight':
      return weightHeader(tracking, unit);
    case 'reps':
      return '회';
    case 'seconds':
      return '시간';
    case 'distance':
      return tracking === 'carry' ? 'm' : 'km';
  }
}

// ───────────────────────── 세트 종류 ─────────────────────────

export const SET_KINDS: readonly {
  value: SetKind | null;
  label: string;
  /** 세트 번호 자리에 들어가는 짧은 이름 */
  short: string;
  description: string;
}[] = [
  { value: null, label: '본 세트', short: '', description: '보통 세트예요.' },
  {
    value: 'warmup',
    label: '워밍업',
    short: '웜업',
    description: '몸을 푸는 가벼운 세트. 볼륨과 최고 기록에는 넣지 않아요.',
  },
  {
    value: 'drop',
    label: '드롭 세트',
    short: '드롭',
    description: '쉬지 않고 무게만 줄여서 이어 하는 세트예요.',
  },
  {
    value: 'failure',
    label: '실패 지점까지',
    short: '실패',
    description: '더 들 수 없을 때까지 한 세트예요.',
  },
];

export function setKindLabel(kind: SetKind | undefined | null): string {
  return SET_KINDS.find((item) => item.value === (kind ?? null))?.label ?? '본 세트';
}

/** 워밍업이 아닌 세트. 볼륨·세트 수·최고 기록은 이 세트들로만 계산한다. */
export function isWorkingSet(set: Pick<GymSet, 'kind'>): boolean {
  return set.kind !== 'warmup';
}

/** 힘든 정도(RPE)로 고를 수 있는 값과 뜻 */
export const RPE_OPTIONS: readonly { value: number; description: string }[] = [
  { value: 6, description: '4번 더 할 수 있었어요' },
  { value: 7, description: '3번 더 할 수 있었어요' },
  { value: 7.5, description: '2~3번 더 할 수 있었어요' },
  { value: 8, description: '2번 더 할 수 있었어요' },
  { value: 8.5, description: '1~2번 더 할 수 있었어요' },
  { value: 9, description: '1번 더 할 수 있었어요' },
  { value: 9.5, description: '1번 더 될 듯 말 듯했어요' },
  { value: 10, description: '더는 못 했어요' },
];

// ───────────────────────── 단위 바꾸기 ─────────────────────────

const KG_PER_LB = 0.45359237;

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round((value + Number.EPSILON) * scale) / scale;
}

/** 화면에서 적은 무게를 저장할 kg 으로 바꾼다. */
export function toKg(value: number, unit: WeightUnit): number {
  return round(unit === 'lb' ? value * KG_PER_LB : value, 3);
}

/** 운동 한 번의 합계를 보여 줄 단위. 모든 종목을 lb 로 적었을 때만 lb 로 보여 준다. */
export function sessionUnit(exercises: readonly Pick<GymExercise, 'unit'>[]): WeightUnit {
  return exercises.length > 0 && exercises.every((entry) => entry.unit === 'lb') ? 'lb' : 'kg';
}

/** 저장된 kg 을 화면 단위의 숫자로 바꾼다. */
export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? round(kg / KG_PER_LB, 1) : round(kg, 2);
}

// ───────────────────────── 계산 ─────────────────────────

/** 세트 하나의 볼륨(kg × 횟수). 도움받은 무게나 시간·거리 종목은 볼륨이 없다. */
export function setVolume(set: GymSet, tracking: Tracking): number {
  if (tracking !== 'weight' && tracking !== 'bodyweight') return 0;
  return (set.weight ?? 0) * (set.reps ?? 0);
}

/** 1RM(한 번만 들 수 있는 최대 무게)을 추정할 수 있는 최대 횟수. 이보다 많이 들면 오차가 커진다. */
export const ONE_RM_MAX_REPS = 12;

/** 1RM 추정값(kg). Epley 공식: 무게 × (1 + 횟수 ÷ 30). 계산할 수 없으면 null */
export function estimateOneRm(weight: number, reps: number): number | null {
  if (weight <= 0 || reps < 1 || reps > ONE_RM_MAX_REPS) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** 1RM 이 이만큼일 때 그 횟수만큼 들 수 있는 무게(kg). 위 공식을 거꾸로 푼 것 */
export function weightForReps(oneRm: number, reps: number): number {
  return reps <= 1 ? oneRm : oneRm / (1 + reps / 30);
}

export type SessionTotals = {
  /** 종목 수 */
  exercises: number;
  /** 워밍업을 뺀 세트 수 */
  sets: number;
  reps: number;
  /** 든 무게의 합(kg) */
  volume: number;
  /** 유산소처럼 거리를 적은 종목의 거리 합(km) */
  distance: number;
};

/** 운동 한 번의 합계 */
export function sessionTotals(exercises: readonly GymExercise[]): SessionTotals {
  const totals: SessionTotals = {
    exercises: exercises.length,
    sets: 0,
    reps: 0,
    volume: 0,
    distance: 0,
  };
  for (const entry of exercises) {
    const tracking = trackingOf(entry);
    for (const set of entry.sets) {
      if (!isWorkingSet(set)) continue;
      totals.sets += 1;
      totals.reps += set.reps ?? 0;
      totals.volume += setVolume(set, tracking);
      if (tracking === 'cardio') totals.distance += set.distance ?? 0;
    }
  }
  return totals;
}

// ───────────────────────── 원판 계산 ─────────────────────────

export const PLATES: Record<WeightUnit, readonly number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 1.25],
  lb: [45, 35, 25, 10, 5, 2.5],
};

export const BARS: Record<WeightUnit, readonly { value: number; label: string }[]> = {
  kg: [
    { value: 20, label: '20kg 바벨' },
    { value: 15, label: '15kg 바벨' },
    { value: 10, label: '10kg 바' },
    { value: 0, label: '바 무게 없음' },
  ],
  lb: [
    { value: 45, label: '45lb 바벨' },
    { value: 35, label: '35lb 바벨' },
    { value: 25, label: '25lb 바' },
    { value: 0, label: '바 무게 없음' },
  ],
};

export type PlateResult = {
  /** 한쪽에 끼울 원판. 무거운 것부터 */
  side: number[];
  /** 원판을 끼웠을 때의 실제 무게(바 포함) */
  total: number;
  /** 가진 원판으로는 채울 수 없는 무게 */
  short: number;
};

/** 바 한쪽에 어떤 원판을 끼우면 되는지 찾는다. 무게는 모두 같은 단위로 넘긴다. */
export function platesFor(target: number, bar: number, plates: readonly number[]): PlateResult {
  const sorted = [...plates].sort((a, b) => b - a);
  const side: number[] = [];
  let rest = round((target - bar) / 2, 4);
  for (const plate of sorted) {
    while (plate > 0 && rest >= plate - 1e-6 && side.length < 40) {
      side.push(plate);
      rest = round(rest - plate, 4);
    }
  }
  const total = round(bar + side.reduce((sum, plate) => sum + plate, 0) * 2, 2);
  return { side, total, short: Math.max(0, round(target - total, 2)) };
}

/** 가장 가까운 "올릴 수 있는 무게"로 맞춘다. */
function roundToStep(value: number, step: number): number {
  return round(Math.round(value / step) * step, 2);
}

/**
 * 본 세트 무게에 맞춘 워밍업 세트. 40%×10회, 60%×5회, 80%×3회 순서로 올린다.
 * 바로 앞 세트와 무게가 거의 같으면(본 세트의 10% 안) 건너뛴다.
 * 무게는 모두 화면 단위로 주고받는다.
 * @param bar 바 무게. 이보다 가볍게는 만들지 않는다 (바를 쓰지 않는 종목은 0)
 */
export function warmupPlan(
  work: number,
  bar: number,
  unit: WeightUnit,
): { weight: number; reps: number }[] {
  if (work <= 0) return [];
  const step = unit === 'lb' ? 5 : 2.5;
  const plan: { weight: number; reps: number }[] = [];
  if (bar > 0 && work >= bar * 1.5) plan.push({ weight: bar, reps: 10 });
  for (const [ratio, reps] of [
    [0.4, 10],
    [0.6, 5],
    [0.8, 3],
  ] as const) {
    const weight = Math.max(bar, roundToStep(work * ratio, step));
    const last = plan.at(-1);
    if (weight <= 0 || weight >= work) continue;
    if (last && weight < last.weight + work * 0.1) continue;
    plan.push({ weight, reps });
  }
  return plan;
}

// ───────────────────────── 화면에 보여 줄 글 ─────────────────────────

/** 쓸데없는 0 을 뺀 숫자. 예: 62.5, 60 */
export function numberText(value: number, digits = 2): string {
  return String(round(value, digits));
}

/** 저장된 kg 을 입력 칸에 넣을 글자로. 예: "62.5" */
export function weightText(kg: number, unit: WeightUnit): string {
  return numberText(fromKg(kg, unit));
}

/** 예: "62.5kg", "137.5lb" */
export function formatWeight(kg: number, unit: WeightUnit): string {
  return `${fromKg(kg, unit).toLocaleString('ko-KR', { maximumFractionDigits: 2 })}${unit}`;
}

/** 볼륨처럼 큰 무게. 소수점은 버린다. 예: "8,450kg" */
export function formatVolume(kg: number, unit: WeightUnit): string {
  return `${Math.round(fromKg(kg, unit)).toLocaleString('ko-KR')}${unit}`;
}

/** 초를 시계처럼. 예: 90 → "1:30", 3905 → "1:05:05" */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** "1:30", "1:05:05", "90" 을 초로 바꾼다. 비어 있거나 숫자가 없으면 null */
export function parseClock(text: string): number | null {
  const parts = text.split(':').map((part) => part.replace(/\D/g, ''));
  if (!parts.some((part) => part !== '')) return null;
  return parts.reduce((sum, part) => sum * 60 + Number(part || 0), 0);
}

/**
 * 시간 칸에 숫자만 눌러도 시계 모양이 되게 한다. 예: "130" → "1:30", "45" → "0:45"
 * 휴대폰 숫자 자판에는 쌍점(:)이 없어서 필요하다.
 */
export function clockFromDigits(text: string): string {
  const digits = text.replace(/\D/g, '').replace(/^0+/, '').slice(-6);
  if (!digits) return '';
  const padded = digits.padStart(3, '0');
  const seconds = padded.slice(-2);
  const minutes = padded.slice(0, -2);
  return minutes.length > 2
    ? `${minutes.slice(0, -2)}:${minutes.slice(-2)}:${seconds}`
    : `${minutes}:${seconds}`;
}

/** 예: 90 → "1분 30초", 60 → "1분", 0 → "없음" */
export function formatRest(seconds: number): string {
  if (seconds <= 0) return '없음';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}초`;
  return s === 0 ? `${m}분` : `${m}분 ${s}초`;
}

/** 거리. 무게를 들고 걷는 종목은 m, 나머지는 km 로 보여 준다. */
export function formatDistance(km: number, tracking: Tracking = 'cardio'): string {
  return tracking === 'carry' ? `${numberText(km * 1000, 0)}m` : `${numberText(km)}km`;
}

/** 세트 한 개를 짧게. 예: "60kg × 10", "+10kg × 8", "12회", "1:30", "3km · 20:00" */
export function setLabel(set: GymSet, tracking: Tracking, unit: WeightUnit): string {
  const weight = set.weight ? formatWeight(set.weight, unit) : null;
  const reps = set.repsMax ? `${set.reps ?? 0}~${set.repsMax}` : String(set.reps ?? 0);
  switch (tracking) {
    case 'weight':
      return `${weight ?? `0${unit}`} × ${reps}`;
    case 'bodyweight':
      return weight ? `+${weight} × ${reps}` : `${reps}회`;
    case 'assisted':
      return weight ? `−${weight} × ${reps}` : `${reps}회`;
    case 'reps':
      return `${reps}회`;
    case 'time':
      return formatClock(set.seconds ?? 0);
    case 'weight-time':
      return `${weight ? `+${weight} · ` : ''}${formatClock(set.seconds ?? 0)}`;
    case 'cardio':
      return [
        set.distance ? formatDistance(set.distance) : null,
        set.seconds ? formatClock(set.seconds) : null,
      ]
        .filter(Boolean)
        .join(' · ');
    case 'carry':
      return `${weight ? `${weight} × ` : ''}${formatDistance(set.distance ?? 0, 'carry')}`;
  }
}

/** 표의 좁은 칸에 넣는 더 짧은 글. 단위는 표의 머리글에 있으므로 뺀다. 예: "60 × 10", "+10 × 8" */
export function shortSetLabel(set: GymSet, tracking: Tracking, unit: WeightUnit): string {
  return setLabel(set, tracking, unit).replaceAll(`${unit} ×`, ' ×').replace(`${unit} · `, ' · ');
}

/** 운동한 종목을 한 줄로. 예: "벤치프레스 외 3종목" */
export function exercisesLabel(exercises: readonly Pick<GymExercise, 'name'>[]): string {
  if (exercises.length === 0) return '종목 없음';
  const first = exercises[0].name;
  return exercises.length === 1 ? first : `${first} 외 ${exercises.length - 1}종목`;
}

/** 슈퍼세트 묶음 번호를 글자로. 예: 1 → "A" */
export function groupLetter(group: number): string {
  return String.fromCharCode(64 + Math.min(26, Math.max(1, group)));
}

/** 요일을 뺀 짧은 날짜. 올해가 아니면 연도를 붙인다. 예: "12월 20일", "2025년 3월 2일" */
export function shortDate(iso: string, today: string): string {
  const year = iso.slice(0, 4);
  const date = formatDate(iso).slice(0, -4);
  return year === today.slice(0, 4) ? date : `${year}년 ${date}`;
}

/** 얼마나 지났는지. 한 달이 넘으면 날짜로 보여 준다. 예: "어제", "5일 전" */
export function agoText(iso: string, today: string): string {
  const days = Math.round(
    (parseISODate(today).getTime() - parseISODate(iso).getTime()) / (24 * 60 * 60 * 1000),
  );
  if (days <= 0) return '오늘';
  if (days === 1) return '어제';
  return days <= 30 ? `${days}일 전` : shortDate(iso, today);
}
