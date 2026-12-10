import { Clock, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import { openTimePicker } from './time-picker-modal';

function parseHHMM(value: string): { hour: number; minute: number } | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

function formatHHMM(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function formatDisplayTime(value: string): string {
  const parsed = parseHHMM(value);
  if (!parsed) return '';
  const period = parsed.hour < 12 ? '오전' : '오후';
  const h12 = parsed.hour === 0 ? 12 : parsed.hour > 12 ? parsed.hour - 12 : parsed.hour;
  return `${period} ${h12}:${String(parsed.minute).padStart(2, '0')}`;
}

function plusOneHour(hour: number, minute: number): { hour: number; minute: number } {
  if (hour < 23) return { hour: hour + 1, minute };
  return { hour: 23, minute: 59 };
}

function minusOneHour(hour: number, minute: number): { hour: number; minute: number } {
  if (hour > 0) return { hour: hour - 1, minute };
  return { hour: 0, minute: 0 };
}

/**
 * 일정 시작·종료 시간을 버튼으로 고르는 입력 필드.
 * 버튼을 누르면 시간 다이얼 팝업이 열리며, 시작을 비우면 하루 종일 일정이 된다.
 */
export function TimeRangeField({
  start,
  end,
  onChangeStart,
  onChangeEnd,
}: {
  /** '' 또는 'HH:MM' */
  start: string;
  /** '' 또는 'HH:MM' */
  end: string;
  onChangeStart: (next: string) => void;
  onChangeEnd: (next: string) => void;
}) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassInput = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : null;
  const fieldBg = glassInput?.backgroundColor ?? theme.backgroundElement;
  const fieldBorder = glassInput?.borderColor ?? theme.border;
  const startParsed = parseHHMM(start);
  const endParsed = parseHHMM(end);

  async function pickStart() {
    const initial = startParsed ?? { hour: 9, minute: 0 };
    const res = await openTimePicker({
      title: '시작 시간',
      initialHour: initial.hour,
      initialMinute: initial.minute,
      allowClear: startParsed !== null,
      clearLabel: '하루 종일',
    });
    if (res.kind === 'select') {
      onChangeStart(formatHHMM(res.hour, res.minute));
    } else if (res.kind === 'clear') {
      onChangeStart('');
      onChangeEnd('');
    }
  }

  async function pickEnd() {
    const initial =
      endParsed ??
      (startParsed ? plusOneHour(startParsed.hour, startParsed.minute) : { hour: 10, minute: 0 });
    const res = await openTimePicker({
      title: '종료 시간',
      initialHour: initial.hour,
      initialMinute: initial.minute,
      allowClear: endParsed !== null,
      clearLabel: '비우기',
    });
    if (res.kind === 'select') {
      const nextEnd = formatHHMM(res.hour, res.minute);
      if (!startParsed) {
        const defaultStart =
          res.hour > 9 || (res.hour === 9 && res.minute > 0)
            ? { hour: 9, minute: 0 }
            : minusOneHour(res.hour, res.minute);
        onChangeStart(formatHHMM(defaultStart.hour, defaultStart.minute));
      }
      onChangeEnd(nextEnd);
    } else if (res.kind === 'clear') {
      onChangeEnd('');
    }
  }

  function clearAll() {
    onChangeStart('');
    onChangeEnd('');
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary">
          시간 (비우면 하루 종일)
        </ThemedText>
        {start ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="하루 종일로 바꾸기"
            hitSlop={8}
            onPress={clearAll}
            style={({ pressed }) => [styles.clearAllBtn, { opacity: pressed ? 0.7 : 1 }]}>
            <X size={13} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="small" themeColor="textSecondary">
              하루 종일
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="시작 시간 선택"
          onPress={pickStart}
          style={({ pressed }) => [
            styles.timeBtn,
            glassInput,
            {
              backgroundColor: fieldBg,
              borderColor: fieldBorder,
              opacity: pressed ? 0.78 : 1,
            },
          ]}>
          <ThemedText type="small" themeColor="textSecondary">
            시작
          </ThemedText>
          <View style={styles.timeValueRow}>
            <Clock
              size={15}
              color={startParsed ? theme.tint : theme.textSecondary}
              strokeWidth={1.9}
            />
            <ThemedText
              type="smallBold"
              numberOfLines={1}
              style={[
                styles.timeValueText,
                { color: startParsed ? theme.text : theme.textSecondary },
              ]}>
              {startParsed ? formatDisplayTime(start) : '하루 종일'}
            </ThemedText>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="종료 시간 선택"
          onPress={pickEnd}
          style={({ pressed }) => [
            styles.timeBtn,
            glassInput,
            {
              backgroundColor: fieldBg,
              borderColor: fieldBorder,
              opacity: pressed ? 0.78 : 1,
            },
          ]}>
          <ThemedText type="small" themeColor="textSecondary">
            종료
          </ThemedText>
          <View style={styles.timeValueRow}>
            <Clock
              size={15}
              color={endParsed ? theme.tint : theme.textSecondary}
              strokeWidth={1.9}
            />
            <ThemedText
              type="smallBold"
              numberOfLines={1}
              style={[
                styles.timeValueText,
                { color: endParsed ? theme.text : theme.textSecondary },
              ]}>
              {endParsed ? formatDisplayTime(end) : '없음'}
            </ThemedText>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  timeBtn: {
    flex: 1,
    minHeight: 54,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 4,
    justifyContent: 'center',
  },
  timeValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeValueText: {
    fontVariant: ['tabular-nums'],
  },
});
