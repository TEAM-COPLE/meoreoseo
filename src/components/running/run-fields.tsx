import { ChevronDown, ChevronUp, Gauge, Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ColorValue,
  type KeyboardTypeOptions,
} from 'react-native';

import { Chip, ChipRow } from '@/components/gym/common';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useRuns } from '@/hooks/use-runs';
import { useTheme } from '@/hooks/use-theme';
import { clockFromDigits, formatClock, numberText, parseClock } from '@/lib/gym';
import {
  formatKm,
  formatPace,
  hasRunDetail,
  kilometerSplits,
  MAX_SHOE_LENGTH,
  MAX_SPLITS,
  readKm,
  readSplits,
  RUN_KINDS,
  RUN_PLACES,
  shoeTotals,
  type RunDraft,
  type SplitDraft,
} from '@/lib/running';

/** 자주 뛰는 거리 */
const DISTANCES = [
  { km: '3', label: '3km' },
  { km: '5', label: '5km' },
  { km: '10', label: '10km' },
  { km: '21.1', label: '하프' },
] as const;

/** 사람이 뛰었다고 보기 어려운 페이스(초/km). 잘못 적은 것은 아닌지 물어본다. */
const TOO_FAST = 120;
const TOO_SLOW = 1200;

type InputColors = { background: ColorValue; border: ColorValue };

