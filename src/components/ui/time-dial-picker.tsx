import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useTheme } from '@/hooks/use-theme';
import type { ClockFormat } from '@/lib/clock-format';

const ITEM_HEIGHT = 40;
const VISIBLE_ROWS = 5;
const PICKER_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS;
const PADDING_VERTICAL = ITEM_HEIGHT * 2;

type Period = 'am' | 'pm';

type WheelItem<T> = {
  value: T;
  label: string;
};

type RenderedWheelItem<T> = {
  key: string;
  item: WheelItem<T>;
  baseIdx: number;
  absIdx: number;
};

const PERIOD_ITEMS: readonly WheelItem<Period>[] = [
  { value: 'am', label: '오전' },
  { value: 'pm', label: '오후' },
];

/**
 * 12시간제 시 목록: 12부터 11 순서로 두어 11 ↔ 12 경계가 정확히 오전/오후 전환 지점이 되게 한다.
 */
const HOUR_12_ITEMS: readonly WheelItem<number>[] = [
  12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
].map((h) => ({ value: h, label: String(h) }));

const HOUR_24_ITEMS: readonly WheelItem<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h).padStart(2, '0'),
}));

const DURATION_HOUR_ITEMS: readonly WheelItem<number>[] = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: String(h),
}));

const MINUTE_ITEMS: readonly WheelItem<number>[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m).padStart(2, '0'),
}));

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function splitHour24(hour24: number): { period: Period; hour12: number } {
  const safe = mod(hour24, 24);
  const period: Period = safe < 12 ? 'am' : 'pm';
  const hour12 = safe % 12 === 0 ? 12 : safe % 12;
  return { period, hour12 };
}

