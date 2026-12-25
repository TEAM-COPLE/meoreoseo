import {
  clockFromDigits,
  formatClock,
  isWorkingSet,
  missingField,
  numberText,
  parseClock,
  setLabel,
  toKg,
  trackingOf,
  TRACKING_FIELDS,
  weightText,
  type GymExercise,
  type GymSet,
  type SetField,
  type SetKind,
  type Tracking,
  type WeightUnit,
} from './gym';
import { progressionStep, type ExerciseInfo } from './gym-exercises';
import { alignSets, type ExerciseSession } from './gym-history';
import type { GymPrefs } from './gym-prefs';

/**
 * 아직 저장하지 않은 "적는 중인" 헬스 기록과, 그것을 고치는 함수들.
 *
 * 숫자 칸은 적은 글자를 그대로 들고 있다가 저장할 때만 숫자(kg·초·km)로 바꾼다.
 * 모든 함수는 원래 것을 고치지 않고 새로 만들어 돌려준다. 운동 중 기록, 지난 운동 적기, 루틴 만들기가 함께 쓴다.
 */

export type DraftSet = {
  /** 화면 목록에서만 쓰는 열쇠. 저장되지 않는다 */
  key: string;
  kind: SetKind | null;
  weight: string;
  reps: string;
  /** 루틴에서 목표를 "8~12회"처럼 적을 때의 큰 쪽 */
  repsMax: string;
  seconds: string;
  distance: string;
  rpe: number | null;
  done: boolean;
  /** 운동하면서 완료를 누른 시각(밀리초). 끝내기를 잊었을 때 운동 시간을 어림잡는 데 쓴다 */
  doneAt?: number;
  /** 루틴에 적어 둔 목표. 빈 칸에 흐리게 보이고, 완료를 누르면 그대로 들어간다 */
  goal?: GymSet;
};

export type DraftExercise = {
  key: string;
  /** 종목 이름표 */
  exercise: string;
  name: string;
  tracking: Tracking;
  /** 직접 만든 종목만: 주로 쓰는 근육 */
  muscle?: string;
  unit: WeightUnit;
  /** 세트 사이 쉬는 시간(초) */
  rest: number;
  /** 슈퍼세트로 묶은 종목끼리 같은 값 */
  group: string | null;
  memo: string;
  sets: readonly DraftSet[];
};

export type GymDraft = {
  /** 저장할 때 쓸 기록의 id. 미리 정해 두면 두 번 보내도 한 번만 저장된다 */
  id: string;
  title: string;
  memo: string;
  routineId: string | null;
  exercises: readonly DraftExercise[];
};

let keyCount = 0;

