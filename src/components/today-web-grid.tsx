import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CloudSun,
  Columns2,
  Columns3,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Minimize2,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  TODAY_SECTION_LABELS,
  type TodaySectionId,
  type WebBoardLayout,
  type WebColumnCount,
  type WebSlotId,
  type WebWeatherMode,
} from '@/hooks/use-today-layout';

type Props = {
  webBoard: WebBoardLayout;
  webWeatherMode: WebWeatherMode;
  webShowSummary: boolean;
  hidden: TodaySectionId[];
  editingLayout: boolean;
  onSetColumnCount: (count: WebColumnCount) => void;
  onSetWebWeatherMode: (mode: WebWeatherMode) => void;
  onSetWebShowSummary: (show: boolean) => void;
  onMoveWebCard: (id: TodaySectionId, slot: WebSlotId, index: number) => void;
  onStepWebCard: (id: TodaySectionId, direction: -1 | 1) => void;
  onShiftWebCardColumn: (id: TodaySectionId, direction: -1 | 1) => void;
  onToggleWebFullWidth: (id: TodaySectionId) => void;
  onToggleHidden: (id: TodaySectionId) => void;
  renderSection: (id: TodaySectionId, index: number) => ReactNode;
};

type DropTarget = {
  slot: WebSlotId;
  index: number;
};

type DragOverlay = {
  id: TodaySectionId;
  x: number;
  y: number;
  width: number;
  offsetX: number;
  offsetY: number;
};

function slotKey(slot: WebSlotId): string {
  return typeof slot === 'number' ? `col-${slot}` : slot;
}

/**
 * 데스크톱 웹 오늘 화면 전용 컬럼 기반 대시보드.
 * - 2열 / 3열 컬럼 + 상단·하단 전체 너비 영역으로 구성되어 세로 빈틈이 전혀 생기지 않는다.
 * - 편집 모드에서 카드 헤더 손잡이를 끌어 원하는 열·위치·전체 너비 영역에 정확히 드롭할 수 있다.
 * - 드롭 위치에 실시간 인디케이터 바를 표시해 예측 가능한 배치를 제공한다.
 */
