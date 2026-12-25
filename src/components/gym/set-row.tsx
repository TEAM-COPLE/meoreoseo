import { Check, X } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  fieldHeader,
  SET_KINDS,
  shortSetLabel,
  type GymSet,
  type SetField,
  type Tracking,
  type WeightUnit,
} from '@/lib/gym';
import { fieldText, type DraftField, type DraftSet } from '@/lib/gym-draft';
import { RECORD_LABELS, type RecordKind } from '@/lib/gym-history';

import { RecordBadge } from './common';
import type { Cell, CellField, EditorActions, EditorMode } from './editor-types';

/** 세트 표의 머리글과 한 줄. 머리글과 줄은 같은 칸 너비를 쓴다. */

const FIELD_NAMES: Record<DraftField, string> = {
  weight: '무게',
  reps: '횟수',
  repsMax: '최대 횟수',
  seconds: '시간',
  distance: '거리',
};

export function columnHeader(field: DraftField, tracking: Tracking, unit: WeightUnit): string {
  return field === 'repsMax' ? '~ 회' : fieldHeader(field, tracking, unit);
}

/** 세트 번호 자리의 글자. 보통 세트는 숫자, 나머지는 "웜업·드롭·실패" */
export function setTitle(set: Pick<DraftSet, 'kind'>, number: number): string {
  return SET_KINDS.find((item) => item.value === set.kind)?.short || String(number);
}

/** 워밍업을 빼고 센 세트 번호 */
export function setNumbers(sets: readonly Pick<DraftSet, 'kind'>[]): number[] {
  let count = 0;
  return sets.map((set) => (set.kind === 'warmup' ? 0 : (count += 1)));
}

export function SetHeader({
  columns,
  tracking,
  unit,
  showRpe,
  isRoutine,
}: {
  columns: readonly DraftField[];
  tracking: Tracking;
  unit: WeightUnit;
  showRpe: boolean;
  isRoutine: boolean;
}) {
  const label = (text: string, style: object, key?: string) => (
    <ThemedText
      key={key ?? text}
      type="small"
      themeColor="textSecondary"
      numberOfLines={1}
      style={[styles.headerText, style]}>
      {text}
    </ThemedText>
  );
  return (
    <View style={styles.row}>
      {label('세트', styles.number)}
      {isRoutine ? null : label('지난번', styles.previous)}
      {columns.map((field) => label(columnHeader(field, tracking, unit), styles.cell, field))}
      {showRpe ? label('RPE', styles.rpe) : null}
      <View style={styles.checkSpace} />
    </View>
  );
}

