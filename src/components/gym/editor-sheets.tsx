import {
  ArrowDownUp,
  CircleMinus,
  Dumbbell,
  Flame,
  Info,
  Link2,
  Link2Off,
  Pin,
  Replace,
  Scale,
  Timer,
  Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  BARS,
  formatRest,
  numberText,
  RPE_OPTIONS,
  SET_KINDS,
  warmupPlan,
  type SetKind,
  type WeightUnit,
} from '@/lib/gym';
import { cleanField, type DraftExercise, type DraftSet } from '@/lib/gym-draft';
import { MAX_REST_SECONDS, REST_CHOICES } from '@/lib/gym-prefs';

import { Chip, ChipRow, MenuRow, Sheet, Stepper } from './common';
import type { EditorMode } from './editor-types';

/** 기록 편집 화면에서 뜨는 작은 창들 */

// ───────────────────────── 종목 메뉴 ─────────────────────────

export type ExerciseMenuAction =
  | 'info'
  | 'rest'
  | 'warmup'
  | 'plates'
  | 'unit'
  | 'memo'
  | 'link'
  | 'unlink'
  | 'reorder'
  | 'replace'
  | 'remove';

export function ExerciseMenu({
  entry,
  mode,
  hasBar,
  canLink,
  onPick,
  onClose,
}: {
  entry: DraftExercise;
  mode: EditorMode;
  /** 바벨처럼 원판을 끼우는 종목인지 */
  hasBar: boolean;
  /** 아래에 아직 함께 묶지 않은 종목이 있는지 */
  canLink: boolean;
  onPick: (action: ExerciseMenuAction) => void;
  onClose: () => void;
}) {
  const hasWeight = entry.tracking !== 'reps' && entry.tracking !== 'time' && entry.tracking !== 'cardio';
  const showsRest = mode === 'live' || mode === 'routine';
  return (
    <Sheet title={entry.name} onClose={onClose}>
      <View>
        <MenuRow icon={Info} label="지난 기록과 방법 보기" onPress={() => onPick('info')} />
        {showsRest ? (
          <MenuRow
            icon={Timer}
            label="세트 사이 쉬는 시간"
            value={formatRest(entry.rest)}
            onPress={() => onPick('rest')}
          />
        ) : null}
        {entry.tracking === 'weight' ? (
          <MenuRow
            icon={Flame}
            label="워밍업 세트 넣기"
            description="오늘 들 무게에 맞춰 가볍게 시작하는 세트를 만들어요."
            onPress={() => onPick('warmup')}
          />
        ) : null}
        {hasBar ? (
          <MenuRow
            icon={Dumbbell}
            label="원판 계산"
            description="바 양쪽에 어떤 원판을 끼울지 알려 줘요."
            onPress={() => onPick('plates')}
          />
        ) : null}
        {hasWeight ? (
          <MenuRow
            icon={Scale}
            label="무게 단위"
            description={`눌러서 ${entry.unit === 'kg' ? 'lb(파운드)' : 'kg'}로 바꾸기`}
            value={entry.unit}
            onPress={() => onPick('unit')}
          />
        ) : null}
        <MenuRow
          icon={Pin}
          label="늘 보이는 메모"
          description="의자 높이, 손잡이 위치처럼 매번 볼 것을 적어 두어요."
          onPress={() => onPick('memo')}
        />
        {canLink ? (
          <MenuRow
            icon={Link2}
            label="아래 종목과 슈퍼세트로 묶기"
            description="쉬지 않고 번갈아 하는 종목끼리 묶어요."
            onPress={() => onPick('link')}
          />
        ) : null}
        {entry.group ? (
          <MenuRow icon={Link2Off} label="슈퍼세트에서 빼기" onPress={() => onPick('unlink')} />
        ) : null}
        <MenuRow icon={ArrowDownUp} label="종목 순서 바꾸기" onPress={() => onPick('reorder')} />
        <MenuRow icon={Replace} label="다른 종목으로 바꾸기" onPress={() => onPick('replace')} />
        <MenuRow icon={Trash2} label="이 종목 빼기" danger onPress={() => onPick('remove')} />
      </View>
    </Sheet>
  );
}

// ───────────────────────── 세트 메뉴 ─────────────────────────

