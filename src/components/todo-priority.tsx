import { Flag, Flame } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';

export type TodoPriorityPalette = {
  label: string;
  /** 좌측 강조 띠 및 아이콘 포인트 색상 */
  accent: string;
  /** 배지 배경색 */
  pillBg: string;
  /** 배지 테두리색 */
  pillBorder: string;
  /** 배지 텍스트/아이콘색 */
  pillText: string;
  /** 카드/행 은은한 배경 포인트 */
  cardBg: string;
  /** 카드/행 테두리 포인트 */
  cardBorder: string;
};

/**
 * 할 일 중요도(1: 중요, 2: 매우 중요)에 대한 라이트/다크 컬러 팔레트를 반환한다.
 * 보통(0)은 null.
 */
export function getTodoPriorityPalette(
  priority: number,
  scheme: 'light' | 'dark',
): TodoPriorityPalette | null {
  if (priority === 2) {
    return scheme === 'dark'
      ? {
          label: '매우 중요',
          accent: '#F43F5E',
          pillBg: 'rgba(244, 63, 94, 0.18)',
          pillBorder: 'rgba(251, 113, 133, 0.45)',
          pillText: '#FDA4AF',
          cardBg: 'rgba(244, 63, 94, 0.09)',
          cardBorder: 'rgba(244, 63, 94, 0.28)',
        }
      : {
          label: '매우 중요',
          accent: '#EF4444',
          pillBg: '#FEE2E2',
          pillBorder: '#FCA5A5',
          pillText: '#DC2626',
          cardBg: 'rgba(239, 68, 68, 0.06)',
          cardBorder: 'rgba(239, 68, 68, 0.24)',
        };
  }
  if (priority === 1) {
    return scheme === 'dark'
      ? {
          label: '중요',
          accent: '#F59E0B',
          pillBg: 'rgba(245, 158, 11, 0.16)',
          pillBorder: 'rgba(251, 191, 36, 0.40)',
          pillText: '#FCD34D',
          cardBg: 'rgba(245, 158, 11, 0.07)',
          cardBorder: 'rgba(245, 158, 11, 0.24)',
        }
      : {
          label: '중요',
          accent: '#F59E0B',
          pillBg: '#FEF3C7',
          pillBorder: '#FCD34D',
          pillText: '#B45309',
          cardBg: 'rgba(245, 158, 11, 0.06)',
          cardBorder: 'rgba(245, 158, 11, 0.24)',
        };
  }
  return null;
}

/**
 * '중요'(앰버) / '매우 중요'(크림슨 레드) 디자인 포인트 배지.
 */
export function TodoPriorityBadge({
  priority,
  muted = false,
  compact = false,
}: {
  priority: number;
  muted?: boolean;
  compact?: boolean;
}) {
  const scheme = useColorScheme();
  const palette = getTodoPriorityPalette(priority, scheme);
  if (!palette) return null;

  const Icon = priority === 2 ? Flame : Flag;

  return (
    <View
      style={[
        styles.badge,
        compact && styles.badgeCompact,
        {
          backgroundColor: palette.pillBg,
          borderColor: palette.pillBorder,
          opacity: muted ? 0.5 : 1,
        },
      ]}>
      <Icon
        size={compact ? 10 : 11}
        color={palette.pillText}
        strokeWidth={2.3}
      />
      <ThemedText
        type="smallBold"
        style={[
          styles.badgeText,
          compact && styles.badgeTextCompact,
          { color: palette.pillText },
        ]}>
        {palette.label}
      </ThemedText>
    </View>
  );
}

/**
 * 할 일 추가/수정 폼에서 중요도를 색상 포인트와 함께 선택하는 피커.
 */
export function TodoPriorityPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const items = [
    { value: 0, label: '보통' },
    { value: 1, label: '중요' },
    { value: 2, label: '매우 중요' },
  ] as const;

  return (
    <View style={styles.pickerWrap}>
      <ThemedText type="smallBold" themeColor="textSecondary">
        중요도
      </ThemedText>
      <View style={styles.pickerRow}>
        {items.map((item) => {
          const active = value === item.value;
          const palette = getTodoPriorityPalette(item.value, scheme);
          const Icon = item.value === 2 ? Flame : item.value === 1 ? Flag : null;

          const bg = active
            ? palette
              ? palette.pillBg
              : theme.tint
            : theme.backgroundSelected;
          const border = active
            ? palette
              ? palette.accent
              : theme.tint
            : theme.border;
          const textColor = active
            ? palette
              ? palette.pillText
              : theme.onTint
            : palette
              ? palette.pillText
              : theme.textSecondary;

          return (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(item.value)}
              style={({ pressed }) => [
                styles.pickerBtn,
                {
                  backgroundColor: bg,
                  borderColor: border,
                  borderWidth: active ? 1.5 : 1,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              {Icon ? <Icon size={13} color={textColor} strokeWidth={2.2} /> : null}
              <ThemedText
                type="smallBold"
                style={{ color: textColor, fontSize: 13 }}>
                {item.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  badgeCompact: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 14,
  },
  badgeTextCompact: {
    fontSize: 10,
    lineHeight: 13,
  },
  pickerWrap: {
    gap: Spacing.one + 2,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  pickerBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: Radius.medium,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: Spacing.two,
  },
});
