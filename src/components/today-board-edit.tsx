import {
  Calendar,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CloudSun,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  GripVertical,
  LayoutGrid,
  Newspaper,
  Repeat,
  RotateCcw,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Pressable,
  StyleSheet,
  Switch,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import {
  TODAY_SECTION_LABELS,
  type TodaySectionId,
  type WebWeatherMode,
} from '@/hooks/use-today-layout';

/** 상자의 부모 컨테이너 기준 순수 레이아웃 좌표. */
type Rect = { x: number; y: number; w: number; h: number };

type Callbacks = {
  order: TodaySectionId[];
  onReorder: (next: TodaySectionId[]) => void;
  onDraggingChange: (id: TodaySectionId | null) => void;
  scrollTo: (y: number) => void;
};

type DragState = {
  id: TodaySectionId;
  startOrder: TodaySectionId[];
  startIndex: number;
  targetIndex: number;
  startRect: Rect;
  /** 다른 상자들이 비켜 줄 이동 거리(상자 높이 + 간격) */
  slotSpan: number;
  /** 잡았을 때 손가락의 화면 절대 Y 좌표 */
  startPageY: number;
  startScroll: number;
  dy: number;
  pageY: number;
};

/** 화면 위·아래 끝에서 이 거리 안으로 끌고 가면 자동으로 스크롤한다. */
const EDGE_TOP = 110;
const EDGE_BOTTOM = 130;
const AUTO_SCROLL_STEP = 12;
const SHIFT_DURATION_MS = 120;

const SECTION_META: Record<
  TodaySectionId,
  { icon: LucideIcon; description: string }
> = {
  weather: { icon: CloudSun, description: '현재 날씨와 시간별 예보' },
  timetable: { icon: CalendarDays, description: '오늘 수업과 주간 시간표' },
  exams: { icon: Target, description: '다가오는 시험·과제 D-day' },
  routines: { icon: Repeat, description: '시간대별 하루 루틴 체크' },
  todos: { icon: CheckSquare, description: '오늘 해야 할 일 목록' },
  events: { icon: Calendar, description: '오늘 예정된 캘린더 일정' },
  study: { icon: Timer, description: '공부 타이머와 오늘 누적 시간' },
  habits: { icon: Flame, description: '매일 습관 체크와 연속 기록' },
  workouts: { icon: Dumbbell, description: '운동 기록과 주간 요약' },
  news: { icon: Newspaper, description: '오늘의 주요 이슈 뉴스' },
};

function moveItem(order: readonly TodaySectionId[], from: number, to: number) {
  const next = [...order];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * 오늘 화면 상자를 끌어서 옮기는 컨트롤러.
 * - 드래그 중에는 React 순서를 바꾸지 않고 transform 으로만 자리를 미리 보여 줘,
 *   빠르게 위아래로 왕복해도 잡고 있는 블럭이 절대 튀지 않는다.
 * - 손을 놓는 순간 최종 순서를 한 번에 반영한다.
 */
export class BoardDragController {
  private values = new Map<TodaySectionId, Animated.Value>();
  private layouts = new Map<TodaySectionId, Rect>();
  private callbacks: Callbacks | null = null;
  private scrollY = 0;
  private contentHeight = 0;
  private viewportHeight = 0;
  private drag: DragState | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  setCallbacks(callbacks: Callbacks) {
    this.callbacks = callbacks;
  }

  dispose() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.drag = null;
    this.callbacks = null;
  }

  // ── 스크롤 화면에서 받는 정보 ──
  handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    this.scrollY = contentOffset.y;
    this.contentHeight = contentSize.height;
    this.viewportHeight = layoutMeasurement.height;
    if (this.drag) this.update();
  };

  handleContentSize = (_width: number, height: number) => {
    this.contentHeight = height;
  };

  handleLayout = (event: LayoutChangeEvent) => {
    this.viewportHeight = event.nativeEvent.layout.height;
  };

  // ── 상자 등록 ──
  translateY(id: TodaySectionId) {
    let value = this.values.get(id);
    if (!value) {
      value = new Animated.Value(0);
      this.values.set(id, value);
    }
    return value;
  }

  recordLayout = (id: TodaySectionId, event: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = event.nativeEvent.layout;
    this.layouts.set(id, { x, y, w, h });
  };

  /** 호환성 유지용 훅. 드래그 종료 시 한 번에 커밋하므로 별도 처리 불필요. */
  onOrderCommitted() {
    // no-op
  }

  private estimateGap(order: readonly TodaySectionId[]): number {
    for (let i = 0; i < order.length - 1; i += 1) {
      const a = this.layouts.get(order[i]);
      const b = this.layouts.get(order[i + 1]);
      if (a && b && Math.abs(a.x - b.x) <= 4) {
        return Math.max(0, b.y - (a.y + a.h));
      }
    }
    return Spacing.two;
  }

  // ── 끌기 ──
  startDrag = (id: TodaySectionId, pageY: number) => {
    const callbacks = this.callbacks;
    if (!callbacks) return;
    const startRect = this.layouts.get(id);
    const startIndex = callbacks.order.indexOf(id);
    if (!startRect || startIndex < 0) return;

    for (const itemId of callbacks.order) {
      const val = this.translateY(itemId);
      val.stopAnimation();
      val.setValue(0);
    }

    const gap = this.estimateGap(callbacks.order);
    this.drag = {
      id,
      startOrder: [...callbacks.order],
      startIndex,
      targetIndex: startIndex,
      startRect: { ...startRect },
      slotSpan: startRect.h + gap,
      startPageY: pageY,
      startScroll: this.scrollY,
      dy: 0,
      pageY,
    };
    callbacks.onDraggingChange(id);
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.autoScroll(), 16);
  };

  moveDrag = (pageY: number) => {
    const drag = this.drag;
    if (!drag) return;
    drag.dy = pageY - drag.startPageY;
    drag.pageY = pageY;
    this.update();
  };

  endDrag = () => {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const drag = this.drag;
    const callbacks = this.callbacks;
    this.drag = null;
    if (!drag) return;

    for (const itemId of drag.startOrder) {
      const val = this.translateY(itemId);
      val.stopAnimation();
      val.setValue(0);
    }

    if (callbacks && drag.targetIndex !== drag.startIndex) {
      callbacks.onReorder(moveItem(drag.startOrder, drag.startIndex, drag.targetIndex));
    }
    callbacks?.onDraggingChange(null);
  };

  /** 끄는 상자를 손가락에 고정하고, 다른 상자들만 최소한의 이동으로 비켜 준다. */
  private update() {
    const drag = this.drag;
    if (!drag) return;

    const ty = drag.dy + (this.scrollY - drag.startScroll);
    this.translateY(drag.id).setValue(ty);

    const centerY = drag.startRect.y + ty + drag.startRect.h / 2;
    let nextTarget = drag.startIndex;

    if (ty > 0) {
      for (let i = drag.startIndex + 1; i < drag.startOrder.length; i += 1) {
        const rect = this.layouts.get(drag.startOrder[i]);
        if (!rect) continue;
        if (centerY > rect.y + rect.h / 2) {
          nextTarget = i;
        }
      }
    } else if (ty < 0) {
      for (let i = drag.startIndex - 1; i >= 0; i -= 1) {
        const rect = this.layouts.get(drag.startOrder[i]);
        if (!rect) continue;
        if (centerY < rect.y + rect.h / 2) {
          nextTarget = i;
        }
      }
    }

    if (nextTarget === drag.targetIndex) return;
    drag.targetIndex = nextTarget;

    for (let i = 0; i < drag.startOrder.length; i += 1) {
      const itemId = drag.startOrder[i];
      if (itemId === drag.id) continue;
      let shift = 0;
      if (drag.startIndex < nextTarget && i > drag.startIndex && i <= nextTarget) {
        shift = -drag.slotSpan;
      } else if (drag.startIndex > nextTarget && i >= nextTarget && i < drag.startIndex) {
        shift = drag.slotSpan;
      }
      Animated.timing(this.translateY(itemId), {
        toValue: shift,
        duration: SHIFT_DURATION_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }).start();
    }
  }

  private autoScroll() {
    const drag = this.drag;
    const callbacks = this.callbacks;
    if (!drag || !callbacks) return;
    const windowHeight = Dimensions.get('window').height;
    let delta = 0;
    if (drag.pageY < EDGE_TOP) delta = -AUTO_SCROLL_STEP;
    else if (drag.pageY > windowHeight - EDGE_BOTTOM) delta = AUTO_SCROLL_STEP;
    if (delta === 0) return;
    const maxY = Math.max(0, this.contentHeight - this.viewportHeight);
    const next = Math.max(0, Math.min(maxY, this.scrollY + delta));
    if (next === this.scrollY) return;
    this.scrollY = next;
    callbacks.scrollTo(next);
    this.update();
  }
}