export function SetMenu({
  title,
  set,
  showRpe,
  onKind,
  onRpe,
  onRemove,
  onClose,
}: {
  title: string;
  set: DraftSet;
  showRpe: boolean;
  onKind: (kind: SetKind | null) => void;
  onRpe: (rpe: number | null) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const rpe = RPE_OPTIONS.find((option) => option.value === set.rpe);
  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        <Button
          label="이 세트 지우기"
          variant="danger"
          icon={(color) => <CircleMinus size={16} color={color} strokeWidth={2} />}
          onPress={onRemove}
        />
      }>
      <View accessibilityRole="radiogroup" style={styles.kinds}>
        {SET_KINDS.map((option) => {
          const selected = option.value === set.kind;
          return (
            <Pressable
              key={option.label}
              accessibilityRole="radio"
              aria-checked={selected}
              onPress={() => onKind(option.value)}
              style={({ pressed }) => [
                styles.kind,
                {
                  backgroundColor: selected ? theme.tintSoft : 'transparent',
                  borderColor: selected ? theme.tint : theme.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}>
              <ThemedText type="smallBold">{option.label}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                {option.description}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {showRpe ? (
        <View style={styles.section}>
          <ThemedText type="smallBold">얼마나 힘들었나요? (RPE)</ThemedText>
          <ChipRow>
            {RPE_OPTIONS.map((option) => (
              <Chip
                key={option.value}
                label={String(option.value)}
                selected={set.rpe === option.value}
                onPress={() => onRpe(set.rpe === option.value ? null : option.value)}
              />
            ))}
          </ChipRow>
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {rpe ? rpe.description : '고르지 않아도 돼요. 10 이 가장 힘든 거예요.'}
          </ThemedText>
        </View>
      ) : null}
    </Sheet>
  );
}

// ───────────────────────── 쉬는 시간 ─────────────────────────

export function RestSheet({
  note,
  rest,
  onChange,
  onStart,
  onClose,
}: {
  /** 이 시간을 어디에 쓰는지 알려 주는 글 */
  note: string;
  rest: number;
  onChange: (rest: number) => void;
  /** 지금 바로 쉬기 시작한다. 운동하는 중에만 넘긴다 */
  onStart?: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      title="세트 사이 쉬는 시간"
      onClose={onClose}
      footer={
        onStart ? (
          <Button label="지금 쉬기 시작" disabled={rest === 0} onPress={onStart} />
        ) : undefined
      }>
      <ThemedText type="small" themeColor="textSecondary">
        {note}
      </ThemedText>
      <View style={styles.centered}>
        <Stepper
          label="쉬는 시간"
          text={formatRest(rest)}
          minusDisabled={rest <= 0}
          plusDisabled={rest >= MAX_REST_SECONDS}
          onMinus={() => onChange(Math.max(0, rest - 5))}
          onPlus={() => onChange(Math.min(MAX_REST_SECONDS, rest + 5))}
        />
      </View>
      <ChipRow>
        {REST_CHOICES.map((choice) => (
          <Chip
            key={choice}
            label={formatRest(choice)}
            selected={choice === rest}
            onPress={() => onChange(choice)}
          />
        ))}
      </ChipRow>
    </Sheet>
  );
}

// ───────────────────────── 워밍업 ─────────────────────────

export function WarmupSheet({
  unit,
  initialWeight,
  initialBar,
  hasBar,
  onApply,
  onClose,
}: {
  unit: WeightUnit;
  /** 오늘 들 무게 (화면 단위의 글자) */
  initialWeight: string;
  initialBar: number;
  hasBar: boolean;
  onApply: (sets: { weight: number; reps: number }[]) => void;
  onClose: () => void;
}) {
  const [weight, setWeight] = useState(initialWeight);
  const [bar, setBar] = useState(hasBar ? initialBar : 0);
  const plan = warmupPlan(Number(weight) || 0, bar, unit);
  return (
    <Sheet
      title="워밍업 세트 넣기"
      onClose={onClose}
      footer={
        <Button
          label={plan.length > 0 ? `워밍업 ${plan.length}세트 넣기` : '넣을 세트가 없어요'}
          disabled={plan.length === 0}
          onPress={() => onApply(plan)}
        />
      }>
      <TextField
        label={`오늘 본 세트 무게 (${unit})`}
        value={weight}
        onChangeText={(text) => setWeight(cleanField('weight', 'weight', text))}
        inputMode="decimal"
        placeholder="60"
        selectTextOnFocus
      />
      {hasBar ? (
        <ChipRow>
          {BARS[unit].map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={option.value === bar}
              onPress={() => setBar(option.value)}
            />
          ))}
        </ChipRow>
      ) : null}
      {plan.length > 0 ? (
        <View style={styles.plan}>
          {plan.map((set, index) => (
            <View key={index} style={styles.planRow}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.planLabel}>
                워밍업 {index + 1}
              </ThemedText>
              <ThemedText type="smallBold">
                {numberText(set.weight)}
                {unit} × {set.reps}회
              </ThemedText>
            </View>
          ))}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          본 세트에서 들 무게를 적으면 40% → 60% → 80% 순서로 올라가는 세트를 만들어요.
        </ThemedText>
      )}
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        워밍업 세트는 볼륨과 최고 기록에 넣지 않아요.
      </ThemedText>
    </Sheet>
  );
}

// ───────────────────────── 늘 보이는 메모 ─────────────────────────

export function PinnedMemoSheet({
  initial,
  onSave,
  onClose,
}: {
  initial: string;
  onSave: (memo: string) => void;
  onClose: () => void;
}) {
  const [memo, setMemo] = useState(initial);
  return (
    <Sheet
      title="늘 보이는 메모"
      onClose={onClose}
      footer={<Button label="저장" onPress={() => onSave(memo.trim())} />}>
      <TextField
        label="이 종목을 할 때마다 위쪽에 보여 줘요."
        value={memo}
        onChangeText={setMemo}
        placeholder="예: 의자 4칸, 손잡이 2번째 구멍"
        maxLength={300}
        multiline
        minHeight={80}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  kinds: {
    gap: 6,
  },
  kind: {
    borderWidth: 1,
    borderRadius: Radius.small + 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  section: {
    gap: Spacing.two,
  },
  centered: {
    alignItems: 'center',
  },
  plan: {
    gap: 6,
  },
  planRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  planLabel: {
    width: 86,
  },
});
