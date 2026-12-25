import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { contrastTextColor, dotBorderColor } from '@/lib/tags';

type Option<T> = {
  value: T;
  label: string;
  icon?: LucideIcon;
  /** 지정하면 라벨 앞에 색깔 점을 표시하고, 선택 시 해당 색으로 강조한다. */
  dotColor?: string;
};

type Props<T> = {
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
  /** true 면 항목이 많아도 줄바꿈 없이 한 줄에 균등 배치한다. */
  singleLine?: boolean;
};

/**
 * 공부 탭 상단과 통일된 1줄 통합 세그먼트 탭 바.
 * - 5개 이하 선택지(또는 singleLine)는 하나의 둥근 트랙 안에 균등 1줄로 깔끔하게 배치한다.
 * - 6개 이상(태그 필터 등)은 같은 트랙 스타일 안에서 자연스럽게 줄바꿈된다.
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  singleLine = false,
}: Props<T>) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { width } = useWindowDimensions();
  const glassTrack = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'pill') : null;

  const isOneLine = singleLine || options.length <= 5;
  const showIcons = width >= 540 || options.length <= 4;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
      ) : null}
      <View
        accessibilityRole="radiogroup"
        style={[
          styles.track,
          !isOneLine && styles.trackWrap,
          glassTrack,
          {
            backgroundColor: glassTrack?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassTrack?.borderColor ?? theme.border,
          },
        ]}>
        {options.map((option) => {
          const selected = option.value === value;
          const Icon = option.icon;
          const hasDot = Boolean(option.dotColor);
          const activeBg = option.dotColor ?? theme.tint;
          const fg = selected
            ? hasDot && option.dotColor
              ? contrastTextColor(option.dotColor)
              : theme.onTint
            : theme.textSecondary;

          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.item,
                isOneLine ? styles.itemOneLine : styles.itemWrap,
                // 한 줄에 7개 이상이면 좁은 휴대폰에서 글자가 잘리지 않게 양옆 여백을 줄인다.
                isOneLine && options.length > 6 && styles.itemTight,
                selected && { backgroundColor: activeBg },
                { opacity: pressed ? 0.78 : 1 },
              ]}>
              {option.dotColor && !selected ? (
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: option.dotColor,
                      borderColor: dotBorderColor(resolvedScheme),
                    },
                  ]}
                />
              ) : null}
              {Icon && showIcons ? <Icon size={13} color={fg} strokeWidth={2} /> : null}
              <ThemedText
                type={selected ? 'smallBold' : 'small'}
                numberOfLines={1}
                adjustsFontSizeToFit={isOneLine}
                minimumFontScale={0.78}
                style={[styles.label, { color: fg }]}>
                {option.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  trackWrap: {
    flexWrap: 'wrap',
    gap: 4,
    padding: 4,
  },
  item: {
    minHeight: 34,
    borderRadius: Radius.small + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  itemOneLine: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 6,
  },
  itemTight: {
    paddingHorizontal: 1,
  },
  itemWrap: {
    paddingHorizontal: 10,
  },
  label: {
    fontSize: 12,
    includeFontPadding: false,
    textAlign: 'center',
    flexShrink: 1,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 0.75,
  },
});