/** 러닝의 시간·거리와 자세한 내용을 적는 칸들. 운동 기록 양식(workout-form.tsx) 안에 들어간다. */
export function RunFields({
  draft,
  distance,
  colors,
  onChange,
  onChangeDistance,
}: {
  draft: RunDraft;
  distance: string;
  colors: InputColors;
  onChange: (patch: Partial<RunDraft>) => void;
  onChangeDistance: (text: string) => void;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(() => hasRunDetail(draft));
  const km = readKm(distance);
  const seconds = parseClock(draft.clock);
  const pace = km && seconds ? seconds / km : null;
  const odd = pace !== null && (pace < TOO_FAST || pace > TOO_SLOW);
  const Arrow = open ? ChevronUp : ChevronDown;

  return (
    <>
      <View style={styles.pair}>
        <UnitInput
          label="달린 시간"
          value={draft.clock}
          onChangeText={(text) => onChange({ clock: clockFromDigits(text) })}
          placeholder="27:36"
          keyboardType="number-pad"
          maxLength={9}
          colors={colors}
        />
        <UnitInput
          label="거리 (선택)"
          value={distance}
          onChangeText={onChangeDistance}
          placeholder="5"
          unit="km"
          keyboardType="decimal-pad"
          maxLength={7}
          colors={colors}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        시간은 숫자만 적어도 돼요. 27분 36초는 2736, 1시간 5분은 10500
      </ThemedText>
      <ChipRow>
        {DISTANCES.map((item) => (
          <Chip
            key={item.km}
            label={item.label}
            selected={km === Number(item.km)}
            onPress={() => onChangeDistance(item.km)}
          />
        ))}
      </ChipRow>

      {pace !== null ? (
        <View style={[styles.pace, { backgroundColor: theme.tintSoft }]}>
          <Gauge size={16} color={theme.tint} strokeWidth={2} />
          <View style={styles.flex}>
            <ThemedText type="smallBold" style={styles.tabular}>
              페이스 {formatPace(pace)}/km · 시속 {numberText(3600 / pace, 1)}km
            </ThemedText>
            {odd ? (
              <ThemedText type="small" themeColor="danger" style={styles.caption}>
                너무 {pace < TOO_FAST ? '빠른' : '느린'} 기록이에요. 시간과 거리를 다시 확인해
                주세요.
              </ThemedText>
            ) : null}
          </View>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.toggle, { opacity: pressed ? 0.6 : 1 }]}>
        <View style={styles.flex}>
          <ThemedText type="smallBold" themeColor="tint">
            더 자세히 적기
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            달리기 종류, 구간 기록, 심박수, 신발 (모두 선택)
          </ThemedText>
        </View>
        <Arrow size={18} color={theme.tint} strokeWidth={2.2} />
      </Pressable>

      {open ? <RunDetailFields draft={draft} km={km} colors={colors} onChange={onChange} /> : null}
    </>
  );
}

function RunDetailFields({
  draft,
  km,
  colors,
  onChange,
}: {
  draft: RunDraft;
  km: number | null;
  colors: InputColors;
  onChange: (patch: Partial<RunDraft>) => void;
}) {
  const { history } = useRuns();
  const shoes = shoeTotals(history.runs).slice(0, 4);
  const number = { keyboardType: 'number-pad', colors } as const;
  return (
    <View style={styles.detail}>
      <View style={styles.field}>
        <Label>종류</Label>
        <ChipRow>
          {RUN_KINDS.map((item) => (
            <Chip
              key={item.value}
              label={item.label}
              selected={draft.kind === item.value}
              onPress={() => onChange({ kind: draft.kind === item.value ? null : item.value })}
            />
          ))}
        </ChipRow>
      </View>

      <View style={styles.field}>
        <Label>장소</Label>
        <ChipRow>
          {RUN_PLACES.map((item) => (
            <Chip
              key={item.value}
              label={item.label}
              selected={draft.place === item.value}
              onPress={() => onChange({ place: draft.place === item.value ? null : item.value })}
            />
          ))}
        </ChipRow>
      </View>

      <SplitEditor
        splits={draft.splits}
        km={km}
        colors={colors}
        onChange={(splits) => onChange({ splits })}
      />

      <View style={styles.pair}>
        <UnitInput
          label="평균 심박수"
          value={draft.avgHr}
          onChangeText={(avgHr) => onChange({ avgHr })}
          placeholder="150"
          unit="bpm"
          maxLength={3}
          {...number}
        />
        <UnitInput
          label="최고 심박수"
          value={draft.maxHr}
          onChangeText={(maxHr) => onChange({ maxHr })}
          placeholder="172"
          unit="bpm"
          maxLength={3}
          {...number}
        />
      </View>
      <View style={styles.pair}>
        <UnitInput
          label="케이던스 (1분 걸음 수)"
          value={draft.cadence}
          onChangeText={(cadence) => onChange({ cadence })}
          placeholder="170"
          unit="spm"
          maxLength={3}
          {...number}
        />
        <UnitInput
          label="오른 높이"
          value={draft.climb}
          onChangeText={(climb) => onChange({ climb })}
          placeholder="40"
          unit="m"
          maxLength={5}
          {...number}
        />
      </View>

      <View style={styles.field}>
        <View style={styles.pair}>
          <UnitInput
            label="신발"
            value={draft.shoe}
            onChangeText={(shoe) => onChange({ shoe })}
            placeholder="예: 페가수스 41"
            maxLength={MAX_SHOE_LENGTH}
            colors={colors}
          />
        </View>
        {shoes.length > 0 ? (
          <ChipRow>
            {shoes.map((shoe) => (
              <Chip
                key={shoe.name}
                label={shoe.name}
                selected={draft.shoe.trim() === shoe.name}
                onPress={() => onChange({ shoe: shoe.name })}
              />
            ))}
          </ChipRow>
        ) : null}
      </View>
    </View>
  );
}

/** 구간마다 거리와 시간을 적는 칸 */
function SplitEditor({
  splits,
  km,
  colors,
  onChange,
}: {
  splits: readonly SplitDraft[];
  km: number | null;
  colors: InputColors;
  onChange: (next: readonly SplitDraft[]) => void;
}) {
  const theme = useTheme();
  const read = readSplits(splits);
  const totalKm = read.reduce((sum, split) => sum + split.km, 0);
  const totalSeconds = read.reduce((sum, split) => sum + split.seconds, 0);

  function edit(key: number, patch: Partial<SplitDraft>) {
    onChange(splits.map((split) => (split.key === key ? { ...split, ...patch } : split)));
  }

  function add() {
    const key = splits.reduce((max, split) => Math.max(max, split.key), -1) + 1;
    // 보통 같은 거리로 이어서 적으므로 바로 앞 구간의 거리를 넣어 준다.
    onChange([...splits, { key, km: splits.at(-1)?.km || '1', clock: '' }]);
  }

  return (
    <View style={styles.field}>
      <Label>구간 기록</Label>
      {splits.map((split, index) => {
        const splitKm = readKm(split.km);
        const seconds = parseClock(split.clock);
        return (
          <View key={split.key} style={styles.splitRow}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.splitIndex}>
              {index + 1}
            </ThemedText>
            <InputBox colors={colors} unit="km">
              <TextInput
                accessibilityLabel={`${index + 1}번째 구간 거리`}
                value={split.km}
                onChangeText={(text) => edit(split.key, { km: text })}
                placeholder="1"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                maxLength={6}
                style={[styles.input, { color: theme.text }]}
              />
            </InputBox>
            <InputBox colors={colors}>
              <TextInput
                accessibilityLabel={`${index + 1}번째 구간 시간`}
                value={split.clock}
                onChangeText={(text) => edit(split.key, { clock: clockFromDigits(text) })}
                placeholder="5:30"
                placeholderTextColor={theme.textSecondary}
                keyboardType="number-pad"
                maxLength={9}
                style={[styles.input, { color: theme.text }]}
              />
            </InputBox>
            <ThemedText type="small" themeColor="textSecondary" style={styles.splitPace}>
              {splitKm && seconds ? formatPace(seconds / splitKm) : ''}
            </ThemedText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${index + 1}번째 구간 지우기`}
              hitSlop={8}
              onPress={() => onChange(splits.filter((item) => item.key !== split.key))}
              style={({ pressed }) => [styles.remove, { opacity: pressed ? 0.6 : 1 }]}>
              <X size={15} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          </View>
        );
      })}
      {read.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          구간 합계 {formatKm(totalKm)} · {formatClock(totalSeconds)}
        </ThemedText>
      ) : null}
      <ChipRow>
        {splits.length === 0 && km ? (
          <Chip label="1km씩 나누기" onPress={() => onChange(kilometerSplits(km))} />
        ) : null}
        <Chip
          label="구간 추가"
          icon={Plus}
          disabled={splits.length >= MAX_SPLITS}
          onPress={add}
        />
      </ChipRow>
    </View>
  );
}

function Label({ children }: { children: string }) {
  return (
    <ThemedText type="smallBold" themeColor="textSecondary" style={styles.caption}>
      {children}
    </ThemedText>
  );
}

function InputBox({
  colors,
  unit,
  children,
}: {
  colors: InputColors;
  unit?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={[styles.box, { backgroundColor: colors.background, borderColor: colors.border }]}>
      {children}
      {unit ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {unit}
        </ThemedText>
      ) : null}
    </View>
  );
}

function UnitInput({
  label,
  unit,
  colors,
  ...input
}: {
  label: string;
  unit?: string;
  colors: InputColors;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  keyboardType?: KeyboardTypeOptions;
  maxLength: number;
}) {
  const theme = useTheme();
  return (
    <View style={styles.unitField}>
      <Label>{label}</Label>
      <InputBox colors={colors} unit={unit}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={theme.textSecondary}
          style={[styles.input, { color: theme.text }]}
          {...input}
        />
      </InputBox>
    </View>
  );
}

const styles = StyleSheet.create({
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
  pair: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  unitField: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  field: {
    gap: 6,
  },
  detail: {
    gap: Spacing.three,
  },
  box: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    paddingVertical: 6,
    fontVariant: ['tabular-nums'],
  },
  pace: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.medium,
  },
  toggle: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  splitIndex: {
    width: 20,
    fontSize: 12,
    textAlign: 'center',
  },
  splitPace: {
    width: 46,
    fontSize: 12,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  remove: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
