import type { LucideIcon } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { getGlassSurfaceStyle } from "@/components/ui/glass-surface";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme, useThemeMode } from "@/hooks/use-theme";
import { contrastTextColor, dotBorderColor } from "@/lib/tags";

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
  /** true 면 줄바꿈 없이 한 줄에 균등 배치한다. */
  singleLine?: boolean;
};

/** 여러 선택지 중 하나를 고르는 버튼 묶음. 선택지가 많으면 다음 줄로 넘어간다. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  singleLine = false,
}: Props<T>) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassPill = isGlass ? getGlassSurfaceStyle(resolvedScheme, "pill") : null;

  return (
    <View style={styles.wrapper}>
      {label ? (
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
      ) : null}
      <View
        style={[styles.row, singleLine && styles.rowSingleLine]}
        accessibilityRole="radiogroup"
      >
        {options.map((option) => {
          const selected = option.value === value;
          const Icon = option.icon;
          const hasDot = Boolean(option.dotColor);
          const bg = selected
            ? (option.dotColor ?? theme.tint)
            : theme.backgroundElement;
          const border = selected
            ? (option.dotColor ?? theme.tint)
            : theme.border;
          const fg = selected
            ? hasDot && option.dotColor
              ? contrastTextColor(option.dotColor)
              : theme.onTint
            : theme.text;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.chip,
                singleLine && styles.chipSingleLine,
                !selected && glassPill,
                {
                  backgroundColor: selected
                    ? bg
                    : (glassPill?.backgroundColor ?? bg),
                  borderColor: selected
                    ? border
                    : (glassPill?.borderColor ?? border),
                  borderWidth: 1,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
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
              {Icon ? <Icon size={14} color={fg} strokeWidth={1.9} /> : null}
              <ThemedText
                type="small"
                numberOfLines={singleLine ? 1 : undefined}
                adjustsFontSizeToFit={singleLine}
                minimumFontScale={0.75}
                style={[singleLine && styles.labelSingleLine, { color: fg }]}
              >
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
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  rowSingleLine: {
    flexWrap: "nowrap",
    gap: 6,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: Spacing.three - 2,
    borderRadius: Radius.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  chipSingleLine: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    paddingHorizontal: 8,
    gap: 4,
  },
  labelSingleLine: {
    flexShrink: 1,
    textAlign: "center",
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: 0.75,
  },
});
