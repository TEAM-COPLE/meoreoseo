import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { groupNumbers, type DraftExercise } from '@/lib/gym-draft';

import { GroupBadge, IconButton, Sheet } from './common';

const ROW_HEIGHT = 56;

type Drag = { key: string; from: number; startY: number; moved: number };

/** 종목 순서 바꾸기. 왼쪽 손잡이를 끌거나 화살표를 누른다. */
export function ReorderSheet({
  exercises,
  onMove,
  onClose,
}: {
  exercises: readonly DraftExercise[];
  onMove: (key: string, index: number) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [drag, setDrag] = useState<Drag | null>(null);
  const groups = groupNumbers(exercises);
  const last = exercises.length - 1;
  /** 끌고 있는 줄이 지금 손을 떼면 들어갈 자리 */
  const targetOf = ({ from, moved }: Drag) =>
    Math.min(last, Math.max(0, from + Math.round(moved / ROW_HEIGHT)));
  const target = drag ? targetOf(drag) : null;

  /** 끌고 있는 줄이 지나간 줄들은 한 칸씩 비켜 준다. */
  function shiftOf(index: number): number {
    if (!drag || target === null) return 0;
    if (index === drag.from) return drag.moved;
    if (index > drag.from && index <= target) return -ROW_HEIGHT;
    if (index < drag.from && index >= target) return ROW_HEIGHT;
    return 0;
  }

  return (
    <Sheet
      title="순서 바꾸기"
      onClose={onClose}
      scroll={false}
      footer={<Button label="다 했어요" onPress={onClose} />}>
      <ScrollView
        scrollEnabled={drag === null}
        showsVerticalScrollIndicator={false}
        style={styles.scroll}>
        {exercises.map((entry, index) => {
          const dragging = drag?.key === entry.key;
          return (
            <View
              key={entry.key}
              style={[
                styles.row,
                {
                  backgroundColor: dragging ? theme.backgroundSelected : 'transparent',
                  borderBottomColor: theme.border,
                  transform: [{ translateY: shiftOf(index) }],
                  zIndex: dragging ? 2 : 1,
                },
              ]}>
              <View
                accessibilityLabel={`${entry.name} 끌어서 옮기기`}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(event) => {
                  setDrag({
                    key: entry.key,
                    from: index,
                    startY: event.nativeEvent.pageY,
                    moved: 0,
                  });
                  // true 를 돌려주면 안드로이드에서 목록 스크롤이 끌기를 빼앗아 가지 않는다.
                  return true;
                }}
                onResponderMove={(event) => {
                  const { pageY } = event.nativeEvent;
                  setDrag((current) => current && { ...current, moved: pageY - current.startY });
                }}
                onResponderRelease={(event) => {
                  if (drag) {
                    // 빠르게 끌면 화면이 따라오기 전에 손을 떼므로, 뗀 자리로 다시 계산한다.
                    const moved = event.nativeEvent.pageY - drag.startY;
                    const to = targetOf({ ...drag, moved });
                    if (to !== drag.from) onMove(drag.key, to);
                  }
                  setDrag(null);
                }}
                onResponderTerminate={() => setDrag(null)}
                style={[styles.handle, NO_TOUCH_SCROLL]}>
                <GripVertical size={18} color={theme.textSecondary} strokeWidth={2} />
              </View>
              <View style={styles.text}>
                <ThemedText type="smallBold" numberOfLines={1}>
                  {entry.name}
                </ThemedText>
                {entry.group ? <GroupBadge group={groups.get(entry.group) ?? 1} /> : null}
              </View>
              <IconButton
                icon={ChevronUp}
                label={`${entry.name} 위로`}
                plain
                disabled={index === 0}
                onPress={() => onMove(entry.key, index - 1)}
              />
              <IconButton
                icon={ChevronDown}
                label={`${entry.name} 아래로`}
                plain
                disabled={index === last}
                onPress={() => onMove(entry.key, index + 1)}
              />
            </View>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

/** 휴대폰 브라우저에서 손잡이를 끌 때 화면이 함께 움직이지 않게 한다. */
const NO_TOUCH_SCROLL = { touchAction: 'none', cursor: 'grab' } as unknown as ViewStyle;

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.small,
  },
  handle: {
    width: 38,
    height: ROW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