export function SetRow({
  exerciseKey,
  set,
  number,
  columns,
  tracking,
  unit,
  hint,
  previous,
  mode,
  showRpe,
  activeField,
  missingField,
  pad,
  records,
  actions,
}: {
  exerciseKey: string;
  set: DraftSet;
  /** 워밍업을 빼고 센 번호 */
  number: number;
  columns: readonly DraftField[];
  tracking: Tracking;
  unit: WeightUnit;
  /** 빈 칸에 흐리게 보여 줄 값 */
  hint: GymSet;
  /** 지난번 같은 자리의 세트 */
  previous: GymSet | null;
  mode: EditorMode;
  showRpe: boolean;
  activeField: CellField | null;
  /** 완료하려면 채워야 하는 빈 칸 */
  missingField: SetField | null;
  pad: boolean;
  /** 이 세트로 세운 최고 기록 */
  records: readonly RecordKind[];
  actions: EditorActions;
}) {
  const theme = useTheme();
  const isRoutine = mode === 'routine';
  const title = setTitle(set, number);
  const name = set.kind === 'warmup' ? '워밍업 세트' : `${number}세트`;
  const cell = (field: CellField): Cell => ({ exerciseKey, setKey: set.key, field });
  // "2.5km · 18:30"처럼 두 가지를 적는 종목은 칸이 좁아 두 줄로 나눠 보여 준다.
  const last = previous ? shortSetLabel(previous, tracking, unit).split(' · ') : ['–'];

  return (
    <View>
      <View
        style={[
          styles.row,
          styles.body,
          set.done && !isRoutine && { backgroundColor: `${theme.success}1F` },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name} 종류 바꾸기`}
          hitSlop={4}
          onPress={() => actions.setMenu(exerciseKey, set.key)}
          style={({ pressed }) => [
            styles.number,
            styles.numberButton,
            { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 },
          ]}>
          <ThemedText
            type="smallBold"
            themeColor={set.kind ? 'textSecondary' : 'text'}
            style={set.kind ? styles.kindText : styles.numberText}>
            {title}
          </ThemedText>
        </Pressable>

        {isRoutine ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              previous ? `지난번 ${shortSetLabel(previous, tracking, unit)} 그대로 넣기` : '지난번 기록 없음'
            }
            disabled={!previous}
            onPress={() => actions.copyLast(exerciseKey, set.key)}
            style={({ pressed }) => [
              styles.previous,
              styles.previousButton,
              { opacity: pressed ? 0.5 : 1 },
            ]}>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              numberOfLines={last.length}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={styles.previousText}>
              {last.join('\n')}
            </ThemedText>
          </Pressable>
        )}

        {columns.map((field) => (
          <NumberCell
            key={field}
            cell={cell(field)}
            label={`${name} ${FIELD_NAMES[field]}`}
            value={set[field]}
            // 끝낸 세트의 빈 칸에 흐린 값이 남으면 적힌 줄 알기 쉬우므로, 고치는 중일 때만 보여 준다.
            hint={
              field === 'repsMax' || (set.done && activeField !== field)
                ? ''
                : fieldText(field, hint[field], tracking, unit)
            }
            active={activeField === field}
            missing={missingField === field}
            pad={pad}
            actions={actions}
          />
        ))}

        {showRpe ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name} 힘든 정도${set.rpe === null ? '' : ` ${set.rpe}`}`}
            onPress={() =>
              pad ? actions.press(cell('rpe')) : actions.setMenu(exerciseKey, set.key)
            }
            style={[
              styles.rpe,
              styles.box,
              {
                backgroundColor: theme.backgroundSelected,
                borderColor: activeField === 'rpe' ? theme.tint : 'transparent',
              },
            ]}>
            <ThemedText
              type="smallBold"
              themeColor={set.rpe === null ? 'textSecondary' : 'text'}
              style={[styles.value, set.rpe === null && styles.hint]}>
              {set.rpe ?? '–'}
            </ThemedText>
          </Pressable>
        ) : null}

        {isRoutine ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${name} 지우기`}
            hitSlop={6}
            onPress={() => actions.removeSet(exerciseKey, set.key)}
            style={({ pressed }) => [styles.check, { opacity: pressed ? 0.5 : 1 }]}>
            <X size={16} color={theme.textSecondary} strokeWidth={2} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={`${name} 완료`}
            aria-checked={set.done}
            hitSlop={4}
            onPress={() => actions.toggle(exerciseKey, set.key)}
            style={({ pressed }) => [
              styles.check,
              styles.checkBox,
              {
                backgroundColor: set.done ? theme.success : theme.backgroundSelected,
                opacity: pressed ? 0.6 : 1,
              },
            ]}>
            <Check
              size={18}
              color={set.done ? theme.background : theme.textSecondary}
              strokeWidth={2.6}
            />
          </Pressable>
        )}
      </View>

      {records.length > 0 ? (
        <View style={styles.records}>
          {records.map((kind) => (
            <RecordBadge key={kind} label={RECORD_LABELS[kind]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function NumberCell({
  cell,
  label,
  value,
  hint,
  active,
  missing,
  pad,
  actions,
}: {
  cell: Cell;
  label: string;
  value: string;
  hint: string;
  active: boolean;
  missing: boolean;
  pad: boolean;
  actions: EditorActions;
}) {
  const theme = useTheme();
  const box = useRef<ComponentRef<typeof View>>(null);

  // 숫자판이 뜨면 화면이 줄어든다. 자리가 잡힌 뒤에 이 칸이 보이도록 화면을 옮긴다.
  useEffect(() => {
    if (!active || !pad) return;
    const timer = setTimeout(() => {
      box.current?.measureInWindow((_x, y, _width, height) => actions.reveal(y, height));
    }, 60);
    return () => clearTimeout(timer);
  }, [active, pad, actions]);

  const colors = {
    backgroundColor: active ? theme.tintSoft : theme.backgroundSelected,
    borderColor: missing ? theme.danger : active ? theme.tint : 'transparent',
  };

  if (!pad) {
    return (
      <TextInput
        ref={(node) => {
          actions.input(cell, node);
        }}
        accessibilityLabel={label}
        value={value}
        placeholder={hint || '–'}
        placeholderTextColor={`${theme.textSecondary}99`}
        inputMode="decimal"
        selectTextOnFocus
        onChangeText={(text) => actions.type(cell, text)}
        blurOnSubmit={false}
        onSubmitEditing={() => actions.enter(cell)}
        style={[styles.cell, styles.box, styles.input, colors, { color: theme.text }]}
      />
    );
  }
  return (
    <Pressable
      ref={box}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${value || (hint ? `${hint} (흐리게 보이는 값)` : '비어 있음')}`}
      onPress={() => actions.press(cell)}
      style={[styles.cell, styles.box, colors]}>
      <ThemedText
        type="smallBold"
        themeColor={value ? 'text' : 'textSecondary'}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
        style={[styles.value, !value && styles.hint]}>
        {value || hint || '–'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  body: {
    paddingVertical: 4,
    borderRadius: Radius.small + 2,
  },
  headerText: {
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
  },
  number: {
    width: 34,
  },
  numberButton: {
    height: 38,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberText: {
    fontSize: 15,
  },
  kindText: {
    fontSize: 11,
  },
  previous: {
    flex: 1.15,
    minWidth: 0,
  },
  previousButton: {
    minHeight: 38,
    justifyContent: 'center',
  },
  previousText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  cell: {
    flex: 1,
    minWidth: 0,
  },
  box: {
    height: 38,
    borderRadius: Radius.small + 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    paddingHorizontal: 4,
    paddingVertical: 0,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  value: {
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  hint: {
    fontWeight: '500',
    opacity: 0.6,
  },
  rpe: {
    width: 40,
  },
  checkSpace: {
    width: 38,
  },
  check: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBox: {
    borderRadius: Radius.small + 2,
  },
  records: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    paddingLeft: 44,
    paddingTop: 3,
    paddingBottom: 4,
  },
});
