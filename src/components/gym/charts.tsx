import { Table2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PointerEvent,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { chartRatio, chartScale } from '@/lib/chart-scale';
import { parseISODate } from '@/lib/dates';

import { IconButton } from './common';

/** 헬스 화면들이 함께 쓰는 그래프: 선 그래프, 막대그래프, 가로 막대 목록 */

/** 그래프의 색. 밝은 화면과 어두운 화면에서 모두 잘 보이는지 검사한 파랑이다. */
export function useChartColor(): string {
  return useColorScheme() === 'dark' ? '#338ced' : '#257de0';
}

export type ChartPoint = {
  key: string;
  /** 그래프 아래에 적는 짧은 이름. 예: "12.25" */
  label: string;
  /** 고른 점과 표에 보여 줄 자세한 이름. 예: "12월 25일" */
  name: string;
  value: number;
};

export type DatedPoint = ChartPoint & { date: string };

// ───────────────────────── 그래프 카드 ─────────────────────────

/** 그래프와 같은 내용을 표로도 볼 수 있는 카드 */
export function ChartCard({
  title,
  points,
  format,
  emptyText,
  controls,
  footer,
  children,
}: {
  title: string;
  points: readonly ChartPoint[];
  format: (value: number) => string;
  /** 그릴 것이 없을 때 대신 보여 줄 글. 넘기면 그래프를 그리지 않는다 */
  emptyText?: string | null;
  /** 제목 아래에 놓을 단추들 */
  controls?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card>
      <View style={styles.titleRow}>
        <ThemedText type="smallBold" style={styles.title}>
          {title}
        </ThemedText>
        {emptyText ? null : (
          <IconButton
            icon={Table2}
            label={asTable ? '그래프로 보기' : '표로 보기'}
            plain={!asTable}
            onPress={() => setAsTable(!asTable)}
          />
        )}
      </View>
      {controls}
      {emptyText ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
          {emptyText}
        </ThemedText>
      ) : asTable ? (
        <View>
          {[...points].reverse().map((point) => (
            <View key={point.key} style={styles.tableRow}>
              <ThemedText type="small" themeColor="textSecondary">
                {point.name}
              </ThemedText>
              <ThemedText type="smallBold" style={styles.tabular}>
                {format(point.value)}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : (
        children
      )}
      {footer}
    </Card>
  );
}

/** 고른 점의 값을 그래프 위에 크게 보여 준다. */
function Readout({ point, format }: { point: ChartPoint; format: (value: number) => string }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.readout}>
      <ThemedText style={styles.readoutValue}>{format(point.value)}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        {point.name}
      </ThemedText>
    </View>
  );
}

// ───────────────────────── 선 그래프 ─────────────────────────

const LINE_HEIGHT = 150;
const PADDING = 10;

/** 날짜에 따라 변하는 값 하나. 누르거나 끌면 그날의 값을 보여 준다. */
export function LineChart({
  points,
  format,
  formatTick,
}: {
  /** 오래된 것부터. 한 개 이상 */
  points: readonly DatedPoint[];
  format: (value: number) => string;
  /** 눈금에 적을 글. 단위를 빼서 짧게 쓴다 */
  formatTick: (value: number) => string;
}) {
  const theme = useTheme();
  const color = useChartColor();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);

  const values = points.map((point) => point.value);
  const scale = chartScale(Math.min(...values), Math.max(...values));
  const first = parseISODate(points[0].date).getTime();
  const span = parseISODate(points[points.length - 1].date).getTime() - first;
  const spots = points.map((point) => ({
    point,
    x:
      PADDING +
      (span > 0 ? (parseISODate(point.date).getTime() - first) / span : 0.5) *
        Math.max(0, width - PADDING * 2),
    y: PADDING + (1 - chartRatio(scale, point.value)) * (LINE_HEIGHT - PADDING * 2),
  }));
  const last = spots[spots.length - 1];
  const current = spots.find((spot) => spot.point.key === picked) ?? last;
  const line = spots.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');

  function pick(x: number) {
    let nearest = spots[0];
    for (const spot of spots) {
      if (Math.abs(spot.x - x) <= Math.abs(nearest.x - x)) nearest = spot;
    }
    setPicked(nearest.point.key);
  }

  return (
    <View style={styles.chart}>
      <Readout point={current.point} format={format} />
      <View style={styles.plotRow}>
        <View style={styles.ticks}>
          {[...scale.ticks].reverse().map((tick) => (
            <ThemedText
              key={tick}
              type="small"
              themeColor="textSecondary"
              numberOfLines={1}
              style={[
                styles.tick,
                { top: PADDING + (1 - chartRatio(scale, tick)) * (LINE_HEIGHT - PADDING * 2) - 7 },
              ]}>
              {formatTick(tick)}
            </ThemedText>
          ))}
        </View>
        <View
          accessibilityRole="image"
          accessibilityLabel={`${points[0].name} ${format(points[0].value)}에서 ${last.point.name} ${format(last.point.value)}까지의 그래프`}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(event) => pick(event.nativeEvent.locationX)}
          onResponderMove={(event) => pick(event.nativeEvent.locationX)}
          {...hoverProps(() => setPicked(null), pick)}
          style={styles.plot}>
          {width > 0 ? (
            <Svg width={width} height={LINE_HEIGHT} pointerEvents="none">
              {scale.ticks.map((tick) => {
                const y = PADDING + (1 - chartRatio(scale, tick)) * (LINE_HEIGHT - PADDING * 2);
                return (
                  <Line key={tick} x1={0} x2={width} y1={y} y2={y} stroke={theme.border} strokeWidth={1} />
                );
              })}
              {spots.length > 1 ? (
                <>
                  <Path
                    d={`${line} L${last.x} ${LINE_HEIGHT - PADDING} L${spots[0].x} ${LINE_HEIGHT - PADDING} Z`}
                    fill={color}
                    fillOpacity={0.1}
                  />
                  <Path
                    d={line}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </>
              ) : null}
              <Line
                x1={current.x}
                x2={current.x}
                y1={PADDING}
                y2={LINE_HEIGHT - PADDING}
                stroke={theme.textSecondary}
                strokeWidth={1}
                strokeOpacity={picked ? 0.7 : 0}
              />
              <Circle
                cx={current.x}
                cy={current.y}
                r={5}
                fill={color}
                stroke={theme.background}
                strokeWidth={2}
              />
            </Svg>
          ) : null}
        </View>
      </View>
      <View style={styles.xLabels}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.xLabel}>
          {points[0].label}
        </ThemedText>
        {points.length > 1 ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.xLabel}>
            {last.point.label}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

/**
 * 컴퓨터에서는 누르지 않고 마우스를 올리기만 해도 값을 보여 주고, 마우스를 치우면 마지막 값으로 돌아간다.
 * 손가락으로 고른 값은 손을 떼도 그대로 둔다.
 */
function hoverProps(leave: () => void, pick?: (x: number) => void) {
  if (Platform.OS !== 'web') return null;
  return {
    onPointerMove: pick && ((event: PointerEvent) => pick(event.nativeEvent.offsetX)),
    onPointerLeave: (event: PointerEvent) => {
      if (event.nativeEvent.pointerType === 'mouse') leave();
    },
  };
}

// ───────────────────────── 막대그래프 ─────────────────────────

const BAR_HEIGHT = 120;

/** 주마다의 합계처럼 칸이 정해진 값. 막대를 누르면 그 값을 보여 준다. */
export function ColumnChart({
  points,
  format,
  formatTick,
  goal,
}: {
  points: readonly ChartPoint[];
  format: (value: number) => string;
  formatTick: (value: number) => string;
  /** 목표 선. 예: 주 3회 */
  goal?: { value: number; label: string };
}) {
  const theme = useTheme();
  const color = useChartColor();
  const [picked, setPicked] = useState<string | null>(null);
  const scale = chartScale(0, Math.max(...points.map((point) => point.value), goal?.value ?? 0, 1));
  const current = points.find((point) => point.key === picked) ?? points[points.length - 1];
  // 좁은 화면에서 글자가 겹치지 않도록 날짜는 몇 개씩 건너뛰어 적는다. 마지막 막대에는 꼭 적는다.
  const every = Math.max(1, Math.ceil(points.length / 6));

  return (
    <View style={styles.chart}>
      <Readout point={current} format={format} />
      <View style={styles.plotRow}>
        <View style={[styles.ticks, styles.barTicks]}>
          {scale.ticks.map((tick) => (
            <ThemedText
              key={tick}
              type="small"
              themeColor="textSecondary"
              numberOfLines={1}
              style={[styles.tick, { bottom: chartRatio(scale, tick) * BAR_HEIGHT - 7 }]}>
              {formatTick(tick)}
            </ThemedText>
          ))}
        </View>
        <View {...hoverProps(() => setPicked(null))} style={styles.bars}>
          {scale.ticks.map((tick) => (
            <View
              key={tick}
              style={[
                styles.gridLine,
                {
                  bottom: chartRatio(scale, tick) * BAR_HEIGHT,
                  backgroundColor: theme.border,
                },
              ]}
            />
          ))}
          {points.map((point) => (
            <Pressable
              key={point.key}
              accessibilityRole="button"
              accessibilityLabel={`${point.name} ${format(point.value)}`}
              onPress={() => setPicked(point.key)}
              onHoverIn={() => setPicked(point.key)}
              style={styles.barSlot}>
              <View
                style={[
                  styles.bar,
                  {
                    height: chartRatio(scale, point.value) * BAR_HEIGHT,
                    backgroundColor: color,
                    opacity: point.key === current.key ? 1 : 0.45,
                  },
                ]}
              />
            </Pressable>
          ))}
          {goal ? (
            <View
              pointerEvents="none"
              style={[
                styles.goalLine,
                {
                  bottom: chartRatio(scale, goal.value) * BAR_HEIGHT,
                  borderColor: theme.textSecondary,
                },
              ]}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.goalLabel}>
                {goal.label}
              </ThemedText>
            </View>
          ) : null}
        </View>
      </View>
      <View style={styles.barLabels}>
        {points.map((point, index) => (
          <View key={point.key} style={styles.barLabelSlot}>
            {(points.length - 1 - index) % every === 0 ? (
              <ThemedText
                type="small"
                themeColor={point.key === current.key ? 'text' : 'textSecondary'}
                style={styles.barLabel}>
                {point.label}
              </ThemedText>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

// ───────────────────────── 가로 막대 목록 ─────────────────────────

/** 이름마다 값 하나씩 견주어 보는 목록. 예: 부위별 세트 수 */
export function MeterList({
  rows,
  max,
  range,
}: {
  rows: readonly { key: string; label: string; value: number; text: string }[];
  /** 막대가 가득 차는 값 */
  max: number;
  /** 알맞은 범위. 막대 뒤에 옅은 띠로 보여 준다 */
  range?: { from: number; to: number };
}) {
  const theme = useTheme();
  const color = useChartColor();
  const percent = (value: number) => `${Math.min(100, (value / max) * 100)}%` as const;
  return (
    <View style={styles.meters}>
      {rows.map((row) => (
        <View key={row.key} style={styles.meterRow}>
          <ThemedText type="small" style={styles.meterLabel}>
            {row.label}
          </ThemedText>
          <View style={[styles.meterTrack, { backgroundColor: theme.backgroundSelected }]}>
            {range ? (
              <View
                style={[
                  styles.meterRange,
                  {
                    left: percent(range.from),
                    right: `${100 - Math.min(100, (range.to / max) * 100)}%`,
                    backgroundColor: color,
                  },
                ]}
              />
            ) : null}
            <View
              style={[styles.meterFill, { width: percent(row.value), backgroundColor: color }]}
            />
          </View>
          <ThemedText type="smallBold" style={styles.meterValue}>
            {row.text}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 34,
  },
  title: {
    flex: 1,
  },
  empty: {
    paddingVertical: Spacing.two,
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingVertical: 5,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  chart: {
    gap: 6,
  },
  readout: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.two,
    marginBottom: 4,
  },
  readoutValue: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  plotRow: {
    flexDirection: 'row',
  },
  ticks: {
    width: 38,
    height: LINE_HEIGHT,
  },
  barTicks: {
    height: BAR_HEIGHT,
  },
  tick: {
    position: 'absolute',
    left: 0,
    right: 6,
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  plot: {
    flex: 1,
    height: LINE_HEIGHT,
  },
  xLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 38,
  },
  xLabel: {
    fontSize: 10,
    lineHeight: 14,
  },
  bars: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
  },
  barSlot: {
    flex: 1,
    height: BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 1,
  },
  bar: {
    width: '78%',
    maxWidth: 24,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  goalLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
  },
  goalLabel: {
    position: 'absolute',
    right: 0,
    bottom: 3,
    fontSize: 10,
    lineHeight: 13,
  },
  barLabels: {
    flexDirection: 'row',
    paddingLeft: 38,
  },
  barLabelSlot: {
    flex: 1,
    height: 14,
    alignItems: 'center',
  },
  barLabel: {
    position: 'absolute',
    width: 44,
    fontSize: 10,
    lineHeight: 14,
    textAlign: 'center',
  },
  meters: {
    gap: 10,
  },
  meterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  meterLabel: {
    width: 46,
    fontSize: 13,
  },
  meterTrack: {
    flex: 1,
    height: 10,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  meterRange: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    opacity: 0.2,
  },
  meterFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  meterValue: {
    width: 58,
    fontSize: 13,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
