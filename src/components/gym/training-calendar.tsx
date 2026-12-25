import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MonthSwitcher } from '@/components/ui/month-switcher';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { formatDate, monthGrid, WEEKDAY_LABELS, type YearMonth } from '@/lib/dates';
import { formatVolume, sessionTotals, sessionUnit } from '@/lib/gym';
import type { GymHistory } from '@/lib/gym-history';

import { useLevelColors } from './body-map';

/** 색이 한 단계씩 바뀌는 하루 세트 수 */
const LEVELS = [1, 10, 18, 26] as const;

/** 언제 얼마나 운동했는지 한 달씩 보여 주는 달력. 날짜를 누르면 그날 한 운동이 나온다. */
export function TrainingCalendar({ history, today }: { history: GymHistory; today: string }) {
  const theme = useTheme();
  const { fills, inks } = useLevelColors();
  const stronger = useColorScheme() === 'dark' ? '밝을수록' : '진할수록';
  const [month, setMonth] = useState<YearMonth>(() => ({
    year: Number(today.slice(0, 4)),
    month: Number(today.slice(5, 7)) - 1,
  }));
  const [picked, setPicked] = useState<string | null>(null);

  const prefix = `${month.year}-${String(month.month + 1).padStart(2, '0')}`;
  const list = history.workouts.filter((workout) => workout.date.startsWith(prefix));
  const setsByDay = new Map<string, number>();
  for (const workout of list) {
    const { sets } = sessionTotals(workout.exercises);
    setsByDay.set(workout.date, (setsByDay.get(workout.date) ?? 0) + sets);
  }
  const pickedList = list.filter((workout) => workout.date === picked);

  return (
    <Card>
      <MonthSwitcher
        month={month}
        onChange={(next) => {
          setMonth(next);
          setPicked(null);
        }}
      />
      <View>
        <View style={styles.week}>
          {WEEKDAY_LABELS.map((label) => (
            <ThemedText key={label} type="small" themeColor="textSecondary" style={styles.weekday}>
              {label}
            </ThemedText>
          ))}
        </View>
        {monthGrid(month).map((week, index) => (
          <View key={index} style={styles.week}>
            {week.map((day, column) => {
              if (!day) return <View key={column} style={styles.cell} />;
              const sets = setsByDay.get(day) ?? 0;
              const level = setsByDay.has(day)
                ? Math.max(0, LEVELS.findLastIndex((start) => sets >= start))
                : -1;
              const number = Number(day.slice(8, 10));
              return (
                <Pressable
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={`${number}일 ${level >= 0 ? `${sets}세트` : '운동 안 함'}`}
                  onPress={() => setPicked(picked === day ? null : day)}
                  style={[
                    styles.cell,
                    styles.day,
                    {
                      backgroundColor: level >= 0 ? fills[level] : theme.backgroundSelected,
                      borderColor:
                        day === picked ? theme.text : day === today ? theme.tint : 'transparent',
                    },
                  ]}>
                  <ThemedText
                    type="small"
                    style={[
                      styles.number,
                      { color: level >= 0 ? inks[level] : theme.textSecondary },
                    ]}>
                    {number}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {picked ? (
        <View>
          <ThemedText type="smallBold">{formatDate(picked)}</ThemedText>
          {pickedList.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              이날은 헬스 기록이 없어요.
            </ThemedText>
          ) : (
            pickedList.map((workout) => {
              const totals = sessionTotals(workout.exercises);
              return (
                <Pressable
                  key={workout.id}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: '/gym/workout', params: { id: workout.id } })
                  }
                  style={({ pressed }) => [styles.workout, { opacity: pressed ? 0.6 : 1 }]}>
                  <View style={styles.flex}>
                    <ThemedText type="small" numberOfLines={1}>
                      {workout.title}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
                      {totals.exercises}종목 · {totals.sets}세트
                      {totals.volume > 0
                        ? ` · ${formatVolume(totals.volume, sessionUnit(workout.exercises))}`
                        : ''}
                    </ThemedText>
                  </View>
                  <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
                </Pressable>
              );
            })
          )}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {list.length > 0
            ? `이 달에 ${setsByDay.size}일 운동했어요. ${stronger} 세트를 많이 한 날이에요.`
            : '이 달에는 헬스 기록이 없어요.'}
        </ThemedText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  week: {
    flexDirection: 'row',
    gap: 4,
    marginBottom: 4,
  },
  weekday: {
    flex: 1,
    fontSize: 12,
    textAlign: 'center',
  },
  cell: {
    flex: 1,
    height: 36,
  },
  day: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.small,
    borderWidth: 1.5,
  },
  number: {
    fontSize: 13,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  workout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 6,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
});
