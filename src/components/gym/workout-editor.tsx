import { router } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type FocusEvent,
  type TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { GlassBackdrop } from '@/components/ui/glass-surface';
import { Spacing } from '@/constants/theme';
import { useGymCatalog, useGymHistory, useGymPrefs } from '@/hooks/use-gym';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { todayISO } from '@/lib/dates';
import { confirm } from '@/lib/format';
import { BARS, formatClock, numberText, type GymSet, type SetField } from '@/lib/gym';
import {
  addExercises,
  addSet,
  applyWeight,
  bumpField,
  changeUnit,
  columnsOf,
  completeSet,
  draftFromInfo,
  editField,
  fieldText,
  fillSet,
  groupNumbers,
  hintSets,
  lastDoneAt,
  linkWithNext,
  MAX_EXERCISES,
  moveExercise,
  nextSet,
  patchExercise,
  patchSet,
  removeExercise,
  removeSet,
  replaceExercise,
  restAfter,
  setLine,
  setWarmups,
  stepOf,
  typeKey,
  unlinkExercise,
  upNext,
  type DraftExercise,
  type DraftField,
  type DraftSet,
  type GymDraft,
} from '@/lib/gym-draft';
import { usesBar, type ExerciseInfo } from '@/lib/gym-exercises';
import { alignSets, lastSessionOf } from '@/lib/gym-history';
import { changePrefs, clearRest, setStopwatch, startRest, useGymSlice } from '@/lib/gym-store';
import { vibrateTimer } from '@/lib/timer-haptics';

import { useDraft, type DraftStore } from './draft-store';
import {
  ExerciseMenu,
  PinnedMemoSheet,
  RestSheet,
  SetMenu,
  WarmupSheet,
  type ExerciseMenuAction,
} from './editor-sheets';
import type { Cell, CellField, EditorActions, EditorMode } from './editor-types';
import { ExerciseCard } from './exercise-card';
import { ExercisePicker } from './exercise-picker';
import { Sheet } from './common';
import { NumberPad, RpePad, usePadInput } from './number-pad';
import { PlateCalculator, plateText } from './plates';
import { ReorderSheet } from './reorder-sheet';
import { RestBar } from './rest-bar';
import { columnHeader, setNumbers, setTitle } from './set-row';

/** 지금 떠 있는 작은 창 */
type OpenSheet =
  | { kind: 'menu' | 'rest' | 'warmup' | 'plates' | 'memo' | 'replace'; exerciseKey: string }
  | { kind: 'set'; exerciseKey: string; setKey: string }
  | { kind: 'reorder' }
  | { kind: 'add' };

type FoundSet = { entry: DraftExercise; index: number; set: DraftSet };

function findSet(draft: GymDraft, exerciseKey: string, setKey: string): FoundSet | null {
  const entry = draft.exercises.find((item) => item.key === exerciseKey);
  const index = entry ? entry.sets.findIndex((item) => item.key === setKey) : -1;
  return entry && index >= 0 ? { entry, index, set: entry.sets[index] } : null;
}

/** 표에서 바로 아래 줄. 종목의 마지막 세트였으면 다음 종목의 첫 세트 */
function rowBelow(
  draft: GymDraft,
  exerciseKey: string,
  index: number,
): { entry: DraftExercise; index: number } | null {
  const at = draft.exercises.findIndex((item) => item.key === exerciseKey);
  if (draft.exercises[at]?.sets[index + 1]) {
    return { entry: draft.exercises[at], index: index + 1 };
  }
  const below = draft.exercises.slice(at + 1).find((item) => item.sets.length > 0);
  return below ? { entry: below, index: 0 } : null;
}

/**
 * 종목과 세트를 적는 화면의 몸통. 운동 중 기록, 지난 운동 적기, 기록 고치기, 루틴 만들기가 함께 쓴다.
 * 위쪽 줄(header)과 목록 위아래의 내용(intro, outro)은 쓰는 화면이 넘긴다.
 */
