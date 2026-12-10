import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Minus,
  Plus,
} from 'lucide-react-native';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  MAX_COL_SPAN,
  MAX_ROW_SPAN,
  MIN_COL_SPAN,
  MIN_ROW_SPAN,
  TODAY_SECTION_LABELS,
  WEB_GRID_COLS,
  type TodayGridSize,
  type TodaySectionId,
} from '@/hooks/use-today-layout';

const ROW_BASE_HEIGHT = 96;
const GRID_GAP = Spacing.three;
/** 모바일 오늘 화면 편집(today-board-edit.tsx)과 동일한 120ms ease-out-quad 감각 */
const SHIFT_DURATION_MS = 120;
const MOBILE_EASE_OUT_QUAD = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';
const DRAG_SCALE = 1.015;

type ResizeAxis = 'x' | 'y' | 'xy';

type Props = {
  shownOrder: TodaySectionId[];
  hidden: TodaySectionId[];
  webGrid: Record<TodaySectionId, TodayGridSize>;
  editingLayout: boolean;
  onMoveSection: (id: TodaySectionId, direction: -1 | 1) => void;
  onSetOrder: (next: TodaySectionId[]) => void;
  onToggleHidden: (id: TodaySectionId) => void;
  onSetGridSize: (id: TodaySectionId, patch: Partial<TodayGridSize>) => void;
  renderSection: (id: TodaySectionId, index: number) => ReactNode;
};

type ActiveDrag = {
  id: TodaySectionId;
  pointerX: number;
  pointerY: number;
  grabOffsetX: number;
  grabOffsetY: number;
};

