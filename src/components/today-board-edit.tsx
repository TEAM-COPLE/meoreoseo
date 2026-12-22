import { ChevronDown, ChevronUp, Eye, EyeOff, GripVertical } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { TODAY_SECTION_LABELS, type TodaySectionId } from '@/hooks/use-today-layout';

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

function moveItem(order: TodaySectionId[], from: number, to: number) {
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
    return Spacing.three;
  }

  // ── 끌기 ──
  startDrag = (id: TodaySectionId, pageY: number) => {
    const callbacks = this.callbacks;
    if (!callbacks) return;
    const startRect = this.layouts.get(id);
    const startIndex = callbacks.order.indexOf(id);
    if (!startRect || startIndex < 0) return;

    // 혹시 남아 있던 이동 애니메이션을 모두 정리한다.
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

    // 모든 transform 을 0으로 되돌린 뒤 최종 순서를 한 번에 커밋한다.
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
 * 편집 중인 상자 하나. 원래 상자를 그대로 보여 주고,
 * "↑↓", "옮기기" 손잡이, "숨기기" 버튼을 얹는다. 상자 안 버튼은 편집 중에는 눌리지 않는다.
 */
export function EditableBox({
  id,
  controller,
  isHidden,
  isDragging,
  canMoveUp = true,
  canMoveDown = true,
  onToggleHidden,
  onMove,
  style,
  children,
}: {
  id: TodaySectionId;
  controller: BoardDragController;
  isHidden: boolean;
  isDragging: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onToggleHidden: () => void;
  onMove: (direction: -1 | 1) => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { isGlass } = useThemeMode();
  const controlBg = isGlass
    ? scheme === 'dark'
      ? 'rgba(22, 22, 28, 0.94)'
      : 'rgba(255, 255, 255, 0.95)'
    : theme.backgroundElement;
  const controlBorder = isGlass
    ? scheme === 'dark'
      ? 'rgba(255, 255, 255, 0.22)'
      : 'rgba(15, 23, 42, 0.16)'
    : theme.border;
  const label = TODAY_SECTION_LABELS[id];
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
    if (event.nativeEvent.actionName === 'moveUp') onMove(-1);
    if (event.nativeEvent.actionName === 'moveDown') onMove(1);
  }

  const dragScale = dragAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.015],
  });
  const contentOpacity = dragAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [isHidden ? 0.35 : 1, isHidden ? 0.25 : 0.62],
  });

  return (
    <Animated.View
      collapsable={false}
      onLayout={(e) => controller.recordLayout(id, e)}
      style={[
        style,
        {
          zIndex: isDragging ? 10 : 1,
          transform: [
            { translateY: controller.translateY(id) },
            { scale: dragScale },
          ],
        },
        isDragging && styles.dragging,
      ]}>
      <Animated.View style={[styles.content, { opacity: contentOpacity }]}>{children}</Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.dragBlurOverlay,
          {
            opacity: dragAnim,
            backgroundColor:
              scheme === 'dark' ? 'rgba(15, 15, 22, 0.34)' : 'rgba(255, 255, 255, 0.42)',
          },
          Platform.OS === 'web'
            ? ({ backdropFilter: 'blur(6px)' } as unknown as ViewStyle)
            : null,
        ]}
      />
      <View style={styles.controls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} 위로 옮기기`}
          disabled={!canMoveUp}
          hitSlop={4}
          onPress={() => onMove(-1)}
          style={({ pressed }) => [
            styles.iconBtn,
            {
              backgroundColor: controlBg,
              borderColor: controlBorder,
              opacity: !canMoveUp ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}>
          <ChevronUp size={15} color={theme.text} strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} 아래로 옮기기`}
          disabled={!canMoveDown}
          hitSlop={4}
          onPress={() => onMove(1)}
          style={({ pressed }) => [
            styles.iconBtn,
            {
              backgroundColor: controlBg,
              borderColor: controlBorder,
              opacity: !canMoveDown ? 0.35 : pressed ? 0.7 : 1,
            },
          ]}>
          <ChevronDown size={15} color={theme.text} strokeWidth={2.2} />
        </Pressable>
        <GestureDetector gesture={dragGesture}>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={`${label} 상자 옮기기`}
            accessibilityHint="끌어서 위치를 바꿀 수 있습니다"
            accessibilityActions={[
              { name: 'moveUp', label: '앞으로 옮기기' },
              { name: 'moveDown', label: '뒤로 옮기기' },
            ]}
            onAccessibilityAction={handleAccessibilityAction}
            style={[styles.handle, { backgroundColor: theme.tint }]}>
            <GripVertical size={14} color={theme.onTint} strokeWidth={2.2} />
            <ThemedText type="smallBold" selectable={false} style={{ color: theme.onTint }}>
              옮기기
            </ThemedText>
          </View>
        </GestureDetector>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} ${isHidden ? '보이기' : '숨기기'}`}
          hitSlop={6}
          onPress={onToggleHidden}
          style={({ pressed }) => [
            styles.pill,
            {
              backgroundColor: controlBg,
              borderColor: controlBorder,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          {isHidden ? (
            <Eye size={14} color={theme.tint} strokeWidth={1.9} />
          ) : (
            <EyeOff size={14} color={theme.textSecondary} strokeWidth={1.9} />
          )}
          <ThemedText type="smallBold" selectable={false} themeColor={isHidden ? 'tint' : 'text'}>
            {isHidden ? '보이기' : '숨기기'}
          </ThemedText>
        </Pressable>
      </View>
      {isHidden ? (
        <View style={styles.hiddenBadge}>
          <ThemedText type="smallBold" themeColor="textSecondary" selectable={false}>
            숨긴 상자 · 오늘 화면에 안 보여요
          </ThemedText>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: {
    pointerEvents: 'none',
  },
  dragBlurOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.large,
  },
  dragging: {
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  controls: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radius.small + 2,
  },
  pill: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  hiddenBadge: {
    position: 'absolute',
    left: Spacing.three,
    bottom: Spacing.two,
    pointerEvents: 'none',
  },
});