export function WorkoutEditor({
  store,
  mode,
  date,
  exceptId,
  header,
  intro,
  outro,
}: {
  store: DraftStore;
  mode: EditorMode;
  /** 기록할 날짜. 지난번 기록은 이 날짜까지에서 찾는다 */
  date: string;
  /** 고치는 중인 기록의 id. 지난번 기록을 찾을 때 뺀다 */
  exceptId?: string;
  header: ReactNode;
  intro?: ReactNode;
  outro?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { maxWidth, pagePaddingH } = useResponsive();
  const pad = usePadInput();
  const draft = useDraft(store);
  const live = useGymSlice('live');
  const { history } = useGymHistory();
  const catalog = useGymCatalog();
  const prefs = useGymPrefs();
  const [active, setActive] = useState<(Cell & { fresh: boolean }) | null>(null);
  const [missing, setMissing] = useState<{ setKey: string; field: SetField } | null>(null);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef<ComponentRef<typeof View>>(null);
  const offset = useRef(0);
  const listTop = useRef(0);
  const cardTops = useRef(new Map<string, number>());
  /** 컴퓨터 자판으로 적는 칸들 ("세트/칸 이름"으로 찾는다) */
  const inputs = useRef(new Map<string, ComponentRef<typeof TextInput>>());
  /** 방금 넣은 종목. 자리가 정해지면 그리로 화면을 옮긴다 */
  const pendingScroll = useRef<string | null>(null);

  const isLive = mode === 'live';
  const isRoutine = mode === 'routine';
  // 지난 운동을 적을 때는 값을 다 적으면 저절로 완료(✓)로 바뀐다.
  const autoDone = mode === 'log' || mode === 'edit';
  const today = todayISO();
  const groups = groupNumbers(draft.exercises);
  const rest = isLive ? (live?.rest ?? null) : null;
  const stopwatch = isLive ? (live?.stopwatch ?? null) : null;

  function previousOf(exercise: string) {
    if (isRoutine) return null;
    return lastSessionOf(history, exercise, isLive ? undefined : date, exceptId);
  }

  function hintsOf(entry: DraftExercise): GymSet[] {
    return isRoutine ? [] : hintSets(entry, previousOf(entry.exercise));
  }

  function columnsFor(entry: DraftExercise): CellField[] {
    const columns: CellField[] = columnsOf(entry.tracking, isRoutine);
    return prefs.rpe && !isRoutine ? [...columns, 'rpe'] : columns;
  }

  function scrollToExercise(key: string) {
    const top = cardTops.current.get(key);
    if (top === undefined) return;
    scroll.current?.scrollTo({ y: Math.max(0, listTop.current + top - 8), animated: true });
  }

  function focusInput(setKey: string, field: CellField) {
    inputs.current.get(`${setKey}/${field}`)?.focus();
  }

  /** 세트를 완료한다. 꼭 필요한 칸이 비어 있으면 그 칸을 알려 주고 false 를 돌려준다. */
  function finishSet(exerciseKey: string, setKey: string): boolean {
    const current = store.get();
    const found = findSet(current, exerciseKey, setKey);
    if (!found) return false;
    const result = completeSet(
      current,
      exerciseKey,
      setKey,
      hintsOf(found.entry)[found.index] ?? {},
      isLive,
    );
    if (result.missing) {
      setMissing({ setKey, field: result.missing });
      if (pad) setActive({ exerciseKey, setKey, field: result.missing, fresh: true });
      else focusInput(setKey, result.missing);
      return false;
    }
    store.update(() => result.draft);
    setMissing(null);
    if (isLive) {
      vibrateTimer('start');
      const next = nextSet(result.draft, exerciseKey);
      const seconds = next && prefs.autoRest ? restAfter(result.draft, exerciseKey, setKey) : 0;
      if (seconds > 0) startRest(seconds);
      else clearRest();
      if (next && next.entry.key !== exerciseKey) scrollToExercise(next.entry.key);
    }
    return true;
  }

  const actions: EditorActions = {
    press: (cell) => {
      Keyboard.dismiss();
      setMissing(null);
      setActive({ ...cell, fresh: true });
    },
    type: ({ exerciseKey, setKey, field }, text) => {
      if (field === 'rpe') return;
      setMissing(null);
      store.update((current) => {
        const found = findSet(current, exerciseKey, setKey);
        if (!found) return current;
        const cleaned = typeKey('', text, true, field, found.entry.tracking);
        return editField(current, exerciseKey, setKey, field, cleaned, autoDone);
      });
    },
    toggle: (exerciseKey, setKey) => {
      const found = findSet(store.get(), exerciseKey, setKey);
      if (!found || isRoutine) return;
      setActive(null);
      if (found.set.done) {
        // 방금 누른 ✓ 를 취소한 것이면, 그 세트 때문에 재던 쉬는 시간도 멈춘다.
        if (isLive && found.set.doneAt && found.set.doneAt === lastDoneAt(store.get())) clearRest();
        store.update((current) => patchSet(current, exerciseKey, setKey, { done: false }));
      } else {
        finishSet(exerciseKey, setKey);
      }
    },
    enter: ({ exerciseKey, setKey, field }) => {
      const found = findSet(store.get(), exerciseKey, setKey);
      if (!found) return;
      const columns: CellField[] = columnsOf(found.entry.tracking, isRoutine);
      const nextColumn = columns[columns.indexOf(field) + 1];
      if (nextColumn) {
        focusInput(setKey, nextColumn);
        return;
      }
      if (!isRoutine && !found.set.done && !finishSet(exerciseKey, setKey)) return;
      const next = isLive
        ? nextSet(store.get(), exerciseKey)
        : rowBelow(store.get(), exerciseKey, found.index);
      if (next) focusInput(next.entry.sets[next.index].key, columnsOf(next.entry.tracking, isRoutine)[0]);
      else Keyboard.dismiss();
    },
    input: ({ setKey, field }, node) => {
      if (node) inputs.current.set(`${setKey}/${field}`, node);
      else inputs.current.delete(`${setKey}/${field}`);
    },
    setMenu: (exerciseKey, setKey) => setSheet({ kind: 'set', exerciseKey, setKey }),
    copyLast: (exerciseKey, setKey) => {
      const found = findSet(store.get(), exerciseKey, setKey);
      const previous = found && previousOf(found.entry.exercise);
      if (!found || !previous) return;
      const values = alignSets(
        previous.entry.sets,
        found.entry.sets.map((set) => set.kind),
      )[found.index];
      if (!values) return;
      setMissing(null);
      store.update((current) => fillSet(current, exerciseKey, setKey, values, autoDone));
    },
    addSet: (exerciseKey) =>
      store.update((current) => addSet(current, exerciseKey, isRoutine)),
    removeSet: (exerciseKey, setKey) => {
      setActive(null);
      store.update((current) => removeSet(current, exerciseKey, setKey));
    },
    exerciseMenu: (exerciseKey) => setSheet({ kind: 'menu', exerciseKey }),
    restMenu: (exerciseKey) => setSheet({ kind: 'rest', exerciseKey }),
    openExercise,
    memo: (exerciseKey, memo) =>
      store.update((current) => patchExercise(current, exerciseKey, { memo })),
    raise: (exerciseKey, weightKg) =>
      store.update((current) => applyWeight(current, exerciseKey, weightKg)),
    stopwatch: (exerciseKey, setKey) => {
      clearRest();
      setStopwatch(setKey === null ? null : { exerciseKey, setKey });
    },
    stopAndSave: (exerciseKey, setKey, seconds) => {
      setStopwatch(null);
      store.update((current) =>
        editField(current, exerciseKey, setKey, 'seconds', formatClock(seconds), false),
      );
      finishSet(exerciseKey, setKey);
    },
    reveal: (y, height) => {
      viewport.current?.measureInWindow((_x, top, _width, visible) => {
        const below = y + height + 16 - (top + visible);
        const above = top + 60 - y;
        const move = below > 0 ? below : above > 0 ? -above : 0;
        if (move !== 0) {
          scroll.current?.scrollTo({ y: Math.max(0, offset.current + move), animated: true });
        }
      });
    },
    layout: (exerciseKey, y) => {
      cardTops.current.set(exerciseKey, y);
      if (pendingScroll.current === exerciseKey) {
        pendingScroll.current = null;
        setTimeout(() => scrollToExercise(exerciseKey), 60);
      }
    },
  };

  // 메모처럼 휴대폰 자판을 쓰는 칸으로 옮기면 숫자판은 치운다.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = Keyboard.addListener('keyboardDidShow', () => setActive(null));
    return () => subscription.remove();
  }, []);

  // 안드로이드의 뒤로 가기는 숫자판이 떠 있으면 숫자판부터 닫는다.
  const padOpen = pad && active !== null;
  useEffect(() => {
    if (!padOpen || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setActive(null);
      return true;
    });
    return () => subscription.remove();
  }, [padOpen]);

  // ───────── 종목 넣기·바꾸기 ─────────

  function addPicked(infos: readonly ExerciseInfo[], superset: boolean) {
    const added = infos.map((info) => draftFromInfo(info, prefs, previousOf(info.key)));
    pendingScroll.current = added[0]?.key ?? null;
    store.update((current) => {
      let next = addExercises(current, added);
      if (superset) for (const entry of added.slice(0, -1)) next = linkWithNext(next, entry.key);
      return next;
    });
    setSheet(null);
  }

  function replacePicked(exerciseKey: string, info: ExerciseInfo) {
    store.update((current) =>
      replaceExercise(current, exerciseKey, draftFromInfo(info, prefs, null)),
    );
    setSheet(null);
  }

  async function pickMenu(entry: DraftExercise, action: ExerciseMenuAction) {
    const { key, exercise } = entry;
    switch (action) {
      case 'info':
        setSheet(null);
        openExercise(exercise);
        return;
      case 'rest':
      case 'warmup':
      case 'plates':
      case 'memo':
      case 'replace':
        setSheet({ kind: action, exerciseKey: key });
        return;
      case 'reorder':
        setSheet({ kind: 'reorder' });
        return;
      case 'unit': {
        const unit = entry.unit === 'kg' ? 'lb' : 'kg';
        store.update((current) => changeUnit(current, key, unit));
        changePrefs({
          // 바 무게도 단위가 바뀌면 뜻이 달라지므로 함께 지운다.
          exercises: { [exercise]: { unit: unit === prefs.unit ? null : unit, bar: null } },
        });
        return;
      }
      case 'link':
        store.update((current) => linkWithNext(current, key));
        break;
      case 'unlink':
        store.update((current) => unlinkExercise(current, key));
        break;
      case 'remove': {
        const doneCount = entry.sets.filter((set) => set.done).length;
        if (
          !isRoutine &&
          doneCount > 0 &&
          !(await confirm({
            title: `${entry.name} 종목을 뺄까요?`,
            message: `이미 적은 ${doneCount}세트도 함께 사라져요.`,
            confirmLabel: '빼기',
          }))
        ) {
          return;
        }
        setActive(null);
        store.update((current) => removeExercise(current, key));
        break;
      }
    }
    setSheet(null);
  }

  // ───────── 숫자판 ─────────

  const found = active ? findSet(draft, active.exerciseKey, active.setKey) : null;

  function moveNext() {
    if (!active || !found) return;
    const columns = columnsFor(found.entry);
    const nextColumn = columns[columns.indexOf(active.field) + 1];
    const { exerciseKey, setKey } = active;
    if (nextColumn) {
      setActive({ exerciseKey, setKey, field: nextColumn, fresh: true });
      return;
    }
    if (!isRoutine && !found.set.done && !finishSet(exerciseKey, setKey)) return;
    const nextRow = isLive ? undefined : found.entry.sets[found.index + 1];
    setActive(
      nextRow ? { exerciseKey, setKey: nextRow.key, field: columns[0], fresh: true } : null,
    );
  }

  function nextLabel({ entry, index, set }: FoundSet, field: CellField): string {
    const columns = columnsFor(entry);
    if (columns.indexOf(field) < columns.length - 1) return '다음';
    if (isLive) return set.done ? '확인' : '세트 완료';
    return index < entry.sets.length - 1 ? '다음 세트' : '확인';
  }

  function renderPad() {
    if (!active || !found) return null;
    const { entry, index, set } = found;
    const { exerciseKey, setKey } = active;
    const title = `${entry.name} · ${set.kind === 'warmup' ? '워밍업' : `${setNumbers(entry.sets)[index]}세트`}`;
    if (active.field === 'rpe') {
      return (
        <RpePad
          title={`${title} · 얼마나 힘들었나요?`}
          value={set.rpe}
          nextLabel={nextLabel(found, 'rpe')}
          onPick={(rpe) =>
            store.update((current) => patchSet(current, exerciseKey, setKey, { rpe }))
          }
          onNext={moveNext}
          onClose={() => setActive(null)}
        />
      );
    }
    const field: DraftField = active.field;
    const info = catalog.byKey.get(entry.exercise) ?? null;
    const hint = hintsOf(entry)[index] ?? {};
    const step = stepOf(field, entry, info);
    const change = (text: string) => {
      setMissing(null);
      store.update((current) => editField(current, exerciseKey, setKey, field, text, autoDone));
      setActive({ exerciseKey, setKey, field, fresh: false });
    };
    const shownWeight = set.weight || fieldText('weight', hint.weight, entry.tracking, entry.unit);
    return (
      <NumberPad
        title={`${title} · ${columnHeader(field, entry.tracking, entry.unit)}`}
        extra={
          field === 'weight' && usesBar(info) && Number(shownWeight) > 0 ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.plates}>
              {plateText(Number(shownWeight), barOf(entry), entry.unit)}
            </ThemedText>
          ) : null
        }
        decimal={field === 'weight' || (field === 'distance' && entry.tracking !== 'carry')}
        stepLabel={field === 'seconds' ? (step === 60 ? '1분' : `${step}초`) : numberText(step)}
        nextLabel={nextLabel(found, field)}
        onKey={(key) => change(typeKey(set[field], key, active.fresh, field, entry.tracking))}
        onStep={(direction) => change(bumpField(entry, field, set[field], hint, step * direction))}
        onNext={moveNext}
        onClose={() => setActive(null)}
      />
    );
  }

  function barOf(entry: DraftExercise): number {
    return prefs.exercises[entry.exercise]?.bar ?? BARS[entry.unit][0].value;
  }

  /** 오늘 들 무게: 첫 본 세트에 적은 무게, 비어 있으면 흐리게 보이는 무게 */
  function workWeight(entry: DraftExercise): string {
    const index = entry.sets.findIndex((set) => set.kind !== 'warmup');
    const typed = entry.sets[index]?.weight;
    return (
      typed || fieldText('weight', hintsOf(entry)[index]?.weight, entry.tracking, entry.unit)
    );
  }

  // ───────── 작은 창 ─────────

  function renderSheet() {
    if (!sheet) return null;
    const close = () => setSheet(null);
    if (sheet.kind === 'add') {
      return <ExercisePicker title="종목 고르기" multiple onPick={addPicked} onClose={close} />;
    }
    if (sheet.kind === 'reorder') {
      return (
        <ReorderSheet
          exercises={draft.exercises}
          onMove={(key, index) => store.update((current) => moveExercise(current, key, index))}
          onClose={close}
        />
      );
    }
    const at = draft.exercises.findIndex((item) => item.key === sheet.exerciseKey);
    const entry = draft.exercises[at];
    if (!entry) return null;
    const { key, exercise } = entry;
    switch (sheet.kind) {
      case 'menu':
        return (
          <ExerciseMenu
            entry={entry}
            mode={mode}
            hasBar={usesBar(catalog.byKey.get(exercise))}
            canLink={
              at < draft.exercises.length - 1 &&
              (!entry.group || entry.group !== draft.exercises[at + 1].group)
            }
            onPick={(action) => void pickMenu(entry, action)}
            onClose={close}
          />
        );
      case 'set': {
        const target = findSet(draft, key, sheet.setKey);
        if (!target) return null;
        const change = (patch: Partial<DraftSet>) =>
          store.update((current) => patchSet(current, key, sheet.setKey, patch));
        const number = setNumbers(entry.sets)[target.index];
        return (
          <SetMenu
            title={`${entry.name} ${target.set.kind === 'warmup' ? setTitle(target.set, 0) : `${number}세트`}`}
            set={target.set}
            showRpe={!isRoutine}
            onKind={(kind) => {
              change({ kind });
              close();
            }}
            onRpe={(rpe) => change({ rpe })}
            onRemove={() => {
              actions.removeSet(key, sheet.setKey);
              close();
            }}
            onClose={close}
          />
        );
      }
      case 'rest':
        return (
          <RestSheet
            note={
              isLive
                ? `${entry.name}에 쓸 시간이에요. 다음에 이 종목을 할 때도 기억해요.`
                : `이 루틴에서 ${entry.name}에 쓸 시간이에요.`
            }
            rest={entry.rest}
            onChange={(seconds) => {
              store.update((current) => patchExercise(current, key, { rest: seconds }));
              if (isLive) changePrefs({ exercises: { [exercise]: { rest: seconds } } });
            }}
            onStart={
              isLive
                ? () => {
                    startRest(entry.rest);
                    close();
                  }
                : undefined
            }
            onClose={close}
          />
        );
      case 'warmup':
        return (
          <WarmupSheet
            unit={entry.unit}
            initialWeight={workWeight(entry)}
            initialBar={barOf(entry)}
            hasBar={usesBar(catalog.byKey.get(exercise))}
            onApply={(sets) => {
              store.update((current) => setWarmups(current, key, sets));
              close();
            }}
            onClose={close}
          />
        );
      case 'plates':
        return (
          <Sheet title="원판 계산" onClose={close}>
            <PlateCalculator
              initialTarget={workWeight(entry)}
              initialUnit={entry.unit}
              initialBar={barOf(entry)}
              lockUnit
              onBar={(bar) => changePrefs({ exercises: { [exercise]: { bar } } })}
            />
          </Sheet>
        );
      case 'memo':
        return (
          <PinnedMemoSheet
            initial={prefs.exercises[exercise]?.memo ?? ''}
            onSave={(memo) => {
              changePrefs({ exercises: { [exercise]: { memo: memo || null } } });
              close();
            }}
            onClose={close}
          />
        );
      case 'replace':
        return (
          <ExercisePicker
            title="바꿀 종목 고르기"
            multiple={false}
            similarTo={catalog.byKey.get(exercise) ?? null}
            onPick={([info]) => replacePicked(key, info)}
            onClose={close}
          />
        );
    }
  }

  const column = { maxWidth, paddingHorizontal: pagePaddingH };
  const next = rest ? upNext(draft) : null;
  const showDock = padOpen || rest !== null;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { backgroundColor: theme.background }]}>
      <GlassBackdrop />
      <View style={[styles.column, column, { paddingTop: insets.top + Spacing.two }]}>{header}</View>

      <View ref={viewport} style={styles.viewport} {...webFocusProps(() => setActive(null))}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={(event) => {
            offset.current = event.nativeEvent.contentOffset.y;
          }}
          contentContainerStyle={[
            styles.column,
            styles.content,
            column,
            { paddingBottom: Spacing.five + (showDock ? 0 : insets.bottom) },
          ]}>
          {intro}
          <View
            onLayout={(event) => {
              listTop.current = event.nativeEvent.layout.y;
            }}
            style={styles.list}>
            {draft.exercises.map((entry) => (
              <ExerciseCard
                key={entry.key}
                entry={entry}
                mode={mode}
                info={catalog.byKey.get(entry.exercise) ?? null}
                previous={previousOf(entry.exercise)}
                bests={history.bests.get(entry.exercise)}
                group={entry.group ? (groups.get(entry.group) ?? null) : null}
                pinnedMemo={prefs.exercises[entry.exercise]?.memo}
                showRpe={prefs.rpe}
                planned={mode === 'live' && draft.routineId !== null}
                today={today}
                pad={pad}
                activeSet={active?.exerciseKey === entry.key ? active.setKey : null}
                activeField={active?.exerciseKey === entry.key ? active.field : null}
                missingSet={
                  entry.sets.some((set) => set.key === missing?.setKey)
                    ? (missing?.setKey ?? null)
                    : null
                }
                missingField={missing?.field ?? null}
                stopwatch={stopwatch?.exerciseKey === entry.key ? stopwatch : null}
                actions={actions}
              />
            ))}
          </View>
          <Button
            label={
              draft.exercises.length === 0
                ? '첫 종목 넣기'
                : draft.exercises.length < MAX_EXERCISES
                  ? '종목 추가'
                  : `종목은 ${MAX_EXERCISES}개까지 넣을 수 있어요`
            }
            disabled={draft.exercises.length >= MAX_EXERCISES}
            icon={(color) => <Plus size={17} color={color} strokeWidth={2.3} />}
            variant={draft.exercises.length === 0 ? 'primary' : 'secondary'}
            onPress={() => {
              setActive(null);
              setSheet({ kind: 'add' });
            }}
          />
          {outro}
        </ScrollView>
      </View>

      {showDock ? (
        <View
          style={[
            styles.dock,
            {
              backgroundColor: theme.background,
              borderTopColor: theme.border,
              paddingBottom: insets.bottom + Spacing.two,
            },
          ]}>
          <View style={[styles.column, styles.dockColumn, column]}>
            {rest ? (
              <RestBar
                rest={rest}
                next={next ? setLine(next, hintsOf(next.entry)[next.index]) : null}
              />
            ) : null}
            {padOpen ? renderPad() : null}
          </View>
        </View>
      ) : null}

      {renderSheet()}
    </KeyboardAvoidingView>
  );
}

function openExercise(exercise: string) {
  router.push({ pathname: '/gym/exercise', params: { key: exercise } });
}

/**
 * 웹에는 "자판이 올라왔다"는 신호가 없어서, 글자를 적는 칸에 들어갔는지를 본다.
 * 휴대폰 앱에서는 쓰지 않는다.
 */
function webFocusProps(onTextFocus: () => void) {
  if (Platform.OS !== 'web') return {};
  return {
    onFocus: (event: FocusEvent) => {
      const target = event.target as unknown as { tagName?: string };
      if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') onTextFocus();
    },
  };
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  column: {
    width: '100%',
    alignSelf: 'center',
  },
  viewport: {
    flex: 1,
    minHeight: 0,
  },
  content: {
    paddingTop: Spacing.two,
    gap: Spacing.three - 4,
  },
  list: {
    gap: Spacing.three - 4,
  },
  dock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two,
  },
  dockColumn: {
    gap: Spacing.two,
  },
  plates: {
    fontSize: 12,
    lineHeight: 16,
  },
});
