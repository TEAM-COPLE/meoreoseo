import { Calendar, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { formatDate } from '@/lib/dates';

import { openDatePicker } from './date-picker-modal';

type Props = {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  /** true 면 "날짜 없음"으로 되돌릴 수 있다 */
  clearable?: boolean;
};

/** 날짜를 고르는 입력 칸. 누르면 달력 팝업이 열린다. */
export function DateField({ label, value, onChange, clearable = false }: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassInput = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : null;

  async function handleOpen() {
    const res = await openDatePicker({
      title: label,
      initialDate: value,
      allowClear: clearable && value !== null,
      clearLabel: '날짜 없음',
    });
    if (res.kind === 'select') {
      onChange(res.iso);
    } else if (res.kind === 'clear') {
      onChange(null);
    }
  }

  return (
    <View style={styles.wrapper}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>

      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} 고르기`}
          onPress={handleOpen}
          style={({ pressed }) => [
            styles.field,
            glassInput,
            {
              backgroundColor: glassInput?.backgroundColor ?? theme.backgroundElement,
              borderColor: glassInput?.borderColor ?? theme.border,
              opacity: pressed ? 0.78 : 1,
            },
          ]}>
          <Calendar size={16} color={theme.textSecondary} strokeWidth={1.8} />
          <ThemedText type="default" themeColor={value ? 'text' : 'textSecondary'}>
            {value ? formatDate(value) : '날짜 없음'}
          </ThemedText>
        </Pressable>

        {clearable && value ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="날짜 지우기"
            hitSlop={8}
            onPress={() => onChange(null)}
            style={({ pressed }) => [styles.clearButton, { opacity: pressed ? 0.7 : 1 }]}>
            <X size={14} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="small" themeColor="textSecondary">
              지우기
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  field: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