function toHour24(period: Period, hour12: number): number {
  if (period === 'am') return hour12 === 12 ? 0 : hour12;
  return hour12 === 12 ? 12 : hour12 + 12;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getWheelItemLayout(_: unknown, index: number) {
  return {
    length: ITEM_HEIGHT,
    offset: ITEM_HEIGHT * index,
    index,
  };
}

type TimeDialPickerProps = {
  /** 0 ~ 23 */
  hour: number;
  /** 0 ~ 59 */
  minute: number;
  onChange: (hour: number, minute: number) => void;
  /** 생략하면 앱 전역 12/24시간 설정을 따른다. */
  clockFormat?: ClockFormat;
  /** 'clock'(시각, 기본값) | 'duration'(소요 시간: 시간 · 분) */
  mode?: 'clock' | 'duration';
};

/**
 * 다이얼(휠)을 위아래로 무한히 굴려 시·분(1분 단위)을 고르는 시간 선택기.
 * - FlatList 가상화 + 행/컬럼 메모이제이션으로 열림·스크롤 지연을 최소화한다.
 * - 시·분 휠이 끝없이 순환하며, 분이 59→00 또는 00→59 경계를 넘으면 시도 자동으로 증감한다.
 * - 12시간제에서는 11↔12 경계를 넘을 때 오전/오후도 자동으로 전환된다.
 * - mode='duration' 일 때는 소요 시간(0~23시간 · 00~59분)을 선택한다.
 */
export function TimeDialPicker({
  hour,
  minute,
  onChange,
  clockFormat,
  mode = 'clock',
}: TimeDialPickerProps) {
  const theme = useTheme();
  const { format: globalFormat } = useClockFormat();
  const effectiveFormat = clockFormat ?? globalFormat;
  const isDuration = mode === 'duration';
  const is12Hour = !isDuration && effectiveFormat === '12h';

  const normalizedHour = mod(hour, 24);
  const normalizedMinute = mod(minute, 60);
  const latestHourRef = useRef(normalizedHour);
  const latestMinuteRef = useRef(normalizedMinute);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    latestHourRef.current = normalizedHour;
    latestMinuteRef.current = normalizedMinute;
  }, [normalizedHour, normalizedMinute]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const { period, hour12 } = splitHour24(normalizedHour);

  const emit = useCallback((nextHour: number, nextMinute: number) => {
    const h = mod(nextHour, 24);
    const m = mod(nextMinute, 60);
    latestHourRef.current = h;
    latestMinuteRef.current = m;
    onChangeRef.current(h, m);
  }, []);

  const handlePeriodChange = useCallback(
    (nextPeriod: Period) => {
      const { hour12: curHour12 } = splitHour24(latestHourRef.current);
      emit(toHour24(nextPeriod, curHour12), latestMinuteRef.current);
    },
    [emit],
  );

  const handleHour12Change = useCallback(
    (nextHour12: number, cycleDelta: number) => {
      const { period: curPeriod } = splitHour24(latestHourRef.current);
      const flipped = Math.abs(cycleDelta) % 2 === 1;
      const nextPeriod: Period = flipped
        ? curPeriod === 'am'
          ? 'pm'
          : 'am'
        : curPeriod;
      emit(toHour24(nextPeriod, nextHour12), latestMinuteRef.current);
    },
    [emit],
  );

  const handleHour24Change = useCallback(
    (nextHour24: number) => {
      emit(nextHour24, latestMinuteRef.current);
    },
    [emit],
  );

  const handleMinuteChange = useCallback(
    (nextMinute: number, cycleDelta: number) => {
      const nextHour =
        cycleDelta !== 0
          ? isDuration
            ? clamp(latestHourRef.current + cycleDelta, 0, 23)
            : mod(latestHourRef.current + cycleDelta, 24)
          : latestHourRef.current;
      emit(nextHour, nextMinute);
    },
    [emit, isDuration],
  );

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.background, borderColor: theme.border },
      ]}>
      <View style={styles.wheelRow}>
        {/* 가운데 선택 영역 강조 밴드 */}
        <View
          pointerEvents="none"
          style={[
            styles.selectionBand,
            {
              backgroundColor: theme.tintSoft,
              borderColor: theme.border,
            },
          ]}
        />

        {isDuration ? (
          <View style={styles.durationRow}>
            <View style={styles.durationPair}>
              <WheelColumn
                key="duration-hour"
                items={DURATION_HOUR_ITEMS}
                value={normalizedHour}
                loop
                loopCycles={5}
                onStep={handleHour24Change}
                accessibilityLabel="시간 선택"
                textColor={theme.text}
                secondaryColor={theme.textSecondary}
                style={styles.durationColumn}
              />
              <View pointerEvents="none" style={styles.unitWrap}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.unitText}>
                  시간
                </ThemedText>
              </View>
            </View>
            <View style={styles.durationPair}>
              <WheelColumn
                key="duration-minute"
                items={MINUTE_ITEMS}
                value={normalizedMinute}
                loop
                loopCycles={5}
                onStep={handleMinuteChange}
                accessibilityLabel="분 선택"
                textColor={theme.text}
                secondaryColor={theme.textSecondary}
                style={styles.durationColumn}
              />
              <View pointerEvents="none" style={styles.unitWrap}>
                <ThemedText type="smallBold" themeColor="textSecondary" style={styles.unitText}>
                  분
                </ThemedText>
              </View>
            </View>
          </View>
        ) : (
          <>
            {is12Hour ? (
              <WheelColumn
                key="period"
                items={PERIOD_ITEMS}
                value={period}
                onStep={handlePeriodChange}
                accessibilityLabel="오전 오후 선택"
                textColor={theme.text}
                secondaryColor={theme.textSecondary}
                style={styles.periodColumn}
              />
            ) : null}

            {is12Hour ? (
              <WheelColumn
                key="hour-12"
                items={HOUR_12_ITEMS}
                value={hour12}
                loop
                loopCycles={7}
                onStep={handleHour12Change}
                accessibilityLabel="시 선택"
                textColor={theme.text}
                secondaryColor={theme.textSecondary}
                style={styles.numberColumn}
              />
            ) : (
              <WheelColumn
                key="hour-24"
                items={HOUR_24_ITEMS}
                value={normalizedHour}
                loop
                loopCycles={5}
                onStep={handleHour24Change}
                accessibilityLabel="시 선택"
                textColor={theme.text}
                secondaryColor={theme.textSecondary}
                style={styles.numberColumn}
              />
            )}

            <View pointerEvents="none" style={styles.colonWrap}>
              <ThemedText type="default" style={styles.colon}>
                :
              </ThemedText>
            </View>

            <WheelColumn
              key="minute"
              items={MINUTE_ITEMS}
              value={normalizedMinute}
              loop
              loopCycles={5}
              onStep={handleMinuteChange}
              accessibilityLabel="분 선택"
              textColor={theme.text}
              secondaryColor={theme.textSecondary}
              style={styles.numberColumn}
            />
          </>
        )}
      </View>
    </View>
  );
}

const WheelRow = memo(function WheelRow({
  absIdx,
  label,
  distanceBucket,
  textColor,
  secondaryColor,
  onPress,
}: {
  absIdx: number;
  label: string;
  distanceBucket: 0 | 1 | 2;
  textColor: string;
  secondaryColor: string;
  onPress: (absIdx: number) => void;
}) {
  const isSelected = distanceBucket === 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      onPress={() => onPress(absIdx)}
      style={styles.item}>
      <Text
        style={[
          styles.itemText,
          distanceBucket === 0
            ? styles.itemTextSelected
            : distanceBucket === 1
              ? styles.itemTextNear
              : styles.itemTextFar,
          { color: isSelected ? textColor : secondaryColor },
        ]}>
        {label}
      </Text>
    </Pressable>
  );
});

