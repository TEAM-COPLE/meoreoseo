import { router } from 'expo-router';
import { CalendarDays, FileText, MapPin, User } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useNow } from '@/components/study/common';
import { ThemedText } from '@/components/themed-text';
import { SectionSkeleton } from '@/components/ui/loading-animation';
import { PanelTransition } from '@/components/ui/panel-transition';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useStudySubjects } from '@/hooks/use-study';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { useTimetable } from '@/hooks/use-timetable';
import { formatMinutesRange, formatTimetableAxisHour } from '@/lib/clock-format';
import { ensureVisibleColor } from '@/lib/tags';
import {
  DAY_LABELS,
  type TimetableCourse,
  type TimetableSlot,
} from '@/lib/timetable';

type TimetableViewMode = 'today' | 'week';

type TodayClassItem = {
  course: TimetableCourse;
  slot: TimetableSlot;
  key: string;
};

/** JS Date.getDay() (0=일..6=토) → TimetableSlot.day (0=월..6=일) */
function todayTimetableDay(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function formatCountdown(minsLeft: number): string {
  if (minsLeft < 60) return `${minsLeft}분 후`;
  const h = Math.floor(minsLeft / 60);
  const m = minsLeft % 60;
  return m > 0 ? `${h}시간 ${m}분 후` : `${h}시간 후`;
}

const MINI_HOUR_HEIGHT = 26;

export function TodayTimetableBody() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { format: clockFormat } = useClockFormat();
  const timetable = useTimetable();
  const subjects = useStudySubjects();
  const nowMs = useNow(true, 30_000);
  const [mode, setMode] = useState<TimetableViewMode>('today');

  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);
  const todayDay = todayTimetableDay(nowDate);
  const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  const store = timetable.data;
  const activeSemester = useMemo(
    () => store?.semesters.find((s) => s.isActive) ?? store?.semesters[0] ?? null,
    [store],
  );

  const semesterCourses = useMemo(
    () => (store?.courses ?? []).filter((c) => c.semesterId === activeSemester?.id),
    [store, activeSemester],
  );

  const todayClasses = useMemo<TodayClassItem[]>(() => {
    const items: TodayClassItem[] = [];
    for (const course of semesterCourses) {
      course.slots.forEach((slot, idx) => {
        if (slot.day === todayDay) {
          items.push({ course, slot, key: `${course.id}-${idx}` });
        }
      });
    }
    return items.sort((a, b) => a.slot.startMin - b.slot.startMin);
  }, [semesterCourses, todayDay]);

  const subjectByCourseId = useMemo(() => {
    const list = subjects.data ?? [];
    const byId = new Map(list.map((s) => [s.id, s]));
    const byName = new Map(list.map((s) => [s.name.trim().toLowerCase(), s]));
    const result = new Map<string, string>();
    for (const c of semesterCourses) {
      if (c.subjectId && byId.has(c.subjectId)) {
        result.set(c.id, c.subjectId);
        continue;
      }
      const matched = byName.get(c.name.trim().slice(0, 20).toLowerCase());
      if (matched) result.set(c.id, matched.id);
    }
    return result;
  }, [semesterCourses, subjects.data]);

  const { dayCount, startHour, endHour } = useMemo(() => {
    let minH = activeSemester?.startHour ?? 9;
    let maxH = activeSemester?.endHour ?? 18;
    let hasSat = false;
    let hasSun = false;
    for (const c of semesterCourses) {
      for (const s of c.slots) {
        minH = Math.min(minH, Math.floor(s.startMin / 60));
        maxH = Math.max(maxH, Math.ceil(s.endMin / 60));
        if (s.day === 5) hasSat = true;
        if (s.day === 6) hasSun = true;
      }
    }
    const days = hasSun ? 7 : hasSat || activeSemester?.showWeekend ? 6 : 5;
    return {
      dayCount: days,
      startHour: Math.max(7, Math.min(minH, 12)),
      endHour: Math.min(22, Math.max(maxH, 17)),
    };
  }, [activeSemester, semesterCourses]);

  const hours = useMemo(() => {
    const arr: number[] = [];
    for (let h = startHour; h < endHour; h += 1) arr.push(h);
    return arr;
  }, [startHour, endHour]);

  if (timetable.isPending) {
    return <SectionSkeleton variant="list" />;
  }

  if (semesterCourses.length === 0) {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/study', params: { section: 'timetable' } })}
        style={({ pressed }) => [
          styles.emptyBox,
          {
            backgroundColor: theme.backgroundSelected,
            borderColor: theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <CalendarDays size={18} color={theme.tint} strokeWidth={1.9} />
        <View style={{ flex: 1, gap: 2 }}>
          <ThemedText type="smallBold">등록된 시간표가 없어요</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            공부 탭에서 대학교 시간표를 등록하면 오늘 수업이 여기에 표시돼요.
          </ThemedText>
        </View>
      </Pressable>
    );
  }

  const nextClass = todayClasses.find((item) => item.slot.endMin > nowMin) ?? null;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={{ flex: 1 }}>
          {activeSemester?.name ?? '시간표'} · {DAY_LABELS[todayDay]}요일
          {mode === 'today' && todayClasses.length > 0 ? ` (${todayClasses.length}개 수업)` : ''}
        </ThemedText>
        <View
          style={[
            styles.modeToggle,
            { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
          ]}
        >
          {(
            [
              { id: 'today', label: '오늘' },
              { id: 'week', label: '주간' },
            ] as const
          ).map((tab) => {
            const active = mode === tab.id;
            return (
              <Pressable
                key={tab.id}
                accessibilityRole="button"
                onPress={() => setMode(tab.id)}
                style={[
                  styles.modeBtn,
                  active && { backgroundColor: theme.backgroundElement },
                ]}
              >
                <ThemedText
                  type="smallBold"
                  style={{
                    fontSize: 11,
                    color: active ? theme.text : theme.textSecondary,
                  }}
                >
                  {tab.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <PanelTransition transitionKey={mode} orderedKeys={['today', 'week']}>
      {mode === 'today' ? (
        todayClasses.length === 0 ? (
          <View style={styles.dayOffRow}>
            <ThemedText type="small" themeColor="textSecondary">
              오늘({DAY_LABELS[todayDay]}요일)은 예정된 수업이 없어요.
            </ThemedText>
            <Pressable onPress={() => setMode('week')}>
              <ThemedText type="smallBold" themeColor="tint">
                주간 보기
              </ThemedText>
            </Pressable>
          </View>
        ) : (
          <View style={styles.classList}>
            {todayClasses.map(({ course, slot, key }) => {
              const color = ensureVisibleColor(course.color, scheme);
              const isOngoing = nowMin >= slot.startMin && nowMin < slot.endMin;
              const isFinished = nowMin >= slot.endMin;
              const isNext = !isOngoing && nextClass?.key === key;
              const minsUntil = slot.startMin - nowMin;
              const linkedSubjectId = subjectByCourseId.get(course.id) ?? null;

              return (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: '/study', params: { section: 'timetable' } })
                  }
                  style={({ pressed }) => [
                    styles.classRow,
                    {
                      backgroundColor: isOngoing
                        ? `${color}${scheme === 'dark' ? '26' : '16'}`
                        : theme.backgroundSelected,
                      borderColor: isOngoing ? color : theme.border,
                      opacity: isFinished ? 0.55 : pressed ? 0.8 : 1,
                    },
                  ]}
                >
                  <View style={[styles.colorBar, { backgroundColor: color }]} />
                  <View style={styles.classBody}>
                    <View style={styles.classTopRow}>
                      <ThemedText type="smallBold" numberOfLines={1} style={styles.className}>
                        {course.name}
                      </ThemedText>
                      {isOngoing ? (
                        <View style={[styles.statusBadge, { backgroundColor: color }]}>
                          <ThemedText type="smallBold" style={styles.statusBadgeText}>
                            진행 중
                          </ThemedText>
                        </View>
                      ) : isNext && minsUntil > 0 ? (
                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: theme.tintSoft },
                          ]}
                        >
                          <ThemedText
                            type="smallBold"
                            style={{ fontSize: 10, color: theme.tint }}
                          >
                            {formatCountdown(minsUntil)}
                          </ThemedText>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.classMetaRow}>
                      <ThemedText type="small" themeColor="textSecondary" style={styles.timeText}>
                        {formatMinutesRange(slot.startMin, slot.endMin, clockFormat)}
                      </ThemedText>
                      {course.room ? (
                        <View style={styles.inlineMeta}>
                          <MapPin size={11} color={theme.textSecondary} strokeWidth={2} />
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            numberOfLines={1}
                            style={{ fontSize: 11 }}
                          >
                            {course.room}
                          </ThemedText>
                        </View>
                      ) : null}
                      {course.professor ? (
                        <View style={styles.inlineMeta}>
                          <User size={11} color={theme.textSecondary} strokeWidth={2} />
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            numberOfLines={1}
                            style={{ fontSize: 11 }}
                          >
                            {course.professor}
                          </ThemedText>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {linkedSubjectId ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${course.name} 과목 메모 보기`}
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        router.push({
                          pathname: '/notes',
                          params: { subjectId: linkedSubjectId },
                        });
                      }}
                      style={({ pressed }) => [
                        styles.noteBtn,
                        {
                          backgroundColor: theme.backgroundElement,
                          borderColor: theme.border,
                          opacity: pressed ? 0.7 : 1,
                        },
                      ]}
                    >
                      <FileText size={13} color={theme.textSecondary} strokeWidth={2} />
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/study', params: { section: 'timetable' } })}
          style={[
            styles.miniGridWrap,
            { borderColor: theme.border, backgroundColor: theme.backgroundSelected },
          ]}
        >
          <View style={[styles.miniDayHeaderRow, { borderBottomColor: theme.border }]}>
            <View style={styles.miniTimeAxisHeader} />
            {Array.from({ length: dayCount }).map((_, dayIdx) => {
              const isTodayCol = dayIdx === todayDay;
              return (
                <View
                  key={dayIdx}
                  style={[
                    styles.miniDayHeaderCell,
                    {
                      borderLeftColor: theme.border,
                      backgroundColor: isTodayCol ? theme.tintSoft : 'transparent',
                    },
                  ]}
                >
                  <ThemedText
                    type="smallBold"
                    style={{
                      fontSize: 11,
                      color: isTodayCol ? theme.tint : theme.textSecondary,
                    }}
                  >
                    {DAY_LABELS[dayIdx]}
                  </ThemedText>
                </View>
              );
            })}
          </View>
          <View style={styles.miniGridBody}>
            <View style={styles.miniTimeAxis}>
              {hours.map((h) => (
                <View
                  key={h}
                  style={[
                    styles.miniTimeCell,
                    { height: MINI_HOUR_HEIGHT, borderTopColor: theme.border },
                  ]}
                >
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={{ fontSize: 9, lineHeight: 11 }}
                  >
                    {formatTimetableAxisHour(h, clockFormat)}
                  </ThemedText>
                </View>
              ))}
            </View>
            {Array.from({ length: dayCount }).map((_, dayIdx) => {
              const daySlots = semesterCourses.flatMap((course) =>
                course.slots
                  .filter((s) => s.day === dayIdx)
                  .map((slot, sIdx) => ({ course, slot, key: `${course.id}-${sIdx}` })),
              );
              const isTodayCol = dayIdx === todayDay;
              return (
                <View
                  key={dayIdx}
                  style={[
                    styles.miniDayCol,
                    {
                      borderLeftColor: theme.border,
                      height: hours.length * MINI_HOUR_HEIGHT,
                      backgroundColor: isTodayCol
                        ? scheme === 'dark'
                          ? 'rgba(255,255,255,0.03)'
                          : 'rgba(15,23,42,0.025)'
                        : 'transparent',
                    },
                  ]}
                >
                  {hours.map((h) => (
                    <View
                      key={h}
                      style={[
                        styles.miniGridLine,
                        { height: MINI_HOUR_HEIGHT, borderTopColor: theme.border },
                      ]}
                    />
                  ))}
                  {daySlots.map(({ course, slot, key }) => {
                    const top = ((slot.startMin - startHour * 60) / 60) * MINI_HOUR_HEIGHT;
                    const height = Math.max(
                      16,
                      ((slot.endMin - slot.startMin) / 60) * MINI_HOUR_HEIGHT - 1,
                    );
                    return (
                      <View
                        key={key}
                        style={[
                          styles.miniCourseBlock,
                          {
                            top,
                            height,
                            backgroundColor: course.color,
                          },
                        ]}
                      >
                        <ThemedText
                          type="smallBold"
                          numberOfLines={2}
                          style={styles.miniCourseText}
                        >
                          {course.name}
                        </ThemedText>
                      </View>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </Pressable>
      )}
      </PanelTransition>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  modeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 2,
  },
  modeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.small + 2,
  },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  dayOffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  classList: {
    gap: Spacing.one + 2,
  },
  classRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 8,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  colorBar: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: Radius.full,
    minHeight: 30,
  },
  classBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  classTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
  },
  className: {
    flexShrink: 1,
    fontSize: 13,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
  },
  classMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  timeText: {
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    maxWidth: 130,
  },
  noteBtn: {
    width: 28,
    height: 28,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniGridWrap: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    overflow: 'hidden',
  },
  miniDayHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    height: 24,
  },
  miniTimeAxisHeader: {
    width: 22,
  },
  miniDayHeaderCell: {
    flex: 1,
    borderLeftWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniGridBody: {
    flexDirection: 'row',
  },
  miniTimeAxis: {
    width: 22,
  },
  miniTimeCell: {
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    paddingTop: 1,
  },
  miniDayCol: {
    flex: 1,
    borderLeftWidth: 1,
    position: 'relative',
  },
  miniGridLine: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  miniCourseBlock: {
    position: 'absolute',
    left: 1,
    right: 1,
    borderRadius: 4,
    paddingHorizontal: 3,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  miniCourseText: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 11,
  },
});
