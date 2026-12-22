import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { openTagEditor } from '@/components/ui/tag-editor-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTags, type Tag } from '@/hooks/use-tags';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { tagColorValue, tagSoftBackground } from '@/lib/tags';

type Props = {
  /** 고른 태그 id (없으면 null) */
  value: string | null;
  onChange: (tagId: string | null) => void;
};

/**
 * 할 일·일정 양식의 "태그" 고르기.
 * "+ 새 태그"를 누르면 팝업으로 새 태그를 만들고,
 * 이미 만든 태그를 길게 누르면 팝업으로 이름·색을 바꾸거나 지울 수 있다.
 */
export function TagPicker({ value, onChange }: Props) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassPill = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'pill') : null;
  const neutralBg = (glassPill?.backgroundColor as string | undefined) ?? theme.backgroundElement;
  const neutralBorder = (glassPill?.borderColor as string | undefined) ?? theme.border;
  const tags = useTags();

  const list = tags.data ?? [];

  // 고른 태그가 지워졌으면 선택을 비운다(없는 태그로 저장되지 않게).
  useEffect(() => {
    if (value && tags.data && !tags.data.some((tag) => tag.id === value)) onChange(null);
  }, [value, tags.data, onChange]);

  async function handleOpenEditor(target: Tag | null) {
    const res = await openTagEditor({
      tag: target,
      usedColors: list.map((tag) => tag.color),
    });
    if (res.kind === 'saved' && target === null) {
      // 새로 만든 태그는 바로 고른다.
      onChange(res.tag.id);
    } else if (res.kind === 'deleted' && value === res.id) {
      onChange(null);
    }
  }

  return (
    <View style={styles.wrapper}>
      <ThemedText type="small" themeColor="textSecondary">
        태그 (선택)
      </ThemedText>

      <View style={styles.row} accessibilityRole="radiogroup">
        <Chip
          label="없음"
          selected={value === null}
          onPress={() => onChange(null)}
          background={value === null ? theme.tint : neutralBg}
          borderColor={value === null ? theme.tint : neutralBorder}
          textColor={value === null ? theme.onTint : theme.text}
        />
        {list.map((tag) => {
          const hex = tagColorValue(tag.color, scheme);
          const selected = tag.id === value;
          return (
            <Chip
              key={tag.id}
              label={tag.name}
              dot={selected ? undefined : hex}
              selected={selected}
              accessibilityHint="길게 누르면 태그를 고치거나 지울 수 있어요"
              onPress={() => onChange(tag.id)}
              onLongPress={() => handleOpenEditor(tag)}
              background={selected ? hex : tagSoftBackground(hex, scheme)}
              textColor={selected ? '#FFFFFF' : theme.text}
            />
          );
        })}
        <Chip
          label="＋ 새 태그"
          roundedRect
          onPress={() => handleOpenEditor(null)}
          background={neutralBg}
          borderColor={neutralBorder}
          textColor={theme.tint}
        />
      </View>

      {list.length > 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          태그를 길게 누르면 이름·색을 바꾸거나 지울 수 있어요.
        </ThemedText>
      ) : null}
    </View>
  );
}

function Chip({
  label,
  onPress,
  onLongPress,
  background,
  borderColor,
  textColor,
  selected,
  dot,
  roundedRect = false,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  onLongPress?: () => void;
  background: string;
  borderColor?: string;
  textColor: string;
  selected?: boolean;
  /** 이름 앞에 찍을 색 점 */
  dot?: string;
  /** 액션 버튼(예: ＋ 새 태그)용 라운드 사각형 스타일 */
  roundedRect?: boolean;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      accessibilityRole={selected === undefined ? 'button' : 'radio'}
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [
        styles.chip,
        roundedRect && styles.actionChip,
        {
          backgroundColor: background,
          borderColor: borderColor ?? 'transparent',
          borderWidth: borderColor ? 1 : 0,
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      <ThemedText type="small" numberOfLines={1} style={{ color: textColor }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    minHeight: 36,
    maxWidth: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingHorizontal: Spacing.three - 2,
    borderRadius: Radius.full,
  },
  actionChip: {
    borderRadius: Radius.small + 2,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
});
