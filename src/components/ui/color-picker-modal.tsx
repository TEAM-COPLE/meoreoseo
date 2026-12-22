import { Check, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import {
  TAG_COLORS,
  TAG_COLOR_KEYS,
  contrastTextColor,
  dotBorderColor,
  tagColorValue,
  type TagColor,
} from '@/lib/tags';

function matchPresetKey(value: string | null): TagColor | null {
  if (!value) return null;
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if ((TAG_COLOR_KEYS as string[]).includes(lower)) {
    return lower as TagColor;
  }
  const upper = trimmed.toUpperCase();
  for (const key of TAG_COLOR_KEYS) {
    if (
      TAG_COLORS[key].light.toUpperCase() === upper ||
      TAG_COLORS[key].dark.toUpperCase() === upper
    ) {
      return key;
    }
  }
  return null;
}

/**
 * 일정 · 태그 · 과목 양식에서 공통으로 쓰는 지정 색상 팔레트 선택 필드.
 * 다크·라이트·글래스 어디서나 가독성이 보장되는 10가지 지정 색상만 선택할 수 있다.
 */
export function ColorPickerField({
  label,
  value,
  allowReset = false,
  resetLabel = '기본색',
  onChange,
  onReset,
}: {
  label: string;
  /** 호환성을 위해 남겨둔 선택 속성 (미사용) */
  popupTitle?: string;
  /** 현재 색 (#RRGGBB 또는 색 이름). null 이면 기본색 상태 */
  value: string | null;
  /** 호환성을 위해 남겨둔 선택 속성 (미사용) */
  fallbackColor?: string;
  /** 호환성을 위해 남겨둔 선택 속성 (미사용) */
  placeholder?: string;
  /** true 면 '기본색'으로 초기화하는 버튼을 함께 제공 */
  allowReset?: boolean;
  resetLabel?: string;
  onChange: (hex: string) => void;
  onReset?: () => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const selectedKey = matchPresetKey(value);
  const ringColor = dotBorderColor(scheme);

  return (
    <View style={styles.fieldWrap}>
      <View style={styles.labelRow}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
          {selectedKey ? ` · ${TAG_COLORS[selectedKey].label}` : ''}
        </ThemedText>

        {allowReset && value !== null && onReset ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label} 초기화`}
            hitSlop={8}
            onPress={onReset}
            style={({ pressed }) => [styles.clearButton, { opacity: pressed ? 0.7 : 1 }]}>
            <X size={13} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="small" themeColor="textSecondary">
              {resetLabel}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.swatchGrid} accessibilityRole="radiogroup">
        {[TAG_COLOR_KEYS.slice(0, 5), TAG_COLOR_KEYS.slice(5, 10)].map((row, rowIdx) => (
          <View key={rowIdx} style={styles.swatchRow}>
            {row.map((key) => {
              const selected = selectedKey === key;
              const displayHex = tagColorValue(key, scheme);
              // Supabase events.color 제약(^#[0-9A-Fa-f]{6}$)과 다크·라이트 가독성을 모두 만족하는 프리셋 HEX 저장
              const presetHex = TAG_COLORS[key].light;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  accessibilityLabel={TAG_COLORS[key].label}
                  accessibilityState={{ selected }}
                  onPress={() => onChange(presetHex)}
                  style={({ pressed }) => [
                    styles.swatch,
                    {
                      backgroundColor: displayHex,
                      borderColor: selected ? theme.text : ringColor,
                      borderWidth: selected ? 2 : 1,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}>
                  {selected ? (
                    <Check size={15} color={contrastTextColor(displayHex)} strokeWidth={2.8} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fieldWrap: {
    gap: Spacing.two,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  swatchGrid: {
    gap: 8,
  },
  swatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