type WheelColumnProps<T extends string | number> = {
  items: readonly WheelItem<T>[];
  value: T;
  loop?: boolean;
  loopCycles?: number;
  onStep: (value: T, cycleDelta: number) => void;
  accessibilityLabel: string;
  textColor: string;
  secondaryColor: string;
  style?: StyleProp<ViewStyle>;
};

function WheelColumnInner<T extends string | number>({
  items,
  value,
  loop = false,
  loopCycles = 1,
  onStep,
  accessibilityLabel,
  textColor,
  secondaryColor,
  style,
}: WheelColumnProps<T>) {
  const listRef = useRef<FlatList<RenderedWheelItem<T>>>(null);

  const baseLen = items.length;
  const cycles = loop ? Math.max(3, loopCycles) : 1;
  const midCycle = loop ? Math.floor(cycles / 2) : 0;
  const totalLen = baseLen * cycles;

  const selectedBaseIdx = Math.max(
    0,
    items.findIndex((item) => item.value === value),
  );
  const initialAbsIdx = midCycle * baseLen + selectedBaseIdx;

  const activeAbsIdxRef = useRef(initialAbsIdx);
  const didMountRef = useRef(false);
  const isDraggingRef = useRef(false);
  const isMomentumRef = useRef(false);
  const isRecenteringRef = useRef(false);
  const isProgrammaticRef = useRef(false);
  const isWebScrollingRef = useRef(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recenterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const webScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onStepRef = useRef(onStep);

  useEffect(() => {
    onStepRef.current = onStep;
  }, [onStep]);

  const renderedItems = useMemo<RenderedWheelItem<T>[]>(() => {
    const arr: RenderedWheelItem<T>[] = [];
    for (let c = 0; c < cycles; c += 1) {
      for (let i = 0; i < baseLen; i += 1) {
        const absIdx = c * baseLen + i;
        arr.push({
          key: `${absIdx}-${String(items[i].value)}`,
          item: items[i],
          baseIdx: i,
          absIdx,
        });
      }
    }
    return arr;
  }, [items, baseLen, cycles]);

  const clearSettleTimer = useCallback(() => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  }, []);

  const clearRecenterTimer = useCallback(() => {
    if (recenterTimerRef.current) {
      clearTimeout(recenterTimerRef.current);
      recenterTimerRef.current = null;
    }
  }, []);

  const clearProgrammaticWindow = useCallback(() => {
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
    isProgrammaticRef.current = false;
  }, []);

  const startProgrammaticWindow = useCallback((ms: number) => {
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
    }
    isProgrammaticRef.current = true;
    programmaticTimerRef.current = setTimeout(() => {
      isProgrammaticRef.current = false;
      programmaticTimerRef.current = null;
    }, ms);
  }, []);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      if (recenterTimerRef.current) clearTimeout(recenterTimerRef.current);
      if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current);
      if (webScrollTimerRef.current) clearTimeout(webScrollTimerRef.current);
    };
  }, []);

  /**
   * 외부 요인(예: 분이 59→00으로 넘어가 시가 바뀜)으로 value prop 이 변경되었을 때만
   * 가장 가까운 순환 경로로 부드럽게 이동한다. 사용자가 직접 굴리는 중에는 절대 개입하지 않는다.
   */
  useEffect(() => {
    if (!didMountRef.current) return;
    if (isDraggingRef.current || isMomentumRef.current || isWebScrollingRef.current) {
      return;
    }

    const curAbs = activeAbsIdxRef.current;
    const curBase = mod(curAbs, baseLen);
    if (curBase === selectedBaseIdx) return;

    let delta = selectedBaseIdx - curBase;
    if (loop) {
      if (delta > baseLen / 2) delta -= baseLen;
      else if (delta < -baseLen / 2) delta += baseLen;
    }

    let targetAbs = curAbs + delta;
    if (targetAbs < 0 || targetAbs >= totalLen) {
      targetAbs = midCycle * baseLen + selectedBaseIdx;
    }

    activeAbsIdxRef.current = targetAbs;
    if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current);
    isProgrammaticRef.current = true;
    programmaticTimerRef.current = setTimeout(() => {
      isProgrammaticRef.current = false;
      programmaticTimerRef.current = null;
    }, 320);
    listRef.current?.scrollToOffset({
      offset: targetAbs * ITEM_HEIGHT,
      animated: true,
    });
  }, [selectedBaseIdx, baseLen, loop, midCycle, totalLen]);

  const commitAbsIndex = useCallback(
    (absIdx: number) => {
      const clamped = clamp(absIdx, 0, totalLen - 1);
      const prevAbs = activeAbsIdxRef.current;
      if (clamped === prevAbs) return clamped;

      const cycleDelta = loop
        ? Math.floor(clamped / baseLen) - Math.floor(prevAbs / baseLen)
        : 0;
      activeAbsIdxRef.current = clamped;
      const nextItem = items[mod(clamped, baseLen)];
      if (nextItem) {
        onStepRef.current(nextItem.value, cycleDelta);
      }
      return clamped;
    },
    [baseLen, items, loop, totalLen],
  );

  const recenterIfNeeded = useCallback(
    (absIdx: number) => {
      if (!loop) return;
      const baseIdx = mod(absIdx, baseLen);
      const centeredAbs = midCycle * baseLen + baseIdx;
      if (centeredAbs === absIdx) return;

      activeAbsIdxRef.current = centeredAbs;
      isRecenteringRef.current = true;
      listRef.current?.scrollToOffset({
        offset: centeredAbs * ITEM_HEIGHT,
        animated: false,
      });
      clearRecenterTimer();
      recenterTimerRef.current = setTimeout(() => {
        isRecenteringRef.current = false;
      }, 48);
    },
    [baseLen, clearRecenterTimer, loop, midCycle],
  );

  const finishScrollAt = useCallback(
    (offsetY: number) => {
      clearSettleTimer();
      isDraggingRef.current = false;
      isMomentumRef.current = false;
      if (isRecenteringRef.current) return;

      const absIdx = clamp(Math.round(offsetY / ITEM_HEIGHT), 0, totalLen - 1);
      if (!isProgrammaticRef.current) {
        commitAbsIndex(absIdx);
      }

      const centeredAbs = loop ? midCycle * baseLen + mod(absIdx, baseLen) : absIdx;
      if (loop && centeredAbs !== absIdx) {
        recenterIfNeeded(absIdx);
      } else if (Math.abs(offsetY - absIdx * ITEM_HEIGHT) > 1) {
        startProgrammaticWindow(240);
        listRef.current?.scrollToOffset({ offset: absIdx * ITEM_HEIGHT, animated: true });
      }
    },
    [
      baseLen,
      clearSettleTimer,
      commitAbsIndex,
      loop,
      midCycle,
      recenterIfNeeded,
      startProgrammaticWindow,
      totalLen,
    ],
  );

  const handleLayout = useCallback(() => {
    if (didMountRef.current) return;
    didMountRef.current = true;
    if (Platform.OS === 'web') {
      const targetAbs = activeAbsIdxRef.current;
      isRecenteringRef.current = true;
      listRef.current?.scrollToOffset({
        offset: targetAbs * ITEM_HEIGHT,
        animated: false,
      });
      clearRecenterTimer();
      recenterTimerRef.current = setTimeout(() => {
        isRecenteringRef.current = false;
      }, 48);
    }
  }, [clearRecenterTimer]);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (isRecenteringRef.current) return;
      const offsetY = e.nativeEvent.contentOffset.y;
      const absIdx = clamp(Math.round(offsetY / ITEM_HEIGHT), 0, totalLen - 1);

      if (isProgrammaticRef.current && !isDraggingRef.current) {
        return;
      }

      commitAbsIndex(absIdx);

      if (Platform.OS === 'web') {
        isWebScrollingRef.current = true;
        if (webScrollTimerRef.current) clearTimeout(webScrollTimerRef.current);
        webScrollTimerRef.current = setTimeout(() => {
          isWebScrollingRef.current = false;
          webScrollTimerRef.current = null;
        }, 160);

        clearSettleTimer();
        settleTimerRef.current = setTimeout(() => {
          finishScrollAt(offsetY);
        }, 130);
      }
    },
    [clearSettleTimer, commitAbsIndex, finishScrollAt, totalLen],
  );

  const handlePressItem = useCallback(
    (targetAbsIdx: number) => {
      clearSettleTimer();
      isDraggingRef.current = false;
      isMomentumRef.current = false;
      commitAbsIndex(targetAbsIdx);
      startProgrammaticWindow(320);
      listRef.current?.scrollToOffset({
        offset: targetAbsIdx * ITEM_HEIGHT,
        animated: true,
      });
      if (loop) {
        settleTimerRef.current = setTimeout(() => {
          if (!isDraggingRef.current && !isMomentumRef.current) {
            recenterIfNeeded(activeAbsIdxRef.current);
          }
        }, 340);
      }
    },
    [clearSettleTimer, commitAbsIndex, loop, recenterIfNeeded, startProgrammaticWindow],
  );

  const renderItem = useCallback(
    ({ item: entry }: ListRenderItemInfo<RenderedWheelItem<T>>) => {
      const rawDist = Math.abs(entry.baseIdx - selectedBaseIdx);
      const dist = loop ? Math.min(rawDist, baseLen - rawDist) : rawDist;
      const distanceBucket: 0 | 1 | 2 = dist === 0 ? 0 : dist === 1 ? 1 : 2;
      return (
        <WheelRow
          absIdx={entry.absIdx}
          label={entry.item.label}
          distanceBucket={distanceBucket}
          textColor={textColor}
          secondaryColor={secondaryColor}
          onPress={handlePressItem}
        />
      );
    },
    [baseLen, handlePressItem, loop, secondaryColor, selectedBaseIdx, textColor],
  );

  return (
    <FlatList
      ref={listRef}
      data={renderedItems}
      keyExtractor={(entry) => entry.key}
      renderItem={renderItem}
      getItemLayout={getWheelItemLayout}
      initialScrollIndex={initialAbsIdx}
      initialNumToRender={9}
      maxToRenderPerBatch={12}
      windowSize={3}
      removeClippedSubviews={Platform.OS === 'android'}
      extraData={selectedBaseIdx}
      accessibilityLabel={accessibilityLabel}
      style={[styles.column, style]}
      contentContainerStyle={styles.columnContent}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM_HEIGHT}
      snapToAlignment="start"
      decelerationRate="fast"
      nestedScrollEnabled
      scrollEventThrottle={16}
      onLayout={handleLayout}
      onScrollToIndexFailed={(info) => {
        listRef.current?.scrollToOffset({
          offset: info.index * ITEM_HEIGHT,
          animated: false,
        });
      }}
      onScrollBeginDrag={() => {
        clearSettleTimer();
        isDraggingRef.current = true;
        clearProgrammaticWindow();
      }}
      onMomentumScrollBegin={() => {
        clearSettleTimer();
        if (!isProgrammaticRef.current) {
          isMomentumRef.current = true;
        }
      }}
      onScroll={handleScroll}
      onMomentumScrollEnd={(e) => {
        finishScrollAt(e.nativeEvent.contentOffset.y);
      }}
      onScrollEndDrag={(e) => {
        const offsetY = e.nativeEvent.contentOffset.y;
        const vy = e.nativeEvent.velocity?.y ?? 0;
        isDraggingRef.current = false;
        if (Math.abs(vy) < 0.05) {
          clearSettleTimer();
          settleTimerRef.current = setTimeout(() => {
            if (!isMomentumRef.current && !isDraggingRef.current) {
              finishScrollAt(offsetY);
            }
          }, 24);
        }
      }}
    />
  );
}

