import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  estimateOneRm,
  formatWeight,
  ONE_RM_MAX_REPS,
  toKg,
  weightForReps,
  type WeightUnit,
} from '@/lib/gym';
import { cleanField } from '@/lib/gym-draft';

/** 1RM(한 번만 들 수 있는 가장 무거운 무게)을 다루는 것들 */

const TABLE_REPS = [1, 2, 3, 4, 5, 6, 8, 10, 12] as const;

/** 횟수마다 들 수 있을 만한 무게 표 */
export function RmTable({ oneRm, unit }: { oneRm: number; unit: WeightUnit }) {
  const theme = useTheme();
  return (
    <View style={styles.table}>
      {TABLE_REPS.map((reps) => {
        const weight = weightForReps(oneRm, reps);
        return (
          <View key={reps} style={[styles.cell, { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
              {reps}회 · {Math.round((weight / oneRm) * 100)}%
            </ThemedText>
            <ThemedText type="smallBold" style={styles.weight}>
              {formatWeight(Math.round(weight * 10) / 10, unit)}
            </ThemedText>
          </View>
        );
      })}
    </View>
  );
}

export function OneRmCalculator({ initialUnit }: { initialUnit: WeightUnit }) {
  const [unit, setUnit] = useState(initialUnit);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const oneRm = estimateOneRm(toKg(Number(weight) || 0, unit), Number(reps) || 0);

  return (
    <View style={styles.wrapper}>
      <Segmented
        options={[
          { value: 'kg', label: 'kg' },
          { value: 'lb', label: 'lb' },
        ]}
        value={unit}
        onChange={setUnit}
      />
      <View style={styles.inputs}>
        <View style={styles.input}>
          <TextField
            label={`든 무게 (${unit})`}
            value={weight}
            onChangeText={(text) => setWeight(cleanField('weight', 'weight', text))}
            inputMode="decimal"
            placeholder="80"
          />
        </View>
        <View style={styles.input}>
          <TextField
            label="횟수"
            value={reps}
            onChangeText={(text) => setReps(cleanField('reps', 'weight', text))}
            inputMode="numeric"
            placeholder="8"
          />
        </View>
      </View>
      {oneRm === null ? (
        <ThemedText type="small" themeColor="textSecondary">
          무게와 횟수({ONE_RM_MAX_REPS}회까지)를 적으면 한 번에 들 수 있는 가장 무거운 무게를 어림해
          드려요.
        </ThemedText>
      ) : (
        <>
          <ThemedText style={styles.result}>1RM 약 {formatWeight(Math.round(oneRm * 10) / 10, unit)}</ThemedText>
          <RmTable oneRm={oneRm} unit={unit} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            Epley 공식(무게 × (1 + 횟수 ÷ 30))으로 어림한 값이에요. 실제로 도전할 때는 옆에서 봐 줄
            사람과 함께 하세요.
          </ThemedText>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.three,
  },
  inputs: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
    minWidth: 0,
  },
  result: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    textAlign: 'center',
  },
  table: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  cell: {
    flexGrow: 1,
    flexBasis: '30%',
    paddingVertical: 7,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  weight: {
    fontVariant: ['tabular-nums'],
  },
});
