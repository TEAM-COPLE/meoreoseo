import { router } from 'expo-router';
import {
  ArrowLeft,
  Award,
  CheckSquare,
  Flame,
  Timer,
  Wallet,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ProgressBar, SubjectDot } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { Card, Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Radius, Spacing } from '@/constants/theme';
import { useMonthlyBudget } from '@/hooks/use-budget';
import { streakOf, useHabitLogs, useHabits } from '@/hooks/use-habits';
import { useStudySessions, useStudySubjects } from '@/hooks/use-study';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { useTodos } from '@/hooks/use-todos';
import { useTransactions } from '@/hooks/use-transactions';
import { addDays, monthRange, yearMonthOf } from '@/lib/dates';
import { useFlightPassport } from '@/lib/flight-passport';
import { formatWon } from '@/lib/format';
import { formatDuration, sumSeconds, totalsBySubject } from '@/lib/study';
import { tagColorValue } from '@/lib/tags';

type Period = 'week' | 'month';

const PERIOD_OPTIONS = [
  { value: 'week', label: '최근 7일 (주간)' },
  { value: 'month', label: '이번 달 (월간)' },
] as const;

function goBack() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

/**
 * 주간 · 월간 통합 회고 리포트.
 * 공부 · 할 일 · 습관 · 가계부 · 비행 마일리지를 한 화면에서 요약해 보여준다.
 */