function newKey(): string {
  keyCount += 1;
  return `${Date.now().toString(36)}${keyCount.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// ───────────────────────── 글자 ↔ 숫자 ─────────────────────────

/** 숫자 칸에 적은 글자에서 숫자가 아닌 것을 지운다. */
export function cleanField(field: SetField, tracking: Tracking, text: string): string {
  if (field === 'seconds') return clockFromDigits(text);
  const whole = field === 'reps' || (field === 'distance' && tracking === 'carry');
  if (whole) return text.replace(/\D/g, '').slice(0, 5);
  const [head = '', ...tail] = text.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
  return tail.length > 0 ? `${head.slice(0, 4)}.${tail.join('').slice(0, 2)}` : head.slice(0, 4);
}

function numberOf(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed === '.') return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

/** 그 칸에 적은 글자를 저장할 숫자로. 비어 있으면 undefined */
export function readField(
  field: SetField,
  text: string,
  tracking: Tracking,
  unit: WeightUnit,
): number | undefined {
  if (field === 'seconds') return parseClock(text) || undefined;
  const value = numberOf(text);
  if (value === undefined) return undefined;
  if (field === 'weight') return toKg(value, unit);
  if (field === 'distance') return tracking === 'carry' ? value / 1000 : value;
  return Math.round(value);
}

/** 저장된 숫자를 그 칸에 넣을 글자로 */
export function fieldText(
  field: SetField,
  value: number | undefined,
  tracking: Tracking,
  unit: WeightUnit,
): string {
  if (value === undefined) return '';
  if (field === 'weight') return weightText(value, unit);
  if (field === 'seconds') return formatClock(value);
  if (field === 'distance') return numberText(tracking === 'carry' ? value * 1000 : value);
  return String(value);
}

/** 적은 글자를 저장할 모양으로 바꾼다. 비어 있는 칸은 뺀다. */
export function readSet(
  set: DraftSet,
  entry: Pick<DraftExercise, 'tracking' | 'unit'>,
): GymSet {
  const result: GymSet = {};
  if (set.kind) result.kind = set.kind;
  for (const field of TRACKING_FIELDS[entry.tracking]) {
    const value = readField(field, set[field], entry.tracking, entry.unit);
    if (value !== undefined) result[field] = value;
  }
  const repsMax = numberOf(set.repsMax);
  if (repsMax && result.reps && repsMax > result.reps) result.repsMax = Math.round(repsMax);
  if (set.rpe !== null) result.rpe = set.rpe;
  return result;
}

// ───────────────────────── 새로 만들기 ─────────────────────────

const BLANK_SET: Omit<DraftSet, 'key'> = {
  kind: null,
  weight: '',
  reps: '',
  repsMax: '',
  seconds: '',
  distance: '',
  rpe: null,
  done: false,
};

export function blankSet(patch: Partial<DraftSet> = {}): DraftSet {
  return { ...BLANK_SET, key: newKey(), ...patch };
}

export function unitFor(prefs: GymPrefs, exercise: string): WeightUnit {
  return prefs.exercises[exercise]?.unit ?? prefs.unit;
}

export function restFor(prefs: GymPrefs, exercise: string): number {
  return prefs.exercises[exercise]?.rest ?? prefs.rest;
}

/** 처음 하는 종목에 만들어 둘 세트 수. 유산소나 버티기는 한 세트, 나머지는 세 세트 */
function defaultSetCount(tracking: Tracking): number {
  return tracking === 'cardio' ? 1 : 3;
}

/**
 * 고른 종목을 기록에 넣을 모양으로 만든다.
 * 해 본 종목이면 지난번과 같은 수의 세트를 비워 둔 채 만든다(지난번 값이 흐리게 보인다).
 */
export function draftFromInfo(
  info: ExerciseInfo,
  prefs: GymPrefs,
  previous: ExerciseSession | null,
): DraftExercise {
  const kinds: (SetKind | null)[] = previous
    ? previous.entry.sets.map((set) => set.kind ?? null)
    : Array.from({ length: defaultSetCount(info.tracking) }, () => null);
  return {
    key: newKey(),
    exercise: info.key,
    name: info.name,
    tracking: info.tracking,
    ...(info.customId ? { muscle: info.muscle } : {}),
    unit: unitFor(prefs, info.key),
    rest: restFor(prefs, info.key),
    group: null,
    memo: '',
    sets: (kinds.length > 0 ? kinds : [null]).map((kind) => blankSet({ kind })),
  };
}

/**
 * 저장된 종목(루틴이나 지난 운동)을 다시 적을 수 있는 모양으로 바꾼다.
 * - 'goal': 값은 목표로만 두고 칸은 비워 둔다. 루틴으로 운동을 시작하거나 지난 운동을 다시 할 때
 * - 'value': 값을 칸에 채운다. 저장된 기록이나 루틴을 고칠 때
 */
export function draftFromSaved(
  exercises: readonly GymExercise[],
  prefs: GymPrefs,
  as: 'goal' | 'value',
): DraftExercise[] {
  const groupKeys = new Map<number, string>();
  return exercises.map((entry) => {
    const tracking = trackingOf(entry);
    const unit =
      as === 'goal' ? unitFor(prefs, entry.exercise) : (entry.unit ?? 'kg');
    if (entry.group !== undefined && !groupKeys.has(entry.group)) {
      groupKeys.set(entry.group, newKey());
    }
    return {
      key: newKey(),
      exercise: entry.exercise,
      name: entry.name,
      tracking,
      ...(entry.muscle ? { muscle: entry.muscle } : {}),
      unit,
      rest: entry.rest ?? restFor(prefs, entry.exercise),
      group: entry.group === undefined ? null : (groupKeys.get(entry.group) ?? null),
      memo: as === 'value' ? (entry.memo ?? '') : '',
      sets: entry.sets.map((set) => {
        if (as === 'goal') {
          const { rpe: _rpe, ...goal } = set;
          return blankSet({ kind: set.kind ?? null, goal });
        }
        return blankSet({
          kind: set.kind ?? null,
          weight: fieldText('weight', set.weight, tracking, unit),
          reps: fieldText('reps', set.reps, tracking, unit),
          repsMax: set.repsMax ? String(set.repsMax) : '',
          seconds: fieldText('seconds', set.seconds, tracking, unit),
          distance: fieldText('distance', set.distance, tracking, unit),
          rpe: set.rpe ?? null,
          done: true,
        });
      }),
    };
  });
}

// ───────────────────────── 고치기 ─────────────────────────

function updateExercise(
  draft: GymDraft,
  key: string,
  change: (entry: DraftExercise) => DraftExercise,
): GymDraft {
  return {
    ...draft,
    exercises: draft.exercises.map((entry) => (entry.key === key ? change(entry) : entry)),
  };
}

export function patchExercise(
  draft: GymDraft,
  key: string,
  patch: Partial<Omit<DraftExercise, 'key' | 'sets'>>,
): GymDraft {
  return updateExercise(draft, key, (entry) => ({ ...entry, ...patch }));
}

export function patchSet(
  draft: GymDraft,
  exerciseKey: string,
  setKey: string,
  patch: Partial<Omit<DraftSet, 'key'>>,
): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => ({
    ...entry,
    sets: entry.sets.map((set) => (set.key === setKey ? { ...set, ...patch } : set)),
  }));
}

/** 한 번에 적을 수 있는 종목 수. 서버의 표도 여기까지만 받는다. */
export const MAX_EXERCISES = 40;
/** 종목 하나에 적을 수 있는 세트 수 */
const MAX_SETS = 40;

export function addExercises(draft: GymDraft, added: readonly DraftExercise[]): GymDraft {
  return { ...draft, exercises: [...draft.exercises, ...added].slice(0, MAX_EXERCISES) };
}

export function removeExercise(draft: GymDraft, key: string): GymDraft {
  return dropLonelyGroups({
    ...draft,
    exercises: draft.exercises.filter((entry) => entry.key !== key),
  });
}

/** 종목의 자리를 바꾼다. index 는 옮긴 뒤의 자리(0부터) */
export function moveExercise(draft: GymDraft, key: string, index: number): GymDraft {
  const target = draft.exercises.find((entry) => entry.key === key);
  if (!target) return draft;
  const others = draft.exercises.filter((entry) => entry !== target);
  const at = Math.min(Math.max(index, 0), others.length);
  return { ...draft, exercises: [...others.slice(0, at), target, ...others.slice(at)] };
}

/** 기구가 없을 때 다른 종목으로 바꾼다. 세트 수와 슈퍼세트 묶음은 그대로 둔다. */
export function replaceExercise(
  draft: GymDraft,
  key: string,
  next: DraftExercise,
): GymDraft {
  return updateExercise(draft, key, (entry) => ({
    ...next,
    key: entry.key,
    group: entry.group,
    sets: entry.sets.map((set) => blankSet({ kind: set.kind })),
  }));
}

/** 세트의 칸을 이 값들로 채운다. 지난번 기록을 그대로 넣을 때 쓴다. */
export function fillSet(
  draft: GymDraft,
  exerciseKey: string,
  setKey: string,
  values: GymSet,
  autoDone: boolean,
): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => ({
    ...entry,
    sets: entry.sets.map((set) => {
      if (set.key !== setKey) return set;
      const next = { ...set };
      for (const field of TRACKING_FIELDS[entry.tracking]) {
        next[field] = fieldText(field, values[field], entry.tracking, entry.unit);
      }
      const filled = missingField(readSet(next, entry), entry.tracking) === null;
      return { ...next, done: filled && (set.done || autoDone) };
    }),
  }));
}

/** 맨 아래에 세트를 하나 더한다. 루틴에서는 바로 위 세트의 값을 베껴 온다. */
export function addSet(draft: GymDraft, exerciseKey: string, copyLast: boolean): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => {
    if (entry.sets.length >= MAX_SETS) return entry;
    const last = entry.sets.at(-1);
    const added =
      copyLast && last
        ? { ...last, key: newKey(), kind: last.kind === 'warmup' ? null : last.kind }
        : blankSet();
    return { ...entry, sets: [...entry.sets, added] };
  });
}

export function removeSet(draft: GymDraft, exerciseKey: string, setKey: string): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => ({
    ...entry,
    sets: entry.sets.filter((set) => set.key !== setKey),
  }));
}

/** 워밍업 세트를 맨 앞에 넣는다. 아직 하지 않은 예전 워밍업은 새것으로 바꾼다. */
export function setWarmups(
  draft: GymDraft,
  exerciseKey: string,
  warmups: readonly { weight: number; reps: number }[],
): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => ({
    ...entry,
    sets: [
      ...entry.sets.filter((set) => set.kind === 'warmup' && set.done),
      ...warmups.map((set) =>
        blankSet({
          kind: 'warmup',
          weight: numberText(set.weight),
          reps: String(set.reps),
        }),
      ),
      ...entry.sets.filter((set) => set.kind !== 'warmup'),
    ],
  }));
}

/** 이 종목의 단위를 바꾼다. 이미 적은 무게도 새 단위로 바꿔 준다. */
export function changeUnit(draft: GymDraft, key: string, unit: WeightUnit): GymDraft {
  return updateExercise(draft, key, (entry) => ({
    ...entry,
    unit,
    sets: entry.sets.map((set) => ({
      ...set,
      weight: fieldText(
        'weight',
        readField('weight', set.weight, entry.tracking, entry.unit),
        entry.tracking,
        unit,
      ),
    })),
  }));
}

// ───────────────────────── 슈퍼세트 ─────────────────────────

/** 혼자 남은 묶음은 푼다. */
function dropLonelyGroups(draft: GymDraft): GymDraft {
  const counts = new Map<string, number>();
  for (const { group } of draft.exercises) {
    if (group) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return {
    ...draft,
    exercises: draft.exercises.map((entry) =>
      entry.group && (counts.get(entry.group) ?? 0) < 2 ? { ...entry, group: null } : entry,
    ),
  };
}

/** 이 종목을 바로 아래 종목과 슈퍼세트로 묶는다. 이미 묶음이 있으면 그 묶음에 넣는다. */
export function linkWithNext(draft: GymDraft, key: string): GymDraft {
  const index = draft.exercises.findIndex((entry) => entry.key === key);
  const current = draft.exercises[index];
  const next = draft.exercises[index + 1];
  if (!current || !next) return draft;
  const group = current.group ?? next.group ?? newKey();
  return dropLonelyGroups({
    ...draft,
    exercises: draft.exercises.map((entry) =>
      entry === current || entry === next || (next.group && entry.group === next.group)
        ? { ...entry, group }
        : entry,
    ),
  });
}

export function unlinkExercise(draft: GymDraft, key: string): GymDraft {
  return dropLonelyGroups(patchExercise(draft, key, { group: null }));
}

/** 슈퍼세트 묶음을 위에서부터 1, 2, 3… 번호로 바꾼다. */
export function groupNumbers(exercises: readonly DraftExercise[]): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const { group } of exercises) {
    if (group && !numbers.has(group)) numbers.set(group, numbers.size + 1);
  }
  return numbers;
}

/** 워밍업 뒤에는 오래 쉬지 않는다(초). */
const WARMUP_REST = 60;

/**
 * 세트를 끝낸 뒤 쉴 시간(초).
 * - 바로 다음이 드롭 세트면 쉬지 않고 이어서 한다.
 * - 슈퍼세트에서는 이어서 할 종목이 아래에 남아 있으면 쉬지 않고, 묶음의 마지막 종목에서만 쉰다.
 */
export function restAfter(draft: GymDraft, exerciseKey: string, setKey: string): number {
  const index = draft.exercises.findIndex((entry) => entry.key === exerciseKey);
  const entry = draft.exercises[index];
  if (!entry) return 0;
  const setIndex = entry.sets.findIndex((set) => set.key === setKey);
  const following = entry.sets[setIndex + 1];
  if (following?.kind === 'drop' && !following.done) return 0;
  if (entry.sets[setIndex]?.kind === 'warmup') return Math.min(entry.rest, WARMUP_REST);
  const continues =
    entry.group !== null &&
    draft.exercises.slice(index + 1).some(
      (other) => other.group === entry.group && other.sets.some((set) => !set.done),
    );
  return continues ? 0 : entry.rest;
}

// ───────────────────────── 흐리게 보이는 값과 완료 ─────────────────────────

/**
 * 빈 칸에 흐리게 보여 줄 값. 완료를 누르면 이 값이 그대로 들어간다.
 * 루틴 목표 → 지난번에 같은 자리에서 한 값 → 바로 위 세트의 값 순서로 고른다.
 */
export function hintSets(entry: DraftExercise, previous: ExerciseSession | null): GymSet[] {
  const fields = TRACKING_FIELDS[entry.tracking];
  const matched = alignSets(
    previous?.entry.sets ?? [],
    entry.sets.map((set) => set.kind),
  );
  let above: GymSet = {};
  let aboveWeightTyped = false;
  let aboveHint: GymSet = {};

  return entry.sets.map((set, index) => {
    const goal = set.goal ?? {};
    const last = matched[index] ?? {};
    const warmup = set.kind === 'warmup';
    const hint: GymSet = {};
    for (const field of fields) {
      const value = goal[field] ?? last[field] ?? (warmup ? undefined : above[field]);
      if (value !== undefined) hint[field] = value;
    }
    // 목표가 "8~12회"처럼 범위면 지난번에 한 횟수를 그 안에서 보여 준다.
    if (goal.reps && goal.repsMax && last.reps) {
      hint.reps = Math.min(goal.repsMax, Math.max(goal.reps, last.reps));
    }
    // 위 세트의 무게를 직접 바꿨고 원래 같은 무게로 하던 세트라면, 바꾼 무게를 따라간다.
    if (!warmup && aboveWeightTyped && hint.weight === aboveHint.weight) {
      hint.weight = above.weight;
    }

    if (!warmup) {
      const typed = readSet(set, entry);
      aboveHint = { ...hint, weight: goal.weight ?? last.weight ?? hint.weight };
      above = { ...hint, ...typed };
      aboveWeightTyped = typed.weight !== undefined || aboveWeightTyped;
    }
    return hint;
  });
}

/**
 * 세트를 완료로 바꾼다. 빈 칸은 흐리게 보이던 값으로 채운다.
 * 꼭 필요한 칸이 비어 있으면 완료하지 않고 어느 칸인지 알려 준다.
 * @param isLive 운동하는 중이면 true. 세트를 끝낸 시각도 함께 남긴다
 */
export function completeSet(
  draft: GymDraft,
  exerciseKey: string,
  setKey: string,
  hint: GymSet,
  isLive: boolean,
): { draft: GymDraft; missing: SetField | null } {
  const entry = draft.exercises.find((item) => item.key === exerciseKey);
  const set = entry?.sets.find((item) => item.key === setKey);
  if (!entry || !set) return { draft, missing: null };
  const filled: Partial<Record<SetField, string>> = {};
  for (const field of TRACKING_FIELDS[entry.tracking]) {
    if (set[field] === '') {
      filled[field] = fieldText(field, hint[field], entry.tracking, entry.unit);
    }
  }
  const patch = { ...filled, done: true, ...(isLive ? { doneAt: Date.now() } : {}) };
  const missing = missingField(readSet({ ...set, ...patch }, entry), entry.tracking);
  if (missing) return { draft, missing };
  return { draft: patchSet(draft, exerciseKey, setKey, patch), missing: null };
}

/** 루틴에서만 쓰는 "최대 횟수" 칸까지 더한, 화면의 모든 숫자 칸 */
export type DraftField = SetField | 'repsMax';

/** 세트 한 줄에서 숫자를 적는 칸들. 루틴에서는 횟수를 "8~12회"처럼 두 칸으로 적는다. */
export function columnsOf(tracking: Tracking, isRoutine: boolean): DraftField[] {
  return TRACKING_FIELDS[tracking].flatMap((field): DraftField[] =>
    isRoutine && field === 'reps' ? ['reps', 'repsMax'] : [field],
  );
}

/**
 * 칸에 적은 글자를 고친다.
 * 완료한 세트에서 꼭 필요한 값을 지우면 완료 표시도 함께 푼다(빈 세트가 저장되지 않게).
 * @param autoDone 필요한 값을 다 적으면 저절로 완료로 바꿀지. 지난 운동을 적을 때 쓴다
 */
export function editField(
  draft: GymDraft,
  exerciseKey: string,
  setKey: string,
  field: DraftField,
  text: string,
  autoDone: boolean,
): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => ({
    ...entry,
    sets: entry.sets.map((set) => {
      if (set.key !== setKey) return set;
      const next = { ...set, [field]: text };
      const filled = missingField(readSet(next, entry), entry.tracking) === null;
      return { ...next, done: filled && (set.done || autoDone) };
    }),
  }));
}

/**
 * 숫자판의 글쇠를 하나 눌렀을 때 칸에 들어갈 글자.
 * @param fresh 칸을 막 골랐으면 true. 있던 값을 지우고 새로 적는다
 */
export function typeKey(
  text: string,
  key: string,
  fresh: boolean,
  field: DraftField,
  tracking: Tracking,
): string {
  const kind: SetField = field === 'repsMax' ? 'reps' : field;
  const current = fresh ? '' : text;
  if (key === 'back') {
    return kind === 'seconds'
      ? clockFromDigits(current.replace(/\D/g, '').slice(0, -1))
      : current.slice(0, -1);
  }
  return cleanField(kind, tracking, current + key);
}

/** ＋/− 를 한 번 눌렀을 때 바뀌는 크기 (화면에 보이는 단위) */
export function stepOf(
  field: DraftField,
  entry: Pick<DraftExercise, 'tracking' | 'unit'>,
  info: ExerciseInfo | null,
): number {
  switch (field) {
    case 'weight':
      // 덤벨은 2kg 단위, 나머지는 원판 하나(1.25kg) 양쪽 단위로 올린다.
      return entry.unit === 'lb' ? 5 : info?.equipment === 'dumbbell' ? 2 : 2.5;
    case 'reps':
    case 'repsMax':
      return 1;
    case 'seconds':
      return entry.tracking === 'cardio' ? 60 : 5;
    case 'distance':
      return entry.tracking === 'carry' ? 5 : 0.1;
  }
}

/** 칸의 숫자를 조금 올리거나 내린다. 비어 있으면 흐리게 보이던 값에서 시작한다. */
export function bumpField(
  entry: Pick<DraftExercise, 'tracking' | 'unit'>,
  field: DraftField,
  text: string,
  hint: GymSet,
  amount: number,
): string {
  const kind: SetField = field === 'repsMax' ? 'reps' : field;
  const current = text || fieldText(kind, hint[field], entry.tracking, entry.unit);
  if (field === 'seconds') {
    return formatClock(Math.max(0, (parseClock(current) ?? 0) + amount));
  }
  return numberText(Math.max(0, (numberOf(current) ?? 0) + amount));
}

// ───────────────────────── 저장할 모양으로 ─────────────────────────

/**
 * 완료 표시는 안 했지만 값을 다 적어 둔 세트 수
 * @param withWarmups false 면 워밍업은 세지 않는다
 */
export function typedButNotDone(draft: GymDraft, withWarmups = true): number {
  return draft.exercises.reduce(
    (sum, entry) =>
      sum +
      entry.sets.filter(
        (set) => !set.done && (withWarmups || set.kind !== 'warmup') && isTyped(set, entry),
      ).length,
    0,
  );
}

function isTyped(set: DraftSet, entry: DraftExercise): boolean {
  const fields = TRACKING_FIELDS[entry.tracking];
  return (
    fields.some((field) => set[field] !== '') &&
    missingField(readSet(set, entry), entry.tracking) === null
  );
}

function savedExercise(
  entry: DraftExercise,
  sets: GymSet[],
  groups: ReadonlyMap<string, number>,
): GymExercise {
  const group = entry.group ? groups.get(entry.group) : undefined;
  const memo = entry.memo.trim();
  return {
    exercise: entry.exercise,
    name: entry.name,
    ...(entry.tracking === 'weight' ? {} : { tracking: entry.tracking }),
    ...(entry.muscle ? { muscle: entry.muscle } : {}),
    ...(entry.unit === 'lb' ? { unit: 'lb' as const } : {}),
    ...(group ? { group } : {}),
    ...(memo ? { memo } : {}),
    sets,
  };
}

/**
 * 운동 기록으로 저장할 종목과 세트. 완료한 세트만 넣는다.
 * @param includeTyped 완료 표시는 안 했지만 값을 다 적은 세트도 넣을지
 */
export function toSavedExercises(draft: GymDraft, includeTyped: boolean): GymExercise[] {
  const groups = groupNumbers(draft.exercises);
  return draft.exercises.flatMap((entry) => {
    const sets = entry.sets
      .filter((set) => set.done || (includeTyped && isTyped(set, entry)))
      .map((set) => {
        const { repsMax: _repsMax, ...saved } = readSet(set, entry);
        return saved;
      });
    return sets.length > 0 ? [savedExercise(entry, sets, groups)] : [];
  });
}

/** 루틴으로 저장할 모양. 세트마다 목표로 삼을 값과 쉬는 시간을 함께 남긴다. */
export function toRoutineExercises(draft: GymDraft): GymExercise[] {
  const groups = groupNumbers(draft.exercises);
  return draft.exercises.map((entry) => ({
    ...savedExercise(
      entry,
      entry.sets.map((set) => {
        const { rpe: _rpe, ...typed } = readSet(set, entry);
        const goal = set.goal ?? {};
        const merged: GymSet = { ...goal, ...typed };
        // 횟수 범위(8~12회)로 정한 목표는 그날 몇 번을 했든 그대로 둔다.
        if (goal.repsMax && !typed.repsMax) {
          merged.reps = goal.reps;
          merged.repsMax = goal.repsMax;
        }
        if (set.kind) merged.kind = set.kind;
        else delete merged.kind;
        return merged;
      }),
      groups,
    ),
    rest: entry.rest,
  }));
}

/** 루틴과 비교해 종목·쉬는 시간·세트 수·무게·횟수가 달라졌는지 */
export function differsFromRoutine(
  routine: readonly GymExercise[],
  next: readonly GymExercise[],
): boolean {
  const shape = (list: readonly GymExercise[]) =>
    JSON.stringify(
      list.map((entry) => [
        entry.exercise,
        entry.group ?? 0,
        entry.rest ?? 0,
        entry.sets.map((set) => [
          set.kind ?? '',
          set.weight ?? 0,
          set.reps ?? 0,
          set.repsMax ?? 0,
          set.seconds ?? 0,
          set.distance ?? 0,
        ]),
      ]),
    );
  return shape(routine) !== shape(next);
}

// ───────────────────────── 진행 상황 ─────────────────────────

/** 마지막으로 세트를 끝낸 시각(밀리초). 아직 없으면 null */
export function lastDoneAt(draft: GymDraft): number | null {
  const times = draft.exercises.flatMap((entry) =>
    entry.sets.flatMap((set) => (set.done && set.doneAt ? [set.doneAt] : [])),
  );
  return times.length > 0 ? Math.max(...times) : null;
}

export type DraftProgress = {
  doneSets: number;
  totalSets: number;
};

export function draftProgress(draft: GymDraft): DraftProgress {
  let doneSets = 0;
  let totalSets = 0;
  for (const entry of draft.exercises) {
    totalSets += entry.sets.length;
    doneSets += entry.sets.filter((set) => set.done).length;
  }
  return { doneSets, totalSets };
}

/**
 * 다음에 할 세트. 슈퍼세트면 묶음의 다음 종목으로 넘어가고, 아니면 같은 종목의 다음 세트,
 * 그 종목이 끝났으면 아래 종목의 첫 세트를 고른다. 건너뛴 워밍업은 다시 권하지 않는다.
 */
export function nextSet(
  draft: GymDraft,
  afterExerciseKey: string | null,
): { entry: DraftExercise; index: number } | null {
  const firstOpen = (entry: DraftExercise | undefined) => {
    if (!entry) return null;
    const last = entry.sets.findLastIndex((set) => set.done);
    const after = entry.sets.findIndex((set, index) => index > last && !set.done);
    const index =
      after >= 0 ? after : entry.sets.findIndex((set) => !set.done && set.kind !== 'warmup');
    return index >= 0 ? { entry, index } : null;
  };
  const at = draft.exercises.findIndex((entry) => entry.key === afterExerciseKey);
  const current = draft.exercises[at];
  if (current?.group) {
    const members = draft.exercises.filter((entry) => entry.group === current.group);
    const position = members.indexOf(current);
    const ordered = [...members.slice(position + 1), ...members.slice(0, position + 1)];
    for (const member of ordered) {
      const found = firstOpen(member);
      if (found) return found;
    }
  }
  const same = firstOpen(current);
  if (same) return same;
  for (const entry of [...draft.exercises.slice(at + 1), ...draft.exercises.slice(0, at + 1)]) {
    const found = firstOpen(entry);
    if (found) return found;
  }
  return null;
}

/** 방금 끝낸 세트에 이어서 할 세트 */
export function upNext(draft: GymDraft): { entry: DraftExercise; index: number } | null {
  let lastKey: string | null = null;
  let lastAt = 0;
  for (const entry of draft.exercises) {
    for (const set of entry.sets) {
      if (set.done && set.doneAt && set.doneAt >= lastAt) {
        lastAt = set.doneAt;
        lastKey = entry.key;
      }
    }
  }
  return nextSet(draft, lastKey);
}

/** 다음에 할 세트를 한 줄로. 예: "벤치프레스 3세트 · 60kg × 10" */
export function setLine(
  { entry, index }: { entry: DraftExercise; index: number },
  hint: GymSet | undefined,
): string {
  const set = entry.sets[index];
  const values: GymSet = { ...set.goal, ...hint, ...readSet(set, entry) };
  // 오늘 할 횟수가 정해졌으면 "6~8" 같은 목표 범위는 빼고 적는다.
  if (set.reps !== '' || values.reps !== set.goal?.reps) delete values.repsMax;
  const name =
    set.kind === 'warmup'
      ? '워밍업'
      : `${entry.sets.slice(0, index + 1).filter((item) => item.kind !== 'warmup').length}세트`;
  const label =
    missingField(values, entry.tracking) === null
      ? ` · ${setLabel(values, entry.tracking, entry.unit)}`
      : '';
  return `${entry.name} ${name}${label}`;
}

// ───────────────────────── 무게 올리기 제안 ─────────────────────────

/**
 * 지난번에 목표 횟수를 모두 채웠으면 올려 볼 무게(kg)를 돌려준다. 아니면 null
 * 목표가 "8~12회"면 모든 세트를 12회 이상 했을 때, "10회"면 10회 이상 했을 때 올린다.
 */
export function suggestedWeight(
  entry: DraftExercise,
  previous: ExerciseSession | null,
  info: ExerciseInfo | null,
): number | null {
  if (!previous || (entry.tracking !== 'weight' && entry.tracking !== 'bodyweight')) return null;
  const goals = entry.sets.filter((set) => set.kind !== 'warmup' && set.goal?.reps);
  const past = previous.entry.sets.filter(isWorkingSet);
  if (goals.length === 0 || past.length < goals.length) return null;
  const weight = past[0].weight ?? 0;
  if (entry.tracking === 'weight' && weight <= 0) return null;
  const reachedAll = goals.every((set, index) => {
    const target = set.goal?.repsMax ?? set.goal?.reps ?? 0;
    const done = past[index];
    return (done.weight ?? 0) >= weight && (done.reps ?? 0) >= target;
  });
  if (!reachedAll) return null;
  const step = progressionStep(info, entry.unit);
  const shown = Number(weightText(weight, entry.unit));
  return toKg(shown + step, entry.unit);
}

/** 아직 하지 않은 본 세트의 무게를 모두 이 값(kg)으로 채운다. */
export function applyWeight(draft: GymDraft, exerciseKey: string, weightKg: number): GymDraft {
  return updateExercise(draft, exerciseKey, (entry) => ({
    ...entry,
    sets: entry.sets.map((set) =>
      set.done || set.kind === 'warmup'
        ? set
        : { ...set, weight: weightText(weightKg, entry.unit) },
    ),
  }));
}
