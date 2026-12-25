import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BARS, numberText, PLATES, platesFor, type WeightUnit } from '@/lib/gym';
import { cleanField } from '@/lib/gym-draft';

import { Chip, ChipRow } from './common';

/** 바벨에 어떤 원판을 끼우면 되는지 보여 주는 것들 */

/** 원판의 생김새. 색은 헬스장에서 흔히 쓰는 국제 규격을 따랐다. */
const PLATE_LOOKS: Record<WeightUnit, Record<number, { color: string; ink: string; height: number }>> = {
  kg: {
    25: { color: '#DC2626', ink: '#FFFFFF', height: 92 },
    20: { color: '#2563EB', ink: '#FFFFFF', height: 92 },
    15: { color: '#EAB308', ink: '#1C1917', height: 80 },
    10: { color: '#16A34A', ink: '#FFFFFF', height: 68 },
    5: { color: '#E7E5E4', ink: '#1C1917', height: 54 },
    2.5: { color: '#57534E', ink: '#FFFFFF', height: 44 },
    1.25: { color: '#A8A29E', ink: '#1C1917', height: 36 },
  },
  lb: {
    45: { color: '#2563EB', ink: '#FFFFFF', height: 92 },
    35: { color: '#EAB308', ink: '#1C1917', height: 80 },
    25: { color: '#16A34A', ink: '#FFFFFF', height: 68 },
    10: { color: '#E7E5E4', ink: '#1C1917', height: 54 },
    5: { color: '#57534E', ink: '#FFFFFF', height: 44 },
    2.5: { color: '#A8A29E', ink: '#1C1917', height: 36 },
  },
};

/** 예: "한쪽에 20 + 10 + 2.5kg" */
export function plateText(target: number, bar: number, unit: WeightUnit): string {
  if (target <= bar) return bar > 0 ? `빈 바 ${numberText(bar)}${unit}` : '원판 없음';
  const { side, short } = platesFor(target, bar, PLATES[unit]);
  const list = side.map((plate) => numberText(plate)).join(' + ');
  return `한쪽에 ${list ? `${list}${unit}` : '없음'}${short > 0 ? ` (${numberText(short)}${unit} 모자람)` : ''}`;
}

/** 바 한쪽에 원판을 끼운 그림 */
function PlateDrawing({ side, unit }: { side: readonly number[]; unit: WeightUnit }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`한쪽 원판 ${side.length > 0 ? side.join(', ') : '없음'}`}
      style={styles.drawing}>
      <View style={[styles.rod, { backgroundColor: theme.textSecondary }]} />
      <View style={[styles.collar, { backgroundColor: theme.textSecondary }]} />
      {side.map((plate, index) => {
        const look = PLATE_LOOKS[unit][plate];
        return (
          <View
            key={index}
            style={[
              styles.plate,
              { height: look.height, backgroundColor: look.color, borderColor: theme.border },
            ]}>
            <ThemedText numberOfLines={1} style={[styles.plateText, { color: look.ink }]}>
              {numberText(plate)}
            </ThemedText>
          </View>
        );
      })}
      <View style={[styles.sleeve, { backgroundColor: theme.textSecondary }]} />
    </View>
  );
}

export function PlateCalculator({
  initialTarget,
  initialUnit,
  initialBar,
  lockUnit = false,
  onBar,
}: {
  /** 처음에 넣어 둘 무게 (화면 단위의 글자) */
  initialTarget: string;
  initialUnit: WeightUnit;
  initialBar?: number;
  /** true 면 단위를 바꾸지 못한다 (운동 중인 종목의 단위를 그대로 쓴다) */
  lockUnit?: boolean;
  /** 바를 고르면 부른다. 이 종목에서 쓰는 바로 기억해 둘 때 쓴다 */
  onBar?: (bar: number) => void;
}) {
  const [target, setTarget] = useState(initialTarget);
  const [unit, setUnit] = useState(initialUnit);
  const [bar, setBar] = useState(initialBar ?? BARS[initialUnit][0].value);
  const weight = Number(target) || 0;
  const result = platesFor(weight, bar, PLATES[unit]);

  return (
    <View style={styles.calculator}>
      {lockUnit ? null : (
        <Segmented
          options={[
            { value: 'kg', label: 'kg' },
            { value: 'lb', label: 'lb' },
          ]}
          value={unit}
          onChange={(next) => {
            setUnit(next);
            setBar(BARS[next][0].value);
          }}
        />
      )}
      <TextField
        label={`들 무게 (바 포함, ${unit})`}
        value={target}
        onChangeText={(text) => setTarget(cleanField('weight', 'weight', text))}
        inputMode="decimal"
        placeholder="100"
        selectTextOnFocus
      />
      <ChipRow>
        {BARS[unit].map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={option.value === bar}
            onPress={() => {
              setBar(option.value);
              onBar?.(option.value);
            }}
          />
        ))}
      </ChipRow>
      <PlateDrawing side={result.side} unit={unit} />
      <ThemedText type="smallBold" style={styles.center}>
        {weight > 0 ? plateText(weight, bar, unit) : '들 무게를 적어 주세요.'}
      </ThemedText>
      {weight > 0 && result.short > 0 ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          이 원판들로 맞출 수 있는 가장 가까운 무게는 {numberText(result.total)}
          {unit}이에요.
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  calculator: {
    gap: Spacing.three,
  },
  drawing: {
    height: 100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  rod: {
    width: 34,
    height: 8,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },
  collar: {
    width: 7,
    height: 22,
    borderRadius: 2,
    marginLeft: -2,
  },
  sleeve: {
    width: 30,
    height: 12,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    marginLeft: -2,
  },
  plate: {
    minWidth: 24,
    flexShrink: 1,
    paddingHorizontal: 2,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
  center: {
    textAlign: 'center',
  },
});
