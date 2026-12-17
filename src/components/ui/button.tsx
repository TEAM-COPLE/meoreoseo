import type { ReactNode } from "react";
import {
    ActivityIndicator,
    Platform,
    Pressable,
    StyleSheet,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { ThemedText } from "@/components/themed-text";
import { getGlassSurfaceStyle } from "@/components/ui/glass-surface";
import { Radius, Spacing } from "@/constants/theme";
import { useResponsive } from "@/hooks/use-responsive";
import { useTheme, useThemeMode } from "@/hooks/use-theme";

type Props = {
  label: string;
  onPress: () => void;
  /** primary: 주된 동작, secondary: 보조 동작, danger: 삭제처럼 되돌릴 수 없는 동작 */
  variant?: "primary" | "secondary" | "danger";
  size?: "medium" | "small";
  /** 버튼 왼쪽에 놓을 작은 아이콘 (색은 버튼 글자 색에 맞춰 넘겨준다) */
  icon?: ReactNode | ((color: string) => ReactNode);
  loading?: boolean;
  disabled?: boolean;
  /** 구글·카카오 버튼처럼 정해진 색을 써야 할 때만 넘긴다. variant 의 색보다 우선한다. */
  colors?: { background: string; text: string };
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "medium",
  icon,
  loading = false,
  disabled = false,
  colors,
  style,
}: Props) {
  const theme = useTheme();
  const responsive = useResponsive();
  const { resolvedScheme, isGlass } = useThemeMode();
  const inactive = disabled || loading;
  const glassSecondary =
    !colors && variant === "secondary" && isGlass
      ? getGlassSurfaceStyle(resolvedScheme, "pill")
      : null;

  const backgroundColor =
    colors?.background ??
    (variant === "primary"
      ? theme.tint
      : variant === "danger"
        ? theme.dangerSoft
        : theme.backgroundElement);
  const color =
    colors?.text ??
    (variant === "primary"
      ? theme.onTint
      : variant === "danger"
        ? theme.danger
        : theme.text);
  const renderedIcon = typeof icon === "function" ? icon(color) : icon;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === "medium" && { minHeight: responsive.buttonHeight },
        isGlass && size === "medium" && styles.glassBase,
        size === "small" && styles.small,
        glassSecondary,
        isGlass &&
          !colors &&
          variant === "primary" &&
          styles.glassPrimaryShadow,
        {
          backgroundColor: glassSecondary?.backgroundColor ?? backgroundColor,
          borderColor:
            glassSecondary?.borderColor ??
            (!colors && variant === "secondary" ? theme.border : "transparent"),
          borderWidth: !colors && variant === "secondary" ? 1 : 0,
          opacity: inactive ? 0.5 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <View style={styles.content}>
          {renderedIcon}
          <ThemedText
            type={size === "small" ? "smallBold" : "default"}
            numberOfLines={1}
            style={[
              { color },
              styles.label,
              variant === "primary" && styles.primaryLabel,
            ]}
          >
            {label}
          </ThemedText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 46,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    alignItems: "center",
    justifyContent: "center",
  },
  glassBase: {
    borderRadius: 16,
  },
  glassPrimaryShadow:
    Platform.OS === "web"
      ? {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 6,
        }
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.18,
          shadowRadius: 14,
          elevation: 4,
        },
  small: {
    minHeight: 34,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.full,
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  label: {
    flexShrink: 1,
    includeFontPadding: false,
  },
  primaryLabel: {
    fontWeight: "700",
  },
});
