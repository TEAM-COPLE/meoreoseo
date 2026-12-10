import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { Radius, Spacing } from "@/constants/theme";
import { useColorScheme, useTheme } from "@/hooks/use-theme";
import {
    WEEKDAY_LABELS,
    dayOf,
    monthGrid,
    todayISO,
    type YearMonth,
} from "@/lib/dates";
import { dotBorderColor, ensureVisibleColor } from "@/lib/tags";

import { MonthSwitcher } from "./month-switcher";

type Props = {
  /** 지금 보여주는 달 */
  month: YearMonth;
  onChangeMonth: (month: YearMonth) => void;
  /** 선택된 날짜 ('YYYY-MM-DD') */
  selected?: string | null;
  onSelect: (iso: string) => void;
  /** 점으로 표시할 날짜들 (예: 일정이 있는 날) */
  marks?: ReadonlySet<string>;
  /** 날짜마다 찍을 점의 색들 (예: 그날 일정·할 일의 태그 색). 최대 6개(3×2)까지 보인다. */
  markColors?: ReadonlyMap<string, readonly string[]>;
};

const MAX_DOTS = 6;
const DOTS_PER_ROW = 3;

/** 한 달짜리 달력. 일정 화면과 날짜 고르기에서 함께 쓴다. */
export function MonthCalendar({
  month,
  onChangeMonth,
  selected,
  onSelect,
  marks,
  markColors,
}: Props) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const today = todayISO();
  const weeks = monthGrid(month);

  return (
    <View style={styles.wrapper}>
      <MonthSwitcher month={month} onChange={onChangeMonth} />

      <View style={styles.week}>
        {WEEKDAY_LABELS.map((label) => (
          <View key={label} style={styles.cell}>
            <ThemedText type="small" themeColor="textSecondary">
              {label}
            </ThemedText>
          </View>
        ))}
      </View>

      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.week}>
          {week.map((iso, dayIndex) => {
            if (!iso) return <View key={dayIndex} style={styles.cell} />;

            const isSelected = iso === selected;
            const isToday = iso === today;
            const cellSurface: "light" | "dark" = isSelected
              ? scheme === "dark"
                ? "light"
                : "dark"
              : scheme;
            const dotRing = dotBorderColor(cellSurface);
            const dayColors = markColors
              ? (markColors.get(iso) ?? []).slice(0, MAX_DOTS)
              : null;
            const firstRow = dayColors ? dayColors.slice(0, DOTS_PER_ROW) : [];
            const secondRow = dayColors
              ? dayColors.slice(DOTS_PER_ROW, MAX_DOTS)
              : [];
            return (
              <View key={iso} style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${month.month + 1}월 ${dayOf(iso)}일`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => onSelect(iso)}
                  style={({ pressed }) => [
                    styles.day,
                    markColors && styles.dayWithDots,
                    isSelected && { backgroundColor: theme.tint },
                    !isSelected && isToday && { borderColor: theme.tint },
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText
                    type="small"
                    style={[
                      styles.dayText,
                      { color: isSelected ? theme.onTint : theme.text },
                    ]}
                  >
                    {dayOf(iso)}
                  </ThemedText>
                  {markColors ? (
                    <View style={styles.dotsGrid}>
                      {firstRow.length > 0 ? (
                        <View style={styles.dotsRow}>
                          {firstRow.map((color) => (
                            <View
                              key={color}
                              style={[
                                styles.colorMark,
                                {
                                  backgroundColor: ensureVisibleColor(
                                    color,
                                    cellSurface,
                                  ),
                                  borderColor: dotRing,
                                },
                              ]}
                            />
                          ))}
                        </View>
                      ) : null}
                      {secondRow.length > 0 ? (
                        <View style={styles.dotsRow}>
                          {secondRow.map((color) => (
                            <View
                              key={color}
                              style={[
                                styles.colorMark,
                                {
                                  backgroundColor: ensureVisibleColor(
                                    color,
                                    cellSurface,
                                  ),
                                  borderColor: dotRing,
                                },
                              ]}
                            />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.mark,
                        marks?.has(iso) && {
                          backgroundColor: isSelected
                            ? theme.onTint
                            : theme.tint,
                        },
                      ]}
                    />
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  week: {
    flexDirection: "row",
  },
  cell: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 2,
  },
  day: {
    width: 40,
    height: 40,
    borderRadius: Radius.medium,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  dayWithDots: {
    width: 42,
    height: 44,
    justifyContent: "flex-start",
    paddingTop: 3,
  },
  dayText: {
    lineHeight: 18,
  },
  pressed: {
    opacity: 0.7,
  },
  mark: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 1,
  },
  dotsGrid: {
    alignItems: "center",
    gap: 2,
    minHeight: 14,
    marginTop: 2,
  },
  dotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 2,
  },
  colorMark: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 0.8,
  },
});