type ResizeGhost = {
  id: TodaySectionId;
  width: number;
  height: number;
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function reorderIds(list: TodaySectionId[], fromIndex: number, toIndex: number): TodaySectionId[] {
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * 데스크톱 웹 오늘 화면 전용 6열 커스텀 그리드.
 * - 편집 모드에서 제목 손잡이를 끌어 마우스를 따라 부드럽게 이동하며 순서를 바꿀 수 있다.
 * - 오른쪽·아래·우측하단 핸들을 끌어 실시간 탄성 가이드와 함께 가로(2~6칸)·세로(1~3행) 크기를 조절한다.
 * - Web Animations API(WAAPI) 기반 스프링 FLIP 애니메이션으로 이동·리사이즈 시 모든 블럭이 자연스럽게 미끄러진다.
 */
export function TodayWebGrid({
  shownOrder,
  hidden,
  webGrid,
  editingLayout,
  onMoveSection,
  onSetOrder,
  onToggleHidden,
  onSetGridSize,
  renderSection,
}: Props) {
  const theme = useTheme();
  const gridRef = useRef<ComponentRef<typeof View>>(null);
  const cellRefs = useRef<Partial<Record<TodaySectionId, HTMLElement | null>>>({});
  const prevRectsRef = useRef<Partial<Record<TodaySectionId, DOMRect>>>({});
  const runningAnimsRef = useRef<Partial<Record<TodaySectionId, Animation>>>({});
  const activeDragRef = useRef<ActiveDrag | null>(null);
  const lastDragFloatRef = useRef<{ id: TodaySectionId; dx: number; dy: number } | null>(null);

  const [draggingId, setDraggingId] = useState<TodaySectionId | null>(null);
  const [resizingState, setResizingState] = useState<{
    id: TodaySectionId;
    axis: ResizeAxis;
  } | null>(null);
  const [resizeGhost, setResizeGhost] = useState<ResizeGhost | null>(null);
  const resizingId = resizingState?.id ?? null;

  const orderRef = useRef(shownOrder);
  const gridRefState = useRef(webGrid);
  const lastSwapAtRef = useRef(0);

  useEffect(() => {
    orderRef.current = shownOrder;
  }, [shownOrder]);

  useEffect(() => {
    gridRefState.current = webGrid;
  }, [webGrid]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!editingLayout && !draggingId && !resizingState) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    if (draggingId || resizingState) {
      document.body.style.cursor = draggingId
        ? 'grabbing'
        : resizingState?.axis === 'x'
          ? 'ew-resize'
          : resizingState?.axis === 'y'
            ? 'ns-resize'
            : 'nwse-resize';
    }
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [editingLayout, draggingId, resizingState]);

  /** 현재 드래그 중인 카드를 마우스 커서 위치에 맞춰 60fps로 따라오게 갱신한다. */
  function syncDraggedCardTransform() {
    const drag = activeDragRef.current;
    if (!drag) return;
    const el = cellRefs.current[drag.id];
    if (!el) return;
    // 현재 transform 을 잠시 빼고 실제 그리드 슬롯 좌표를 구해 커서까지의 차이를 계산한다.
    const savedTransform = el.style.transform;
    el.style.transform = '';
    const slotRect = el.getBoundingClientRect();
    const dx = drag.pointerX - drag.grabOffsetX - slotRect.left;
    const dy = drag.pointerY - drag.grabOffsetY - slotRect.top;
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${DRAG_SCALE})`;
    lastDragFloatRef.current = { id: drag.id, dx, dy };
    void savedTransform;
  }

  // WAAPI 기반 스프링 FLIP 애니메이션: 순서·크기가 바뀔 때 모든 블럭이 자연스럽게 미끄러진다.
  useLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const prevRects = prevRectsRef.current;
    const nextRects: Partial<Record<TodaySectionId, DOMRect>> = {};
    const activeDragId = activeDragRef.current?.id ?? null;

    for (const id of shownOrder) {
      const el = cellRefs.current[id];
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;

      // 드래그 중인 카드는 마우스를 따라다니므로 FLIP 대신 커서 오프셋만 재정렬한다.
      if (id === activeDragId) {
        syncDraggedCardTransform();
        nextRects[id] = el.getBoundingClientRect();
        continue;
      }

      // 이전 WAAPI 애니메이션이 남아 있으면 즉시 정리하고 현재 실제 좌표를 측정한다.
      const prevAnim = runningAnimsRef.current[id];
      if (prevAnim) {
        prevAnim.cancel();
        runningAnimsRef.current[id] = undefined;
      }

      const next = el.getBoundingClientRect();
      nextRects[id] = next;

      // 방금 드롭한 카드라면 떠 있던 위치에서 최종 슬롯으로 부드럽게 안착시킨다.
      const dropped = lastDragFloatRef.current;
      if (dropped && dropped.id === id) {
        lastDragFloatRef.current = null;
        if (typeof el.animate === 'function') {
          const anim = el.animate(
            [
              { transform: `translate3d(${dropped.dx}px, ${dropped.dy}px, 0) scale(${DRAG_SCALE})` },
              { transform: 'translate3d(0, 0, 0) scale(1)' },
            ],
            {
              duration: SHIFT_DURATION_MS,
              easing: MOBILE_EASE_OUT_QUAD,
            },
          );
          runningAnimsRef.current[id] = anim;
          anim.onfinish = () => {
            if (runningAnimsRef.current[id] === anim) {
              runningAnimsRef.current[id] = undefined;
            }
          };
        }
        continue;
      }

      const prev = prevRects[id];
      if (!prev || prev.width <= 0 || prev.height <= 0 || next.width <= 0 || next.height <= 0) {
        continue;
      }

      const dx = prev.left - next.left;
      const dy = prev.top - next.top;
      const moved = Math.abs(dx) > 1 || Math.abs(dy) > 1;
      if (!moved) continue;

      if (typeof el.animate === 'function') {
        const anim = el.animate(
          [
            {
              transform: `translate3d(${dx}px, ${dy}px, 0)`,
            },
            {
              transform: 'translate3d(0, 0, 0)',
            },
          ],
          {
            duration: SHIFT_DURATION_MS,
            easing: MOBILE_EASE_OUT_QUAD,
          },
        );
        runningAnimsRef.current[id] = anim;
        anim.onfinish = () => {
          if (runningAnimsRef.current[id] === anim) {
            runningAnimsRef.current[id] = undefined;
          }
        };
      }
    }

    prevRectsRef.current = nextRects;
  }, [shownOrder, webGrid, editingLayout]);

  function snapshotRects() {
    const map: Partial<Record<TodaySectionId, DOMRect>> = {};
    for (const id of orderRef.current) {
      const el = cellRefs.current[id];
      if (el && typeof el.getBoundingClientRect === 'function') {
        map[id] = el.getBoundingClientRect();
      }
    }
    prevRectsRef.current = map;
  }

  function startReorderDrag(id: TodaySectionId, event: unknown) {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const e = event as {
      clientX?: number;
      clientY?: number;
      nativeEvent?: { clientX?: number; clientY?: number };
      preventDefault?: () => void;
      stopPropagation?: () => void;
    };
    e.preventDefault?.();
    e.stopPropagation?.();

    const startX = e.clientX ?? e.nativeEvent?.clientX ?? 0;
    const startY = e.clientY ?? e.nativeEvent?.clientY ?? 0;
    const el = cellRefs.current[id];
    if (!el) return;

    const startRect = el.getBoundingClientRect();
    activeDragRef.current = {
      id,
      pointerX: startX,
      pointerY: startY,
      grabOffsetX: startX - startRect.left,
      grabOffsetY: startY - startRect.top,
    };

    snapshotRects();
    setDraggingId(id);
    syncDraggedCardTransform();

    let rafId: number | null = null;

    const onMove = (moveEvent: PointerEvent) => {
      if (!activeDragRef.current) return;
      activeDragRef.current.pointerX = moveEvent.clientX;
      activeDragRef.current.pointerY = moveEvent.clientY;

      if (rafId === null) {
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          syncDraggedCardTransform();
        });
      }

      const now = Date.now();
      if (now - lastSwapAtRef.current < 160) return;

      const curOrder = orderRef.current;
      const fromIdx = curOrder.indexOf(id);
      if (fromIdx < 0) return;

      for (let i = 0; i < curOrder.length; i += 1) {
        const candidateId = curOrder[i];
        if (candidateId === id) continue;
        const targetEl = cellRefs.current[candidateId];
        if (!targetEl) continue;
        const rect = targetEl.getBoundingClientRect();
        const padX = Math.min(26, rect.width * 0.16);
        const padY = Math.min(22, rect.height * 0.16);
        if (
          moveEvent.clientX >= rect.left + padX &&
          moveEvent.clientX <= rect.right - padX &&
          moveEvent.clientY >= rect.top + padY &&
          moveEvent.clientY <= rect.bottom - padY
        ) {
          lastSwapAtRef.current = now;
          snapshotRects();
          const next = reorderIds(curOrder, fromIdx, i);
          orderRef.current = next;
          onSetOrder(next);
          break;
        }
      }
    };

    const onUp = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const draggedEl = cellRefs.current[id];
      const floatInfo = lastDragFloatRef.current;
      activeDragRef.current = null;
      if (draggedEl) {
        draggedEl.style.transform = '';
        // 최종 자리로 부드럽게 안착시키는 드롭 애니메이션
        if (floatInfo && floatInfo.id === id && typeof draggedEl.animate === 'function') {
          lastDragFloatRef.current = null;
          const anim = draggedEl.animate(
            [
              { transform: `translate3d(${floatInfo.dx}px, ${floatInfo.dy}px, 0) scale(${DRAG_SCALE})` },
              { transform: 'translate3d(0, 0, 0) scale(1)' },
            ],
            {
              duration: SHIFT_DURATION_MS,
              easing: MOBILE_EASE_OUT_QUAD,
            },
          );
          runningAnimsRef.current[id] = anim;
          anim.onfinish = () => {
            if (runningAnimsRef.current[id] === anim) {
              runningAnimsRef.current[id] = undefined;
            }
          };
        }
      }
      setDraggingId(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function startResizeDrag(id: TodaySectionId, axis: ResizeAxis, event: unknown) {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const e = event as {
      clientX?: number;
      clientY?: number;
      nativeEvent?: { clientX?: number; clientY?: number };
      preventDefault?: () => void;
      stopPropagation?: () => void;
    };
    e.preventDefault?.();
    e.stopPropagation?.();

    const startX = e.clientX ?? e.nativeEvent?.clientX ?? 0;
    const startY = e.clientY ?? e.nativeEvent?.clientY ?? 0;
    const startSize = gridRefState.current[id];
    const gridEl = gridRef.current as unknown as HTMLElement | null;
    const cellEl = cellRefs.current[id];
    const startRect = cellEl?.getBoundingClientRect();
    const gridWidth = gridEl?.getBoundingClientRect().width ?? 1080;
    const colUnit = (gridWidth - GRID_GAP * (WEB_GRID_COLS - 1)) / WEB_GRID_COLS + GRID_GAP;
    const rowUnit = ROW_BASE_HEIGHT + GRID_GAP;

    let currentCol = startSize.colSpan;
    let currentRow = startSize.rowSpan;

    snapshotRects();
    setResizingState({ id, axis });
    if (startRect) {
      setResizeGhost({ id, width: startRect.width, height: startRect.height });
    }

    const colThreshold = Math.max(40, colUnit * 0.45);
    const rowThreshold = Math.max(40, rowUnit * 0.45);

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (startRect) {
        const minW = colUnit * MIN_COL_SPAN - GRID_GAP;
        const maxW = gridWidth;
        const minH = ROW_BASE_HEIGHT;
        const maxH = rowUnit * MAX_ROW_SPAN - GRID_GAP;
        setResizeGhost({
          id,
          width:
            axis === 'x' || axis === 'xy'
              ? clamp(startRect.width + dx, minW, maxW)
              : startRect.width,
          height:
            axis === 'y' || axis === 'xy'
              ? clamp(startRect.height + dy, minH, maxH)
              : startRect.height,
        });
      }

      let nextCol = currentCol;
      if (axis === 'x' || axis === 'xy') {
        const deltaCols =
          dx >= colThreshold
            ? Math.max(1, Math.round(dx / colUnit))
            : dx <= -colThreshold
              ? Math.min(-1, Math.round(dx / colUnit))
              : 0;
        nextCol = clamp(startSize.colSpan + deltaCols, MIN_COL_SPAN, MAX_COL_SPAN);
      }

      let nextRow = currentRow;
      if (axis === 'y' || axis === 'xy') {
        const deltaRows =
          dy >= rowThreshold
            ? Math.max(1, Math.round(dy / rowUnit))
            : dy <= -rowThreshold
              ? Math.min(-1, Math.round(dy / rowUnit))
              : 0;
        nextRow = clamp(startSize.rowSpan + deltaRows, MIN_ROW_SPAN, MAX_ROW_SPAN);
      }

      if (nextCol !== currentCol || nextRow !== currentRow) {
        currentCol = nextCol;
        currentRow = nextRow;
        snapshotRects();
        onSetGridSize(id, { colSpan: nextCol, rowSpan: nextRow });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setResizeGhost(null);
      setResizingState(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  return (
    <View ref={gridRef} style={[styles.webGrid, editingLayout && styles.noSelect]}>
      {shownOrder.map((id, idx) => {
        const size = webGrid[id];
        const isHidden = hidden.includes(id);
        const isDragging = draggingId === id;
        const isResizing = resizingId === id;
        const ghost = resizeGhost && resizeGhost.id === id ? resizeGhost : null;
        const stretchVertical = size.rowSpan > 1 && id !== 'weather';
        const cellStyle = {
          gridColumn: `span ${size.colSpan} / span ${size.colSpan}`,
          gridRow: `span ${size.rowSpan} / span ${size.rowSpan}`,
          alignSelf: stretchVertical ? 'stretch' : 'start',
          minHeight: stretchVertical
            ? size.rowSpan * ROW_BASE_HEIGHT + (size.rowSpan - 1) * GRID_GAP
            : undefined,
        } as unknown as ViewStyle;

        if (!editingLayout) {
          return (
            <View
              key={id}
              ref={(node) => {
                cellRefs.current[id] = node as unknown as HTMLElement | null;
              }}
              style={[styles.webGridCell, cellStyle]}
            >
              {renderSection(id, idx)}
            </View>
          );
        }

        const dragHandlers = {
          onPointerDown: (e: unknown) => startReorderDrag(id, e),
        };
        const resizeRightHandlers = {
          onPointerDown: (e: unknown) => startResizeDrag(id, 'x', e),
        };
        const resizeBottomHandlers = {
          onPointerDown: (e: unknown) => startResizeDrag(id, 'y', e),
        };
        const resizeCornerHandlers = {
          onPointerDown: (e: unknown) => startResizeDrag(id, 'xy', e),
        };

        return (
          <View
            key={id}
            ref={(node) => {
              cellRefs.current[id] = node as unknown as HTMLElement | null;
            }}
            style={[
              styles.webGridCell,
              styles.webGridEditCell,
              cellStyle,
              {
                borderColor: isDragging || isResizing
                  ? theme.tint
                  : isHidden
                    ? theme.border
                    : theme.tint,
                backgroundColor: isDragging || isResizing
                  ? theme.tintSoft
                  : theme.backgroundSelected,
                opacity: isHidden ? (isDragging ? 0.25 : 0.35) : 1,
                zIndex: isDragging ? 30 : isResizing ? 20 : 1,
              },
              (isDragging || isResizing) && styles.activeEditCell,
            ]}
          >
            {/* 리사이즈 드래그 중 마우스를 실시간으로 따라가는 부드러운 가이드 윤곽선 */}
            {ghost ? (
              <View
                pointerEvents="none"
                style={[
                  styles.resizeGhostOverlay,
                  {
                    width: ghost.width,
                    height: ghost.height,
                    borderColor: theme.tint,
                    backgroundColor: theme.tintSoft,
                  },
                ]}
              />
            ) : null}

            <View style={styles.webGridToolbar}>
              <View
                {...(dragHandlers as Record<string, unknown>)}
                style={[styles.webGridDragHandle, isDragging && styles.grabbingCursor]}
              >
                <GripVertical size={15} color={theme.textSecondary} strokeWidth={2} />
                <ThemedText type="smallBold" numberOfLines={1}>
                  {TODAY_SECTION_LABELS[id]}
                </ThemedText>
              </View>

              <View style={styles.webGridToolbarControls}>
                <View style={styles.webGridStepGroup}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 앞으로 이동`}
                    disabled={idx === 0}
                    onPress={() => {
                      snapshotRects();
                      onMoveSection(id, -1);
                    }}
                    style={({ pressed }) => [
                      styles.webGridMiniBtn,
                      {
                        backgroundColor: theme.backgroundElement,
                        borderColor: theme.border,
                        opacity: idx === 0 ? 0.35 : pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <ChevronLeft size={13} color={theme.text} strokeWidth={2.2} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 뒤로 이동`}
                    disabled={idx === shownOrder.length - 1}
                    onPress={() => {
                      snapshotRects();
                      onMoveSection(id, 1);
                    }}
                    style={({ pressed }) => [
                      styles.webGridMiniBtn,
                      {
                        backgroundColor: theme.backgroundElement,
                        borderColor: theme.border,
                        opacity: idx === shownOrder.length - 1 ? 0.35 : pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <ChevronRight size={13} color={theme.text} strokeWidth={2.2} />
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.webGridStepper,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={styles.webGridStepperLabel}
                  >
                    가로
                  </ThemedText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 가로 줄이기`}
                    disabled={size.colSpan <= MIN_COL_SPAN}
                    onPress={() => {
                      snapshotRects();
                      onSetGridSize(id, { colSpan: size.colSpan - 1 });
                    }}
                    style={({ pressed }) => [
                      styles.webGridStepBtn,
                      { opacity: size.colSpan <= MIN_COL_SPAN ? 0.3 : pressed ? 0.65 : 1 },
                    ]}
                  >
                    <Minus size={12} color={theme.text} strokeWidth={2.3} />
                  </Pressable>
                  <ThemedText type="smallBold" style={styles.webGridStepVal}>
                    {size.colSpan}
                  </ThemedText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 가로 늘리기`}
                    disabled={size.colSpan >= MAX_COL_SPAN}
                    onPress={() => {
                      snapshotRects();
                      onSetGridSize(id, { colSpan: size.colSpan + 1 });
                    }}
                    style={({ pressed }) => [
                      styles.webGridStepBtn,
                      { opacity: size.colSpan >= MAX_COL_SPAN ? 0.3 : pressed ? 0.65 : 1 },
                    ]}
                  >
                    <Plus size={12} color={theme.text} strokeWidth={2.3} />
                  </Pressable>
                </View>

                <View
                  style={[
                    styles.webGridStepper,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={styles.webGridStepperLabel}
                  >
                    세로
                  </ThemedText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 세로 줄이기`}
                    disabled={size.rowSpan <= MIN_ROW_SPAN}
                    onPress={() => {
                      snapshotRects();
                      onSetGridSize(id, { rowSpan: size.rowSpan - 1 });
                    }}
                    style={({ pressed }) => [
                      styles.webGridStepBtn,
                      { opacity: size.rowSpan <= MIN_ROW_SPAN ? 0.3 : pressed ? 0.65 : 1 },
                    ]}
                  >
                    <Minus size={12} color={theme.text} strokeWidth={2.3} />
                  </Pressable>
                  <ThemedText type="smallBold" style={styles.webGridStepVal}>
                    {size.rowSpan}
                  </ThemedText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 세로 늘리기`}
                    disabled={size.rowSpan >= MAX_ROW_SPAN}
                    onPress={() => {
                      snapshotRects();
                      onSetGridSize(id, { rowSpan: size.rowSpan + 1 });
                    }}
                    style={({ pressed }) => [
                      styles.webGridStepBtn,
                      { opacity: size.rowSpan >= MAX_ROW_SPAN ? 0.3 : pressed ? 0.65 : 1 },
                    ]}
                  >
                    <Plus size={12} color={theme.text} strokeWidth={2.3} />
                  </Pressable>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    isHidden
                      ? `${TODAY_SECTION_LABELS[id]} 다시 보이기`
                      : `${TODAY_SECTION_LABELS[id]} 숨기기`
                  }
                  onPress={() => {
                    snapshotRects();
                    onToggleHidden(id);
                  }}
                  style={({ pressed }) => [
                    styles.webGridMiniBtn,
                    {
                      backgroundColor: isHidden ? theme.tintSoft : theme.backgroundElement,
                      borderColor: isHidden ? theme.tint : theme.border,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  {isHidden ? (
                    <Eye size={13} color={theme.tint} strokeWidth={2.1} />
                  ) : (
                    <EyeOff size={13} color={theme.textSecondary} strokeWidth={2} />
                  )}
                </Pressable>
              </View>
            </View>

            <View
              style={[
                styles.webGridEditPreview,
                isDragging && styles.draggingPreviewOpacity,
              ]}
              pointerEvents="none"
            >
              {renderSection(id, idx)}
            </View>

            {/* 오른쪽 가장자리 가로 크기 조절 핸들 */}
            <View
              {...(resizeRightHandlers as Record<string, unknown>)}
              style={styles.resizeRightEdge}
            >
              <View style={[styles.edgePillV, { backgroundColor: theme.border }]} />
            </View>

            {/* 아래쪽 가장자리 세로 크기 조절 핸들 */}
            <View
              {...(resizeBottomHandlers as Record<string, unknown>)}
              style={styles.resizeBottomEdge}
            >
              <View style={[styles.edgePillH, { backgroundColor: theme.border }]} />
            </View>

            {/* 우측 하단 가로·세로 동시 크기 조절 핸들 */}
            <View
              {...(resizeCornerHandlers as Record<string, unknown>)}
              style={[
                styles.resizeCorner,
                {
                  backgroundColor: isResizing ? theme.tint : theme.backgroundElement,
                  borderColor: isResizing ? theme.tint : theme.border,
                },
              ]}
            >
              <View
                style={[
                  styles.cornerGlyph,
                  { borderColor: isResizing ? theme.onTint : theme.textSecondary },
                ]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  webGrid: {
    ...(Platform.OS === 'web'
      ? ({
          display: 'grid',
          gridTemplateColumns: `repeat(${WEB_GRID_COLS}, minmax(0, 1fr))`,
          gridAutoRows: 'auto',
          gridAutoFlow: 'dense',
          alignItems: 'start',
          gap: GRID_GAP,
        } as unknown as ViewStyle)
      : { gap: GRID_GAP }),
  },
  noSelect: {
    userSelect: 'none',
    WebkitUserSelect: 'none',
  } as unknown as ViewStyle,
  webGridCell: {
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  webGridEditCell: {
    position: 'relative',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 20,
    padding: Spacing.two,
    paddingRight: Spacing.two + 6,
    paddingBottom: Spacing.two + 6,
    gap: Spacing.two,
    transitionProperty: 'border-color, background-color, box-shadow, opacity',
    transitionDuration: `${SHIFT_DURATION_MS}ms`,
    transitionTimingFunction: MOBILE_EASE_OUT_QUAD,
  } as unknown as ViewStyle,
  activeEditCell: {
    boxShadow: '0 18px 42px rgba(0, 0, 0, 0.34)',
  } as unknown as ViewStyle,
  resizeGhostOverlay: {
    position: 'absolute',
    top: -1.5,
    left: -1.5,
    borderRadius: 20,
    borderWidth: 2,
    borderStyle: 'dashed',
    opacity: 0.45,
    zIndex: 25,
    pointerEvents: 'none',
  } as unknown as ViewStyle,
  webGridToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: 4,
  },
  webGridDragHandle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: Radius.small,
    cursor: 'grab',
    userSelect: 'none',
  } as unknown as ViewStyle,
  grabbingCursor: {
    cursor: 'grabbing',
  } as unknown as ViewStyle,
  webGridStepGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  webGridToolbarControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  webGridStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    height: 28,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  webGridStepperLabel: {
    fontSize: 11,
    marginRight: 2,
  },
  webGridStepBtn: {
    width: 20,
    height: 20,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webGridStepVal: {
    minWidth: 14,
    textAlign: 'center',
    fontSize: 12,
  },
  webGridMiniBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webGridEditPreview: {
    flex: 1,
    transitionProperty: 'opacity',
    transitionDuration: `${SHIFT_DURATION_MS}ms`,
    transitionTimingFunction: MOBILE_EASE_OUT_QUAD,
  } as unknown as ViewStyle,
  draggingPreviewOpacity: {
    opacity: 0.62,
  },
  resizeRightEdge: {
    position: 'absolute',
    top: 44,
    bottom: 24,
    right: 0,
    width: 12,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'ew-resize',
  } as unknown as ViewStyle,
  resizeBottomEdge: {
    position: 'absolute',
    left: 24,
    right: 24,
    bottom: 0,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'ns-resize',
  } as unknown as ViewStyle,
  edgePillV: {
    width: 3,
    height: 28,
    borderRadius: Radius.full,
    opacity: 0.75,
  },
  edgePillH: {
    width: 28,
    height: 3,
    borderRadius: Radius.full,
    opacity: 0.75,
  },
  resizeCorner: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 18,
    height: 18,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'nwse-resize',
  } as unknown as ViewStyle,
  cornerGlyph: {
    width: 7,
    height: 7,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderBottomRightRadius: 2,
    transform: [{ translateX: -1 }, { translateY: -1 }],
  },
});
