import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { G, Path, type PathProps } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { numberText } from '@/lib/gym';
import { MUSCLE_LABELS, type Muscle } from '@/lib/gym-exercises';

import {
  BACK_SHAPES,
  BODY_HEIGHT,
  BODY_OUTLINE,
  BODY_WIDTH,
  FRONT_SHAPES,
  type BodyShape,
} from './body-shapes';

/** 많을수록 진해지는(어두운 화면에서는 밝아지는) 파랑 네 단계 */
const LEVEL_COLORS = {
  light: ['#84b9f3', '#519ced', '#2370cd', '#0f4a96'],
  dark: ['#1757ac', '#257de0', '#6aabf1', '#b6d5f8'],
} as const;

/** 위의 색을 바탕으로 깔았을 때 잘 읽히는 글자 색 */
const LEVEL_INKS = {
  light: ['#0B0B0B', '#0B0B0B', '#FFFFFF', '#FFFFFF'],
  dark: ['#FFFFFF', '#FFFFFF', '#0B0B0B', '#0B0B0B'],
} as const;

/** 네 단계의 바탕색과 글자 색 */
export function useLevelColors() {
  const scheme = useColorScheme();
  return { fills: LEVEL_COLORS[scheme], inks: LEVEL_INKS[scheme] };
}

const FIGURE_HEIGHT = 250;

/** 단계가 바뀌는 세트 수. 앞에서부터 1단계, 2단계, 3단계, 4단계가 시작하는 값 */
const SCALES = {
  /** 운동 한 번 */
  session: { starts: [0, 3, 6, 10], labels: ['1~2', '3~5', '6~9', '10+'], unit: '세트' },
  /** 한 주 평균 */
  week: { starts: [0, 5, 10, 20], labels: ['1~4', '5~9', '10~19', '20+'], unit: '세트/주' },
} as const;

/** 그림을 눌렀을 때 할 일. 웹의 svg 태그는 onPress 를 몰라서 오류를 찍기 때문에 따로 준다. */
function onTap(tap: () => void): PathProps {
  return Platform.OS === 'web' ? ({ onPointerUp: tap } as PathProps) : { onPress: tap };
}

/** 앞모습과 뒷모습. 근육마다 칠할 색을 정해 주면 그대로 그린다. */
function BodyFigures({
  label,
  colorOf,
  picked = null,
  onPick,
}: {
  /** 화면 낭독기가 읽어 줄 글 */
  label: string;
  /** null 이면 칠하지 않는다 */
  colorOf: (muscle: Muscle) => string | null;
  picked?: Muscle | null;
  onPick?: (muscle: Muscle) => void;
}) {
  const theme = useTheme();
  const figure = (shapes: readonly BodyShape[], name: string) => (
    <View style={styles.figure}>
      <Svg width="100%" height={FIGURE_HEIGHT} viewBox={`0 0 ${BODY_WIDTH} ${BODY_HEIGHT}`}>
        {[undefined, `translate(${BODY_WIDTH} 0) scale(-1 1)`].map((transform, side) => (
          <G key={side} transform={transform}>
            <Path d={BODY_OUTLINE} fill={theme.backgroundSelected} />
            {shapes.map(({ muscle, d }, index) => (
              <Path
                key={index}
                d={d}
                fill={colorOf(muscle) ?? theme.border}
                stroke={picked === muscle ? theme.text : 'none'}
                strokeWidth={picked === muscle ? 1.2 : 0}
                {...(onPick ? onTap(() => onPick(muscle)) : null)}
              />
            ))}
          </G>
        ))}
      </Svg>
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        {name}
      </ThemedText>
    </View>
  );
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.figures}>
      {figure(FRONT_SHAPES, '앞')}
      {figure(BACK_SHAPES, '뒤')}
    </View>
  );
}

function Legend({ items, note }: { items: readonly { color: string; label: string }[]; note?: string }) {
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.swatch, { backgroundColor: item.color }]} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {item.label}
          </ThemedText>
        </View>
      ))}
      {note ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {note}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** 어느 근육을 얼마나 썼는지 색으로 보여 준다. 근육을 누르면 세트 수가 나온다. */
export function BodyMap({
  sets,
  scale,
}: {
  sets: ReadonlyMap<Muscle, number>;
  scale: keyof typeof SCALES;
}) {
  const { fills: colors } = useLevelColors();
  const [picked, setPicked] = useState<Muscle | null>(null);
  const { starts, labels, unit } = SCALES[scale];

  function colorOf(muscle: Muscle): string | null {
    const count = sets.get(muscle) ?? 0;
    if (count <= 0) return null;
    return colors[starts.findLastIndex((start) => count >= start)];
  }

  const top = [...sets]
    .filter(([muscle]) => muscle !== 'cardio' && muscle !== 'full')
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([muscle, count]) => `${MUSCLE_LABELS[muscle]} ${numberText(count, 1)}`)
    .join(' · ');

  return (
    <View style={styles.root}>
      <BodyFigures
        label={`쓴 근육: ${top || '없음'}`}
        colorOf={colorOf}
        picked={picked}
        onPick={(muscle) => setPicked(picked === muscle ? null : muscle)}
      />
      <ThemedText type="smallBold" style={styles.center}>
        {picked
          ? `${MUSCLE_LABELS[picked]} ${numberText(sets.get(picked) ?? 0, 1)}${unit}`
          : top || '아직 쓴 근육이 없어요'}
      </ThemedText>
      <Legend
        items={labels.map((label, index) => ({ color: colors[index], label }))}
        note={unit}
      />
    </View>
  );
}

/** 종목이 주로 쓰는 근육과 함께 쓰는 근육을 보여 준다. */
export function MuscleGuide({ main, secondary }: { main: Muscle; secondary: readonly Muscle[] }) {
  const { fills: colors } = useLevelColors();
  const strong = colors[2];
  const soft = colors[0];
  const names = secondary.map((muscle) => MUSCLE_LABELS[muscle]).join(', ');
  return (
    <View style={styles.root}>
      <BodyFigures
        label={`주로 쓰는 근육 ${MUSCLE_LABELS[main]}${names ? `, 함께 쓰는 근육 ${names}` : ''}`}
        colorOf={(muscle) => (muscle === main ? strong : secondary.includes(muscle) ? soft : null)}
      />
      <Legend
        items={[
          { color: strong, label: `주로 ${MUSCLE_LABELS[main]}` },
          ...(names ? [{ color: soft, label: `함께 ${names}` }] : []),
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.two,
  },
  figures: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  figure: {
    width: 122,
    alignItems: 'center',
  },
  caption: {
    fontSize: 11,
    lineHeight: 15,
  },
  center: {
    textAlign: 'center',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
});