export function TodayWebGrid({
  webBoard,
  webWeatherMode,
  webShowSummary,
  hidden,
  editingLayout,
  onSetColumnCount,
  onSetWebWeatherMode,
  onSetWebShowSummary,
  onMoveWebCard,
  onStepWebCard,
  onShiftWebCardColumn,
  onToggleWebFullWidth,
  onToggleHidden,
  renderSection,
}: Props) {
  const theme = useTheme();
  const { width } = useWindowDimensions();

  // 3열 설정이라도 화면 폭이 1180px 미만(일반 모드)이면 2열로 접어 가독성을 유지한다.
  const effectiveCols: TodaySectionId[][] = useMemo(() => {
    if (editingLayout || webBoard.columnCount === 2 || width >= 1180) {
      return webBoard.columns.slice(0, webBoard.columnCount);
    }
    const c0 = [...(webBoard.columns[0] ?? [])];
    const c1 = [...(webBoard.columns[1] ?? [])];
    const c2 = webBoard.columns[2] ?? [];
    for (const id of c2) {
      if (c0.length <= c1.length) c0.push(id);
      else c1.push(id);
    }
    return [c0, c1];
  }, [editingLayout, webBoard, width]);

  const zoneRefs = useRef<Record<string, HTMLElement | null>>({});
  const cardRefs = useRef<Partial<Record<TodaySectionId, HTMLElement | null>>>({});

  const [dragOverlay, setDragOverlay] = useState<DragOverlay | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const dropTargetRef = useRef<DropTarget | null>(null);
  const boardRef = useRef(webBoard);

  useEffect(() => {
    boardRef.current = webBoard;
  }, [webBoard]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (!dragOverlay) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'grabbing';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [dragOverlay]);

  function getSlotItems(board: WebBoardLayout, slot: WebSlotId): TodaySectionId[] {
    if (slot === 'top') return board.top;
    if (slot === 'bottom') return board.bottom;
    return board.columns[slot] ?? [];
  }

  function computeDropTarget(clientX: number, clientY: number, draggingId: TodaySectionId): DropTarget | null {
    const board = boardRef.current;
    const candidateSlots: WebSlotId[] = [
      'top',
      ...(Array.from({ length: board.columnCount }, (_, i) => i as 0 | 1 | 2)),
      'bottom',
    ];

    let matchedSlot: WebSlotId | null = null;
    for (const slot of candidateSlots) {
      const el = zoneRefs.current[slotKey(slot)];
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const rect = el.getBoundingClientRect();
      if (
        clientX >= rect.left - 8 &&
        clientX <= rect.right + 8 &&
        clientY >= rect.top - 8 &&
        clientY <= rect.bottom + 8
      ) {
        matchedSlot = slot;
        break;
      }
    }

    if (matchedSlot === null) return null;

    const items = getSlotItems(board, matchedSlot);
    let insertIdx = items.length;
    for (let i = 0; i < items.length; i += 1) {
      const itemId = items[i];
      if (itemId === draggingId) continue;
      const cardEl = cardRefs.current[itemId];
      if (!cardEl || typeof cardEl.getBoundingClientRect !== 'function') continue;
      const rect = cardEl.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (clientY < midY) {
        insertIdx = i;
        break;
      }
    }

    return { slot: matchedSlot, index: insertIdx };
  }

  function startDrag(id: TodaySectionId, event: unknown) {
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
    const cardEl = cardRefs.current[id];
    const rect = cardEl?.getBoundingClientRect();
    const overlayWidth = Math.min(rect?.width ?? 320, 420);
    const offsetX = rect ? Math.min(startX - rect.left, overlayWidth - 24) : 40;
    const offsetY = rect ? Math.min(startY - rect.top, 44) : 20;

    setDragOverlay({
      id,
      x: startX,
      y: startY,
      width: overlayWidth,
      offsetX,
      offsetY,
    });

    const initialTarget = computeDropTarget(startX, startY, id);
    dropTargetRef.current = initialTarget;
    setDropTarget(initialTarget);

    const onMove = (moveEvent: PointerEvent) => {
      setDragOverlay((prev) =>
        prev ? { ...prev, x: moveEvent.clientX, y: moveEvent.clientY } : null,
      );
      const nextTarget = computeDropTarget(moveEvent.clientX, moveEvent.clientY, id);
      const prevTarget = dropTargetRef.current;
      if (
        nextTarget?.slot !== prevTarget?.slot ||
        nextTarget?.index !== prevTarget?.index
      ) {
        dropTargetRef.current = nextTarget;
        setDropTarget(nextTarget);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);

      const finalTarget = dropTargetRef.current;
      dropTargetRef.current = null;
      setDropTarget(null);
      setDragOverlay(null);

      if (finalTarget) {
        onMoveWebCard(id, finalTarget.slot, finalTarget.index);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  // 렌더링 시 StaggeredReveal용 순번 계산
  let globalIdx = 0;

  function renderCard(
    id: TodaySectionId,
    slot: WebSlotId,
    indexInSlot: number,
    slotLength: number,
  ) {
    const revealIdx = globalIdx++;
    const isHidden = hidden.includes(id);
    if (!editingLayout && isHidden) return null;

    if (!editingLayout) {
      return (
        <View key={id} style={styles.cardWrap}>
          {renderSection(id, revealIdx)}
        </View>
      );
    }

    const isDragging = dragOverlay?.id === id;
    const isFullWidth = slot === 'top' || slot === 'bottom';
    const colIndex = typeof slot === 'number' ? slot : -1;
    const dragHandlers = {
      onPointerDown: (e: unknown) => startDrag(id, e),
    };

    return (
      <View
        key={id}
        ref={(node) => {
          cardRefs.current[id] = node as unknown as HTMLElement | null;
        }}
        style={[
          styles.editCard,
          {
            borderColor: isDragging
              ? theme.tint
              : isHidden
                ? theme.border
                : `${theme.tint}88`,
            backgroundColor: isDragging ? theme.tintSoft : theme.backgroundSelected,
            opacity: isDragging ? 0.35 : isHidden ? 0.42 : 1,
          },
        ]}
      >
        <View style={styles.editToolbar}>
          <View
            {...(dragHandlers as Record<string, unknown>)}
            style={styles.dragHandle}
          >
            <GripVertical size={15} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="smallBold" numberOfLines={1}>
              {TODAY_SECTION_LABELS[id]}
            </ThemedText>
            {isHidden ? (
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                (숨김)
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.toolbarControls}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 위로 이동`}
              disabled={indexInSlot === 0}
              onPress={() => onStepWebCard(id, -1)}
              style={({ pressed }) => [
                styles.miniBtn,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.border,
                  opacity: indexInSlot === 0 ? 0.3 : pressed ? 0.7 : 1,
                },
              ]}
            >
              <ChevronUp size={13} color={theme.text} strokeWidth={2.2} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 아래로 이동`}
              disabled={indexInSlot === slotLength - 1}
              onPress={() => onStepWebCard(id, 1)}
              style={({ pressed }) => [
                styles.miniBtn,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor: theme.border,
                  opacity: indexInSlot === slotLength - 1 ? 0.3 : pressed ? 0.7 : 1,
                },
              ]}
            >
              <ChevronDown size={13} color={theme.text} strokeWidth={2.2} />
            </Pressable>

            {!isFullWidth ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 왼쪽 열로 이동`}
                  disabled={colIndex <= 0}
                  onPress={() => onShiftWebCardColumn(id, -1)}
                  style={({ pressed }) => [
                    styles.miniBtn,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: theme.border,
                      opacity: colIndex <= 0 ? 0.3 : pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <ChevronLeft size={13} color={theme.text} strokeWidth={2.2} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${TODAY_SECTION_LABELS[id]} 오른쪽 열로 이동`}
                  disabled={colIndex >= webBoard.columnCount - 1}
                  onPress={() => onShiftWebCardColumn(id, 1)}
                  style={({ pressed }) => [
                    styles.miniBtn,
                    {
                      backgroundColor: theme.backgroundElement,
                      borderColor: theme.border,
                      opacity:
                        colIndex >= webBoard.columnCount - 1 ? 0.3 : pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <ChevronRight size={13} color={theme.text} strokeWidth={2.2} />
                </Pressable>
              </>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isFullWidth
                  ? `${TODAY_SECTION_LABELS[id]} 열로 이동`
                  : `${TODAY_SECTION_LABELS[id]} 전체 너비로 펼치기`
              }
              onPress={() => onToggleWebFullWidth(id)}
              style={({ pressed }) => [
                styles.pillBtn,
                {
                  backgroundColor: isFullWidth ? theme.tintSoft : theme.backgroundElement,
                  borderColor: isFullWidth ? theme.tint : theme.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              {isFullWidth ? (
                <Minimize2 size={12} color={theme.tint} strokeWidth={2.1} />
              ) : (
                <Maximize2 size={12} color={theme.textSecondary} strokeWidth={2.1} />
              )}
              <ThemedText
                type="smallBold"
                style={{
                  fontSize: 11,
                  color: isFullWidth ? theme.tint : theme.textSecondary,
                }}
              >
                {isFullWidth ? '열로' : '전체 폭'}
              </ThemedText>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                isHidden
                  ? `${TODAY_SECTION_LABELS[id]} 보이기`
                  : `${TODAY_SECTION_LABELS[id]} 숨기기`
              }
              onPress={() => onToggleHidden(id)}
              style={({ pressed }) => [
                styles.miniBtn,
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

        <View style={styles.previewWrap} pointerEvents="none">
          {renderSection(id, revealIdx)}
        </View>
      </View>
    );
  }

  function renderDropIndicator(slot: WebSlotId, index: number) {
    if (!dragOverlay || !dropTarget) return null;
    if (dropTarget.slot !== slot || dropTarget.index !== index) return null;
    return (
      <View
        key={`drop-${slotKey(slot)}-${index}`}
        style={[styles.dropIndicator, { backgroundColor: theme.tint }]}
      />
    );
  }

  function renderSlotZone(
    slot: WebSlotId,
    items: TodaySectionId[],
    label: string,
    emptyHint: string,
    isColumn: boolean,
  ) {
    const visibleItems = editingLayout
      ? items
      : items.filter((id) => !hidden.includes(id));

    if (!editingLayout && visibleItems.length === 0) {
      return null;
    }

    const isDropZoneActive = editingLayout && dropTarget?.slot === slot;

    return (
      <View
        key={slotKey(slot)}
        ref={(node) => {
          zoneRefs.current[slotKey(slot)] = node as unknown as HTMLElement | null;
        }}
        style={[
          isColumn ? styles.column : styles.fullWidthZone,
          editingLayout && [
            styles.editZone,
            {
              borderColor: isDropZoneActive ? theme.tint : theme.border,
              backgroundColor: isDropZoneActive ? theme.tintSoft : 'transparent',
            },
          ],
        ]}
      >
        {editingLayout ? (
          <View style={styles.zoneHeader}>
            <ThemedText
              type="smallBold"
              style={{
                fontSize: 11,
                color: isDropZoneActive ? theme.tint : theme.textSecondary,
              }}
            >
              {label}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
              {items.length}개
            </ThemedText>
          </View>
        ) : null}

        {items.length === 0 && editingLayout ? (
          <View style={styles.emptyZone}>
            {renderDropIndicator(slot, 0)}
            <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12 }}>
              {emptyHint}
            </ThemedText>
          </View>
        ) : (
          <View style={styles.slotStack}>
            {visibleItems.map((id, idx) => (
              <View key={id} style={styles.itemSlotWrap}>
                {renderDropIndicator(slot, idx)}
                {renderCard(id, slot, idx, visibleItems.length)}
              </View>
            ))}
            {renderDropIndicator(slot, visibleItems.length)}
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={[styles.boardRoot, editingLayout && styles.noSelect]}>
      {editingLayout ? (
        <View
          style={[
            styles.boardControlsBar,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.controlsLeft}>
            <View style={styles.colSwitcherGroup}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                열 수
              </ThemedText>
              <View
                style={[
                  styles.colSegmented,
                  { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
                ]}
              >
                {(
                  [
                    { count: 2 as const, label: '2열', Icon: Columns2 },
                    { count: 3 as const, label: '3열', Icon: Columns3 },
                  ] as const
                ).map(({ count, label, Icon }) => {
                  const active = webBoard.columnCount === count;
                  return (
                    <Pressable
                      key={count}
                      accessibilityRole="button"
                      onPress={() => onSetColumnCount(count)}
                      style={[
                        styles.colSegBtn,
                        active && { backgroundColor: theme.tint },
                      ]}
                    >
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
                        }}
                      >
                        {label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.colSwitcherGroup}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                날씨 표시
              </ThemedText>
              <View
                style={[
                  styles.colSegmented,
                  { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
                ]}
              >
                {(
                  [
                    { mode: 'header' as const, label: '상단', Icon: CloudSun },
                    { mode: 'block' as const, label: '블럭', Icon: LayoutGrid },
                  ] as const
                ).map(({ mode, label, Icon }) => {
                  const active = webWeatherMode === mode;
                  return (
                    <Pressable
                      key={mode}
                      accessibilityRole="button"
                      onPress={() => onSetWebWeatherMode(mode)}
                      style={[
                        styles.colSegBtn,
                        active && { backgroundColor: theme.tint },
                      ]}
                    >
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
                        }}
                      >
                        {label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.colSwitcherGroup}>
              <ThemedText type="smallBold" themeColor="textSecondary">
                상단 요약
              </ThemedText>
              <View
                style={[
                  styles.colSegmented,
                  { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
                ]}
              >
                {(
                  [
                    { show: true, label: '표시' },
                    { show: false, label: '숨김' },
                  ] as const
                ).map(({ show, label }) => {
                  const active = webShowSummary === show;
                  return (
                    <Pressable
                      key={label}
                      accessibilityRole="button"
                      onPress={() => onSetWebShowSummary(show)}
                      style={[
                        styles.colSegBtn,
                        active && { backgroundColor: theme.tint },
                      ]}
                    >
                      <ThemedText
                        type="smallBold"
                        style={{
                          fontSize: 12,
                          color: active ? theme.onTint : theme.textSecondary,
                        }}
                      >
                        {label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            손잡이를 끌어 열·순서·전체 너비 영역을 자유롭게 바꾸세요.
          </ThemedText>
        </View>
      ) : null}

      {/* 상단 전체 너비 영역 */}
      {renderSlotZone(
        'top',
        webBoard.top,
        '상단 전체 너비',
        '여기에 카드를 놓으면 맨 위 전체 너비로 배치돼요',
        false,
      )}

      {/* 컬럼 영역 (2열 또는 3열, 세로 빈틈 없음) */}
      <View style={styles.columnsRow}>
        {effectiveCols.map((colItems, colIdx) =>
          renderSlotZone(
            colIdx as 0 | 1 | 2,
            colItems,
            `${colIdx + 1}열`,
            '이 열에 카드를 끌어다 놓으세요',
            true,
          ),
        )}
      </View>

      {/* 하단 전체 너비 영역 */}
      {renderSlotZone(
        'bottom',
        webBoard.bottom,
        '하단 전체 너비',
        '여기에 카드를 놓으면 맨 아래 전체 너비로 배치돼요',
        false,
      )}

      {/* 드래그 중인 카드의 플로팅 미리보기 */}
      {Platform.OS === 'web' && dragOverlay ? (
        <View
          pointerEvents="none"
          style={[
            styles.floatingGhost,
            {
              left: dragOverlay.x - dragOverlay.offsetX,
              top: dragOverlay.y - dragOverlay.offsetY,
              width: dragOverlay.width,
              backgroundColor: theme.backgroundElement,
              borderColor: theme.tint,
            },
          ]}
        >
          <GripVertical size={15} color={theme.tint} strokeWidth={2.2} />
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            {TODAY_SECTION_LABELS[dragOverlay.id]}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={{ marginLeft: 'auto' }}>
            원하는 위치에 놓으세요
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  boardRoot: {
    gap: Spacing.three,
  },
  noSelect: {
    userSelect: 'none',
    WebkitUserSelect: 'none',
  } as unknown as ViewStyle,
  boardControlsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.large,
    borderWidth: 1,
  },
  controlsLeft: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.three,
  },
  colSwitcherGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  colSegmented: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 2,
  },
  colSegBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.small + 2,
  },
  columnsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  column: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
  },
  fullWidthZone: {
    width: '100%',
    gap: Spacing.two,
  },
  editZone: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: Radius.large,
    padding: Spacing.two,
    minHeight: 74,
  },
  zoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  emptyZone: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.two,
  },
  slotStack: {
    gap: Spacing.three,
  },
  itemSlotWrap: {
    gap: Spacing.two,
  },
  cardWrap: {
    width: '100%',
  },
  editCard: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 18,
    padding: Spacing.two,
    gap: Spacing.two,
  },
  editToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.one + 2,
    paddingHorizontal: 2,
  },
  dragHandle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: Radius.small,
    cursor: 'grab',
    userSelect: 'none',
  } as unknown as ViewStyle,
  toolbarControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 4,
  },
  miniBtn: {
    width: 26,
    height: 26,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtn: {
    height: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: Radius.small,
    borderWidth: 1,
  },
  previewWrap: {
    width: '100%',
  },
  dropIndicator: {
    height: 4,
    borderRadius: Radius.full,
    width: '100%',
  },
  floatingGhost: {
    position: 'fixed',
    zIndex: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Radius.large,
    borderWidth: 2,
    boxShadow: '0 16px 36px rgba(0, 0, 0, 0.28)',
    opacity: 0.96,
  } as unknown as ViewStyle,
});