const WheelColumn = memo(WheelColumnInner) as typeof WheelColumnInner;

const styles = StyleSheet.create({
  container: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  wheelRow: {
    height: PICKER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  selectionBand: {
    position: 'absolute',
    top: PADDING_VERTICAL,
    left: Spacing.two,
    right: Spacing.two,
    height: ITEM_HEIGHT,
    borderRadius: Radius.small,
    borderWidth: 1,
  },
  column: {
    height: PICKER_HEIGHT,
  },
  periodColumn: {
    flex: 1.2,
  },
  numberColumn: {
    flex: 1,
  },
  columnContent: {
    paddingVertical: PADDING_VERTICAL,
  },
  colonWrap: {
    width: 14,
    height: PICKER_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colon: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    includeFontPadding: false,
    textAlignVertical: 'center',
    marginTop: -2,
  },
  durationRow: {
    flex: 1,
    height: PICKER_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  durationPair: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  durationColumn: {
    width: 64,
    flexGrow: 0,
  },
  unitWrap: {
    height: PICKER_HEIGHT,
    marginLeft: -6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitText: {
    fontSize: 13,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  item: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemText: {
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  itemTextSelected: {
    fontWeight: '700',
    fontSize: 20,
    lineHeight: 24,
    opacity: 1,
  },
  itemTextNear: {
    fontWeight: '500',
    fontSize: 16,
    lineHeight: 20,
    opacity: 0.65,
  },
  itemTextFar: {
    fontWeight: '500',
    fontSize: 14,
    lineHeight: 18,
    opacity: 0.3,
  },
});
