import { router } from 'expo-router';
import {
  ArrowLeft,
  Award,
  CheckSquare,
  Flame,
  Timer,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { ProgressBar, SubjectDot } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { PanelTransition } from '@/components/ui/panel-transition';
import { Card, Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { Radius, Spacing } from '@/constants/theme';
import { streakOf, useHabitLogs, useHabits } from '@/hooks/use-habits';
import { useStudySessions, useStudySubjects } from '@/hooks/use-study';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { useTodos } from '@/hooks/use-todos';
import { addDays, monthRange, yearMonthOf } from '@/lib/dates';
import { useFlightPassport } from '@/lib/flight-passport';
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
 * 공부 · 할 일 · 습관 · 비행 마일리지를 한 화면에서 요약해 보여준다.
 */
export default function ReportScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { width } = useWindowDimensions();
  const isWideWeb = width >= 960;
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

  return (
    <Screen
      title="통합 리포트"
      wide={isWideWeb}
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

      <PanelTransition
        transitionKey={period}
        orderedKeys={['week', 'month']}
        staggerChildren
        style={styles.reportBody}>
        <ThemedText type="small" themeColor="textSecondary">
          기간: {rangeStart} ~ {rangeEnd}
        </ThemedText>

        <View style={isWideWeb ? styles.webColumns : styles.reportBody}>
          <View style={isWideWeb ? styles.webLeftCol : styles.reportBody}>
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
          </View>

          <View style={isWideWeb ? styles.webRightCol : styles.reportBody}>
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
          </View>
        </View>
      </PanelTransition>
    </Screen>
  );
}

const styles = StyleSheet.create({
  reportBody: {
    gap: Spacing.three,
  },
  webColumns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  webLeftCol: {
    flex: 1.15,
    minWidth: 0,
    gap: Spacing.three,
  },
  webRightCol: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.three,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: Radius.small + 2,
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