export default function ReportScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const today = useTodayISO();
  const [period, setPeriod] = useState<Period>('week');

  const month = yearMonthOf(today);
  const { start: monthStart, end: monthEnd } = monthRange(month);
  const weekStart = addDays(today, -6);

  const rangeStart = period === 'week' ? weekStart : monthStart;
  const rangeEnd = period === 'week' ? today : monthEnd;
  const dayCount = period === 'week' ? 7 : Math.max(1, Number(today.slice(8, 10)) || 1);

  const sessions = useStudySessions(rangeStart, rangeEnd);
  const subjects = useStudySubjects();
  const todos = useTodos(true);
  const habits = useHabits();
  const habitLogs = useHabitLogs();
  const transactions = useTransactions(month);
  const { budget } = useMonthlyBudget();
  const { passport } = useFlightPassport();

  // 공부 요약
  const totalStudySec = sumSeconds(sessions.data ?? []);
  const avgStudySec = Math.round(totalStudySec / dayCount);
  const subjectById = useMemo(
    () => new Map((subjects.data ?? []).map((s) => [s.id, s])),
    [subjects.data],
  );
  const subjectBreakdown = useMemo(
    () => totalsBySubject(sessions.data ?? []).slice(0, 5),
    [sessions.data],
  );

  // 할 일 요약
  const todoStats = useMemo(() => {
    const list = (todos.data ?? []).filter((t) => {
      if (!t.due_date) return true;
      return t.due_date >= rangeStart && t.due_date <= rangeEnd;
    });
    const done = list.filter((t) => t.done).length;
    const total = list.length;
    return { done, total, ratio: total > 0 ? done / total : 0 };
  }, [todos.data, rangeStart, rangeEnd]);

  // 습관 요약
  const habitStats = useMemo(() => {
    const list = habits.data ?? [];
    const logsMap = habitLogs.data;
    let totalChecks = 0;
    let bestName: string | null = null;
    let bestStreak = 0;
    for (const h of list) {
      const dates = logsMap?.get(h.id);
      if (dates) {
        for (const d of dates) {
          if (d >= rangeStart && d <= rangeEnd) totalChecks += 1;
        }
      }
      const s = streakOf(dates, today);
      if (s > bestStreak) {
        bestStreak = s;
        bestName = h.name;
      }
    }
    return { habitCount: list.length, totalChecks, bestName, bestStreak };
  }, [habits.data, habitLogs.data, rangeStart, rangeEnd, today]);

  // 가계부 요약
  const moneyStats = useMemo(() => {
    const list = (transactions.data ?? []).filter((tx) =>
      period === 'week' ? tx.occurred_on >= rangeStart && tx.occurred_on <= rangeEnd : true,
    );
    let expense = 0;
    let income = 0;
    const byCat = new Map<string, number>();
    for (const tx of list) {
      if (tx.kind === 'income') {
        income += tx.amount;
      } else {
        expense += tx.amount;
        byCat.set(tx.category, (byCat.get(tx.category) ?? 0) + tx.amount);
      }
    }
    const topCategories = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    const budgetAmount = budget ?? 0;
    const budgetRatio = budgetAmount > 0 ? expense / budgetAmount : 0;
    return { expense, income, topCategories, budgetAmount, budgetRatio };
  }, [transactions.data, period, rangeStart, rangeEnd, budget]);

  return (
    <Screen
      title="통합 리포트"
      action={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          onPress={goBack}
          style={({ pressed }) => [
            styles.backBtn,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <ArrowLeft size={16} color={theme.text} strokeWidth={2} />
          <ThemedText type="smallBold">뒤로</ThemedText>
        </Pressable>
      }>
      <Segmented options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />

      <ThemedText type="small" themeColor="textSecondary">
        기간: {rangeStart} ~ {rangeEnd}
      </ThemedText>

      {/* 공부 */}
      <Card>
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <Timer size={16} color={theme.tint} strokeWidth={2} />
            <ThemedText type="smallBold">공부</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            일평균 {formatDuration(avgStudySec)}
          </ThemedText>
        </View>
        <ThemedText type="default" style={styles.bigMetric}>
          {formatDuration(totalStudySec)}
        </ThemedText>

        {subjectBreakdown.length > 0 ? (
          <View style={styles.subList}>
            {subjectBreakdown.map((item) => {
              const subj = item.subjectId ? subjectById.get(item.subjectId) : null;
              const color = subj ? tagColorValue(subj.color, scheme) : theme.tint;
              const ratio = totalStudySec > 0 ? item.seconds / totalStudySec : 0;
              return (
                <View key={item.subjectId ?? 'none'} style={styles.subRow}>
                  <View style={styles.subRowTop}>
                    <View style={styles.titleRow}>
                      <SubjectDot color={color} />
                      <ThemedText type="smallBold">{subj?.name ?? '기타'}</ThemedText>
                    </View>
                    <ThemedText type="small" themeColor="textSecondary">
                      {formatDuration(item.seconds)} ({Math.round(ratio * 100)}%)
                    </ThemedText>
                  </View>
                  <ProgressBar ratio={ratio} color={color} />
                </View>
              );
            })}
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            이 기간에 기록된 공부 시간이 아직 없어요.
          </ThemedText>
        )}
      </Card>

      {/* 할 일 + 습관 2열 */}
      <View style={styles.twoCol}>
        <Card style={styles.halfCard}>
          <View style={styles.titleRow}>
            <CheckSquare size={16} color={theme.success} strokeWidth={2} />
            <ThemedText type="smallBold">할 일</ThemedText>
          </View>
          <ThemedText type="default" style={styles.midMetric}>
            {todoStats.done} / {todoStats.total}
          </ThemedText>
          <ProgressBar ratio={todoStats.ratio} color={theme.success} />
          <ThemedText type="small" themeColor="textSecondary">
            완료율 {Math.round(todoStats.ratio * 100)}%
          </ThemedText>
        </Card>

        <Card style={styles.halfCard}>
          <View style={styles.titleRow}>
            <Flame size={16} color={theme.tint} strokeWidth={2} />
            <ThemedText type="smallBold">습관</ThemedText>
          </View>
          <ThemedText type="default" style={styles.midMetric}>
            {habitStats.totalChecks}회 달성
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {habitStats.bestName
              ? `최장 연속: ${habitStats.bestName} (${habitStats.bestStreak}일)`
              : `등록된 습관 ${habitStats.habitCount}개`}
          </ThemedText>
        </Card>
      </View>

      {/* 가계부 */}
      <Card>
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <Wallet size={16} color={theme.tint} strokeWidth={2} />
            <ThemedText type="smallBold">가계부</ThemedText>
          </View>
          {moneyStats.income > 0 ? (
            <ThemedText type="small" themeColor="success">
              수입 +{formatWon(moneyStats.income)}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText type="default" style={styles.bigMetric}>
          -{formatWon(moneyStats.expense)}
        </ThemedText>

        {period === 'month' && moneyStats.budgetAmount > 0 ? (
          <View style={styles.subRow}>
            <View style={styles.subRowTop}>
              <ThemedText type="small" themeColor="textSecondary">
                월 예산 {formatWon(moneyStats.budgetAmount)} 대비
              </ThemedText>
              <ThemedText
                type="smallBold"
                style={{
                  color: moneyStats.budgetRatio > 1 ? theme.danger : theme.text,
                }}>
                {Math.round(moneyStats.budgetRatio * 100)}%
              </ThemedText>
            </View>
            <ProgressBar
              ratio={moneyStats.budgetRatio}
              color={moneyStats.budgetRatio > 1 ? theme.danger : theme.tint}
            />
          </View>
        ) : null}

        {moneyStats.topCategories.length > 0 ? (
          <View style={styles.catRow}>
            {moneyStats.topCategories.map(([cat, amt]) => (
              <View
                key={cat}
                style={[
                  styles.catChip,
                  { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
                ]}>
                <ThemedText type="smallBold">{cat}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {formatWon(amt)}
                </ThemedText>
              </View>
            ))}
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            이 기간에 지출 내역이 없어요.
          </ThemedText>
        )}
      </Card>

      {/* 비행 여권 누적 */}
      <Card>
        <View style={styles.cardHeader}>
          <View style={styles.titleRow}>
            <Award size={16} color={theme.tint} strokeWidth={2} />
            <ThemedText type="smallBold">비행 공부 누적 여권</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            스탬프 {Object.keys(passport.stamps).length}곳
          </ThemedText>
        </View>
        <ThemedText type="default" style={styles.midMetric}>
          {passport.totalFlights}회 완주 · {passport.totalKm.toLocaleString('ko-KR')} km
        </ThemedText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subList: {
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  subRow: {
    gap: 5,
  },
  subRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  twoCol: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  halfCard: {
    flex: 1,
  },
  catRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  bigMetric: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
  },
  midMetric: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
  },
});