/**
 * 모바일(앱) 오늘 화면 전용 편집 보드.
 * - 긴 실시간 카드 위에 버튼을 겹치지 않고, 한 화면에서 전체 구성을 직관적으로 정렬·표시/숨김 제어한다.
 */
export function MobileTodayEditBoard({
  order,
  hidden,
  webWeatherMode,
  webShowSummary,
  draggingId,
  controller,
  onSetWebWeatherMode,
  onSetWebShowSummary,
  onReorder,
  onToggleHidden,
  onReset,
  onDone,
}: {
  order: readonly TodaySectionId[];
  hidden: readonly TodaySectionId[];
  webWeatherMode: WebWeatherMode;
  webShowSummary: boolean;
  draggingId: TodaySectionId | null;
  controller: BoardDragController;
  onSetWebWeatherMode: (mode: WebWeatherMode) => void;
  onSetWebShowSummary: (show: boolean) => void;
  onReorder: (next: TodaySectionId[]) => void;
  onToggleHidden: (id: TodaySectionId) => void;
  onReset: () => void;
  onDone: () => void;
}) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'card') : null;
  const surfaceStyle = glassCard ?? {
    backgroundColor: theme.backgroundElement,
    borderColor: theme.border,
  };

  const visibleCount = order.filter((id) => !hidden.includes(id)).length;

  function stepItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    onReorder(moveItem(order, index, target));
  }

  return (
    <View style={styles.boardRoot}>
      {/* 상단 영역 옵션 카드 */}
      <View style={[styles.panelCard, surfaceStyle]}>
        <View style={styles.panelHeader}>
          <ThemedText type="smallBold" style={styles.panelTitle}>
            상단 영역 설정
          </ThemedText>
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <ThemedText type="smallBold">날씨 위치</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.settingDesc}>
              {webWeatherMode === 'header'
                ? '상단 바에 간단한 날씨 알약으로 표시'
                : '오늘 화면 카드 목록에 날씨 블럭 표시'}
            </ThemedText>
          </View>
          <View
            style={[
              styles.segTrack,
              {
                backgroundColor: theme.backgroundSelected,
                borderColor: theme.border,
              },
            ]}>
            {(
              [
                { mode: 'header' as const, label: '상단', Icon: CloudSun },
                { mode: 'block' as const, label: '카드', Icon: LayoutGrid },
              ] as const
            ).map(({ mode, label, Icon }) => {
              const active = webWeatherMode === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  onPress={() => onSetWebWeatherMode(mode)}
                  style={[styles.segBtn, active && { backgroundColor: theme.tint }]}>
                  <Icon
                    size={13}
                    color={active ? theme.onTint : theme.textSecondary}
                    strokeWidth={2}
                  />
                  <ThemedText
                    type="smallBold"
                    style={{
                      fontSize: 12,
                      color: active ? theme.onTint : theme.textSecondary,
                    }}>
                    {label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <ThemedText type="smallBold">상단 한 줄 요약</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.settingDesc}>
              오늘의 할 일·일정·루틴 개수를 상단에 요약
            </ThemedText>
          </View>
          <Switch
            value={webShowSummary}
            onValueChange={onSetWebShowSummary}
            trackColor={{ false: theme.border, true: theme.tint }}
            thumbColor={resolvedScheme === 'dark' ? '#FFFFFF' : '#FFFFFF'}
          />
        </View>
      </View>

      {/* 카드 순서 및 표시 편집 카드 */}
      <View style={[styles.panelCard, surfaceStyle]}>
        <View style={styles.panelHeaderRow}>
          <View style={styles.panelTitleGroup}>
            <ThemedText type="smallBold" style={styles.panelTitle}>
              카드 순서 및 표시
            </ThemedText>
            <View style={[styles.countBadge, { backgroundColor: theme.tintSoft }]}>
              <ThemedText type="smallBold" style={{ fontSize: 11, color: theme.tint }}>
                {visibleCount}/{order.length}
              </ThemedText>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="기본값으로 초기화"
            onPress={onReset}
            style={({ pressed }) => [
              styles.resetChip,
              {
                backgroundColor: theme.backgroundSelected,
                borderColor: theme.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}>
            <RotateCcw size={12} color={theme.textSecondary} strokeWidth={2.2} />
            <ThemedText type="smallBold" themeColor="textSecondary" style={{ fontSize: 11 }}>
              초기화
            </ThemedText>
          </Pressable>
        </View>

        <ThemedText type="small" themeColor="textSecondary" style={styles.helperText}>
          손잡이를 끌어 순서를 바꾸거나 표시 버튼을 눌러 카드를 숨길 수 있어요.
        </ThemedText>

        <View style={styles.compactList}>
          {order.map((id, idx) => (
            <EditableCompactRow
              key={id}
              id={id}
              index={idx}
              total={order.length}
              controller={controller}
              isHidden={hidden.includes(id)}
              isDragging={draggingId === id}
              onToggleHidden={() => onToggleHidden(id)}
              onStep={(dir) => stepItem(idx, dir)}
            />
          ))}
        </View>
      </View>

      {/* 하단 완료 버튼 */}
      <View style={styles.doneBar}>
        <Button
          label="편집 완료"
          icon={(c) => <Check size={15} color={c} strokeWidth={2.4} />}
          onPress={onDone}
        />
      </View>
    </View>
  );
}

function EditableCompactRow({
  id,
  index,
  total,
  controller,
  isHidden,
  isDragging,
  onToggleHidden,
  onStep,
}: {
  id: TodaySectionId;
  index: number;
  total: number;
  controller: BoardDragController;
  isHidden: boolean;
  isDragging: boolean;
  onToggleHidden: () => void;
  onStep: (direction: -1 | 1) => void;
}) {
  const theme = useTheme();
  const label = TODAY_SECTION_LABELS[id];
  const { icon: Icon, description } = SECTION_META[id];
  const canMoveUp = index > 0;
  const canMoveDown = index < total - 1;
  const [dragAnim] = useState(() => new Animated.Value(isDragging ? 1 : 0));

  useEffect(() => {
    Animated.timing(dragAnim, {
      toValue: isDragging ? 1 : 0,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [dragAnim, isDragging]);

  const dragGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .minDistance(2)
        .shouldCancelWhenOutside(false)
        .onStart((e) => {
          controller.startDrag(id, e.absoluteY);
        })
        .onUpdate((e) => {
          controller.moveDrag(e.absoluteY);
        })
        .onFinalize(() => {
          controller.endDrag();
        }),
    [controller, id],
  );

  function handleAccessibilityAction(event: AccessibilityActionEvent) {
    if (event.nativeEvent.actionName === 'moveUp') onStep(-1);
    if (event.nativeEvent.actionName === 'moveDown') onStep(1);
  }

  const dragScale = dragAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.02],
  });

  return (
    <Animated.View
      collapsable={false}
      onLayout={(e) => controller.recordLayout(id, e)}
      style={[
        styles.rowCard,
        {
          backgroundColor: isDragging
            ? theme.backgroundElement
            : theme.backgroundSelected,
          borderColor: isDragging ? theme.tint : theme.border,
          borderStyle: isHidden && !isDragging ? 'dashed' : 'solid',
          zIndex: isDragging ? 20 : 1,
          transform: [
            { translateY: controller.translateY(id) },
            { scale: dragScale },
          ],
        },
        isDragging && styles.dragging,
      ]}>
      {/* 왼쪽 드래그 핸들 */}
      <GestureDetector gesture={dragGesture}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${label} 순서 이동`}
          accessibilityHint="위아래로 끌어 순서를 바꿀 수 있습니다"
          accessibilityActions={[
            { name: 'moveUp', label: '위로 옮기기' },
            { name: 'moveDown', label: '아래로 옮기기' },
          ]}
          onAccessibilityAction={handleAccessibilityAction}
          style={styles.dragHandleArea}>
          <GripVertical
            size={17}
            color={isDragging ? theme.tint : theme.textSecondary}
            strokeWidth={2}
          />
        </View>
      </GestureDetector>

      {/* 아이콘 + 카드 정보 */}
      <View style={[styles.rowIdentity, { opacity: isHidden ? 0.45 : 1 }]}>
        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: isHidden ? theme.backgroundElement : theme.tintSoft,
            },
          ]}>
          <Icon
            size={16}
            color={isHidden ? theme.textSecondary : theme.tint}
            strokeWidth={2}
          />
        </View>
        <View style={styles.rowTextCol}>
          <ThemedText type="smallBold" numberOfLines={1} style={styles.rowTitle}>
            {label}
          </ThemedText>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            numberOfLines={1}
            style={styles.rowSubtitle}>
            {isHidden ? '숨겨짐 · 오늘 화면에 표시 안 됨' : description}
          </ThemedText>
        </View>
      </View>

      {/* 오른쪽 순서 버튼 + 표시/숨김 버튼 */}
      <View style={styles.rowActions}>
        <View
          style={[
            styles.stepGroup,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label} 위로 옮기기`}
            disabled={!canMoveUp}
            hitSlop={4}
            onPress={() => onStep(-1)}
            style={({ pressed }) => [
              styles.stepBtn,
              { opacity: !canMoveUp ? 0.25 : pressed ? 0.6 : 1 },
            ]}>
            <ChevronUp size={14} color={theme.text} strokeWidth={2.2} />
          </Pressable>
          <View style={[styles.stepDivider, { backgroundColor: theme.border }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label} 아래로 옮기기`}
            disabled={!canMoveDown}
            hitSlop={4}
            onPress={() => onStep(1)}
            style={({ pressed }) => [
              styles.stepBtn,
              { opacity: !canMoveDown ? 0.25 : pressed ? 0.6 : 1 },
            ]}>
            <ChevronDown size={14} color={theme.text} strokeWidth={2.2} />
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: !isHidden }}
          accessibilityLabel={`${label} ${isHidden ? '표시하기' : '숨기기'}`}
          hitSlop={4}
          onPress={onToggleHidden}
          style={({ pressed }) => [
            styles.visBtn,
            {
              backgroundColor: isHidden ? theme.backgroundElement : theme.tintSoft,
              borderColor: isHidden ? theme.border : theme.tint,
              opacity: pressed ? 0.72 : 1,
            },
          ]}>
          {isHidden ? (
            <EyeOff size={14} color={theme.textSecondary} strokeWidth={2} />
          ) : (
            <Eye size={14} color={theme.tint} strokeWidth={2} />
          )}
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  boardRoot: {
    gap: Spacing.three,
  },
  panelCard: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three + 2,
    gap: Spacing.two + 2,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  panelTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  panelTitle: {
    fontSize: 15,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  resetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: -2,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  settingCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  settingDesc: {
    fontSize: 11,
    lineHeight: 15,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  segTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 2,
  },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.small + 2,
  },
  compactList: {
    gap: Spacing.two,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.medium,
    borderWidth: 1,
    paddingVertical: 8,
    paddingRight: 10,
    paddingLeft: 2,
    gap: 6,
  },
  dragging: {
    shadowColor: '#000',
    shadowOpacity: 0.24,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  dragHandleArea: {
    width: 34,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIdentity: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowTitle: {
    fontSize: 14,
  },
  rowSubtitle: {
    fontSize: 11,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  stepGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 28,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDivider: {
    width: StyleSheet.hairlineWidth,
    height: 16,
  },
  visBtn: {
    width: 32,
    height: 30,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBar: {
    paddingTop: Spacing.one,
  },
});
