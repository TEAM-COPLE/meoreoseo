import { Platform } from 'react-native';

import type { WeatherKind } from '@/components/weather-backdrop';
import { timeLabel, type CalendarEvent } from '@/hooks/use-events';
import { streakOf, type Habit } from '@/hooks/use-habits';
import type { Note } from '@/hooks/use-notes';
import type { Routine } from '@/hooks/use-routines';
import type { Todo } from '@/hooks/use-todos';
import { formatMinutesClock, type ClockFormat } from '@/lib/clock-format';
import { formatDate, todayISO, toISODate } from '@/lib/dates';
import { notePlainText } from '@/lib/note-rich-text';
import { isWaitingRepeat } from '@/lib/repeat';
import { routinesForDate, routineTimeLabel } from '@/lib/routines';
import {
  formatDuration,
  studyStreak,
  totalsByDate,
  totalsBySubject,
  type StudyProfile,
  type StudySession,
  type StudySubject,
} from '@/lib/study';
import { DAY_LABELS, type TimetableStore } from '@/lib/timetable';
import {
  DEFAULT_WIDGET_DESIGN_SETTINGS,
  resolveWidgetThemeProps,
  type WidgetDesignSettings,
} from '@/lib/widget-settings';
import {
  CATEGORY_LABELS,
  effectiveMinutes,
  formatKcal,
  formatMinutes as formatWorkoutMinutes,
  sumWorkouts,
  workoutCalories,
  workoutSummary,
  type BodyProfile,
  type Workout,
} from '@/lib/workouts';

import DashboardMediumWidget from './DashboardMediumWidget';
import DashboardWidget from './DashboardWidget';
import EventsWidget from './EventsWidget';
import HabitsWidget from './HabitsWidget';
import NotesWidget from './NotesWidget';
import RoutinesWidget from './RoutinesWidget';
import StudyWidget from './StudyWidget';
import TimetableWidget from './TimetableWidget';
import TodoWidget from './TodoWidget';
import WeeklyTimetableWidget from './WeeklyTimetableWidget';
import WorkoutsWidget from './WorkoutsWidget';
import type {
  DashboardWidgetProps,
  EventsWidgetProps,
  HabitsWidgetProps,
  NotesWidgetProps,
  RoutinesWidgetProps,
  StudyWidgetProps,
  TimetableWidgetItem,
  TimetableWidgetProps,
  TodoWidgetProps,
  WeeklyTimetableDay,
  WeeklyTimetableWidgetProps,
  WidgetColorScheme,
  WidgetThemeProps,
  WorkoutsWidgetProps,
} from './types';

export type WidgetSyncInput = {
  colorScheme: WidgetColorScheme;
  clockFormat?: ClockFormat;
  widgetSettings?: WidgetDesignSettings;
  weatherKind?: WeatherKind;
  routines?: Routine[];
  routineLogs?: Map<string, Set<string>>;
  todos?: Todo[];
  events?: CalendarEvent[];
  notes?: Note[];
  habits?: Habit[];
  habitLogs?: Map<string, Set<string>>;
  studySessions?: StudySession[];
  studySubjects?: StudySubject[];
  studyProfile?: StudyProfile | null;
  timetable?: TimetableStore;
  workouts?: Workout[];
  bodyProfile?: BodyProfile | null;
};

/** 이전 스냅샷과 동일한 위젯은 네이티브 브리지를 다시 호출하지 않도록 직렬화 값을 기억한다. */
const lastSnapshotJson = new Map<string, string>();

function pushIfChanged<T>(name: string, props: T, updater: (p: T) => void): void {
  const serialized = JSON.stringify(props);
  if (lastSnapshotJson.get(name) === serialized) return;
  updater(props);
  lastSnapshotJson.set(name, serialized);
}

function resolveTheme(input: WidgetSyncInput): WidgetThemeProps {
  return resolveWidgetThemeProps(
    input.widgetSettings ?? DEFAULT_WIDGET_DESIGN_SETTINGS,
    input.weatherKind ?? 'clear-day',
  );
}

function shortDueLabel(dueDate: string | null, today: string): { label: string; isOverdue: boolean } {
  if (!dueDate) return { label: '', isOverdue: false };
  if (dueDate < today) return { label: '지남', isOverdue: true };
  if (dueDate === today) return { label: '오늘', isOverdue: false };
  const parts = dueDate.split('-');
  if (parts.length === 3) {
    return { label: `${Number(parts[1])}/${Number(parts[2])}`, isOverdue: false };
  }
  return { label: dueDate, isOverdue: false };
}

function shortUpdatedLabel(isoTimestamp: string, today: string): string {
  const parsed = new Date(isoTimestamp);
  const datePart = Number.isNaN(parsed.getTime()) ? isoTimestamp.slice(0, 10) : toISODate(parsed);
  if (datePart === today) return '오늘';
  const parts = datePart.split('-');
  if (parts.length === 3) return `${Number(parts[1])}/${Number(parts[2])}`;
  return '';
}

/** 위젯은 한 줄 요약만 그리므로, 긴 메모 본문이 Binder 한계를 넘지 않게 앞부분만 잘라 정리한다. */
function notePreview(body: string): string {
  return notePlainText(body).slice(0, 300).replace(/\s+/g, ' ').trim().slice(0, 120);
}

function isCompletedToday(todo: Todo, today: string): boolean {
  return todo.done && todo.done_at !== null && toISODate(new Date(todo.done_at)) === today;
}

export function buildTodoWidgetProps(input: WidgetSyncInput, today = todayISO()): TodoWidgetProps {
  const activeTodos = (input.todos ?? []).filter((t) => !isWaitingRepeat(t, today));
  const pending = activeTodos.filter((t) => !t.done);
  const completedToday = activeTodos.filter((t) => isCompletedToday(t, today));
  const visible = [...pending, ...completedToday].slice(0, 6);

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    dateLabel: formatDate(today),
    pendingCount: pending.length,
    doneTodayCount: completedToday.length,
    items: visible.map((t) => {
      const { label, isOverdue } = shortDueLabel(t.due_date, today);
      return {
        id: t.id,
        title: t.title.slice(0, 120),
        dueLabel: label,
        isOverdue,
        done: t.done,
      };
    }),
  };
}

export function buildEventsWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): EventsWidgetProps {
  const todayEvents = (input.events ?? []).filter((e) => e.event_date === today);
  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    dateLabel: formatDate(today),
    totalCount: todayEvents.length,
    items: todayEvents.slice(0, 5).map((e) => ({
      id: e.key,
      title: e.title.slice(0, 120),
      timeLabel: timeLabel(e, input.clockFormat),
      isAllDay: !e.start_time,
    })),
  };
}

export function buildNotesWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): NotesWidgetProps {
  const notes = input.notes ?? [];
  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    totalCount: notes.length,
    items: notes.slice(0, 4).map((n) => ({
      id: n.id,
      title: (n.title.trim() || '제목 없음').slice(0, 120),
      preview: notePreview(n.body),
      pinned: n.pinned,
      updatedLabel: shortUpdatedLabel(n.updated_at, today),
    })),
  };
}

export function buildHabitsWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): HabitsWidgetProps {
  const habits = input.habits ?? [];
  const habitLogs = input.habitLogs ?? new Map<string, Set<string>>();
  let doneCount = 0;
  const items = habits.slice(0, 5).map((h) => {
    const dates = habitLogs.get(h.id);
    const done = dates?.has(today) ?? false;
    if (done) doneCount += 1;
    return {
      id: h.id,
      name: h.name.slice(0, 100),
      done,
      streak: streakOf(dates, today),
    };
  });

  const totalDoneCount = habits.reduce(
    (acc, h) => acc + (habitLogs.get(h.id)?.has(today) ? 1 : 0),
    0,
  );

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    doneCount: totalDoneCount || doneCount,
    totalCount: habits.length,
    items,
  };
}

export function buildStudyWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): StudyWidgetProps {
  const sessions = input.studySessions ?? [];
  const subjects = input.studySubjects ?? [];
  const byDate = totalsByDate(sessions);
  const todaySeconds = byDate.get(today) ?? 0;
  const streakDays = studyStreak(byDate, today);

  const goalMinutes = input.studyProfile?.daily_goal_minutes ?? 0;
  let goalLabel = '오늘 집중 기록';
  let goalProgress = -1;
  let isGoalMet = false;

  if (goalMinutes > 0) {
    const goalSeconds = goalMinutes * 60;
    const ratio = todaySeconds / goalSeconds;
    const pct = Math.min(999, Math.round(ratio * 100));
    isGoalMet = ratio >= 1;
    goalProgress = Math.min(1, Math.max(0, ratio));
    goalLabel = isGoalMet
      ? `목표 달성 · ${pct}%`
      : `목표 ${formatDuration(goalSeconds)} · ${pct}%`;
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));
  const todaySessions = sessions.filter((s) => s.study_date === today);
  const topSubjects = totalsBySubject(todaySessions)
    .slice(0, 3)
    .map((entry) => ({
      name: (subjectMap.get(entry.subjectId) ?? '자유 공부').slice(0, 40),
      durationLabel: formatDuration(entry.seconds),
    }));

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    dateLabel: formatDate(today),
    todayDurationLabel: formatDuration(todaySeconds),
    goalLabel,
    goalProgress,
    isGoalMet,
    streakDays,
    topSubjects,
  };
}

export function buildWorkoutsWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): WorkoutsWidgetProps {
  const all = input.workouts ?? [];
  const weight = input.bodyProfile?.weight_kg ?? null;
  const todayList = all.filter((w) => w.workout_date === today);
  const todayTotals = sumWorkouts(todayList, weight);
  const weekTotals = sumWorkouts(all, weight);
  const weeklyDays = new Set(all.map((w) => w.workout_date)).size;

  const weeklySummaryLabel =
    weeklyDays > 0
      ? `이번 주 ${weeklyDays}일 · ${formatWorkoutMinutes(weekTotals.minutes)}${
          weekTotals.calories > 0 ? ` · ${formatKcal(weekTotals.calories)}` : ''
        }`
      : '이번 주 아직 운동 기록이 없어요';

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    dateLabel: formatDate(today),
    todayCount: todayList.length,
    todayDurationLabel:
      todayTotals.minutes > 0 ? formatWorkoutMinutes(todayTotals.minutes) : '0분',
    todayCaloriesLabel: todayTotals.calories > 0 ? formatKcal(todayTotals.calories) : '',
    weeklyDays,
    weeklySummaryLabel,
    items: todayList.slice(0, 5).map((w) => {
      const kcal = workoutCalories(w, weight);
      const mins = effectiveMinutes(w);
      return {
        id: w.id,
        title: w.title.slice(0, 60),
        categoryLabel: CATEGORY_LABELS[w.category],
        summary: workoutSummary(w).slice(0, 80),
        metricLabel:
          kcal !== null
            ? formatKcal(kcal)
            : mins !== null
              ? formatWorkoutMinutes(mins)
              : '',
      };
    }),
  };
}

export function buildRoutinesWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): RoutinesWidgetProps {
  const todayRoutines = routinesForDate(input.routines ?? [], today);
  const logs = input.routineLogs ?? new Map<string, Set<string>>();
  let doneCount = 0;
  const allItems = todayRoutines.map((r) => {
    const done = logs.get(r.id)?.has(today) ?? false;
    if (done) doneCount += 1;
    return {
      id: r.id,
      title: r.title.slice(0, 100),
      timeLabel: routineTimeLabel(r, input.clockFormat),
      done,
    };
  });

  // 미완료 루틴을 우선 보여주되 시간순 유지
  const pending = allItems.filter((r) => !r.done);
  const completed = allItems.filter((r) => r.done);
  const items = [...pending, ...completed].slice(0, 6);

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    dateLabel: formatDate(today),
    doneCount,
    totalCount: todayRoutines.length,
    items,
  };
}

export function buildTimetableWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
  now = new Date(),
): TimetableWidgetProps {
  const parts = today.split('-').map(Number);
  const dateObj =
    parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();
  const ttDay = (dateObj.getDay() + 6) % 7; // 0=월 .. 6=일
  const dayLabel = `${DAY_LABELS[ttDay]}요일`;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isNowToday = toISODate(now) === today;

  const store = input.timetable;
  const activeSemester =
    store?.semesters.find((s) => s.isActive) ?? store?.semesters[0] ?? null;

  const entries: TimetableWidgetItem[] = [];
  if (store && activeSemester) {
    for (const course of store.courses) {
      if (course.semesterId !== activeSemester.id) continue;
      for (const slot of course.slots) {
        if (slot.day !== ttDay) continue;
        const startLabel = formatMinutesClock(slot.startMin, input.clockFormat);
        const endLabel = formatMinutesClock(slot.endMin, input.clockFormat);
        entries.push({
          id: `${course.id}-${slot.day}-${slot.startMin}`,
          name: course.name.slice(0, 60),
          startLabel,
          endLabel,
          timeLabel: `${startLabel} – ${endLabel}`,
          room: course.room.slice(0, 32),
          color: course.color || '#4C6EF5',
          startMin: slot.startMin,
          endMin: slot.endMin,
          isOngoing: isNowToday && nowMin >= slot.startMin && nowMin < slot.endMin,
        });
      }
    }
    entries.sort((a, b) => a.startMin - b.startMin);
  }

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    todayDate: today,
    dayLabel,
    semesterName: (activeSemester?.name ?? '시간표').slice(0, 32),
    totalCount: entries.length,
    items: entries.slice(0, 12),
  };
}

export function buildWeeklyTimetableWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
  now = new Date(),
): WeeklyTimetableWidgetProps {
  const parts = today.split('-').map(Number);
  const dateObj =
    parts.length === 3 ? new Date(parts[0], parts[1] - 1, parts[2]) : new Date();
  const ttDay = (dateObj.getDay() + 6) % 7; // 0=월 .. 6=일
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const isNowToday = toISODate(now) === today;

  const store = input.timetable;
  const activeSemester =
    store?.semesters.find((s) => s.isActive) ?? store?.semesters[0] ?? null;

  const byDay: TimetableWidgetItem[][] = Array.from(
    { length: 7 },
    () => [],
  );
  let totalCount = 0;

  if (store && activeSemester) {
    for (const course of store.courses) {
      if (course.semesterId !== activeSemester.id) continue;
      for (const slot of course.slots) {
        if (slot.day < 0 || slot.day > 6) continue;
        const startLabel = formatMinutesClock(slot.startMin, input.clockFormat);
        const endLabel = formatMinutesClock(slot.endMin, input.clockFormat);
        const isTodaySlot = slot.day === ttDay;
        byDay[slot.day].push({
          id: `${course.id}-${slot.day}-${slot.startMin}`,
          name: course.name.slice(0, 50),
          startLabel,
          endLabel,
          timeLabel: `${startLabel} – ${endLabel}`,
          room: course.room.slice(0, 28),
          color: course.color || '#4C6EF5',
          startMin: slot.startMin,
          endMin: slot.endMin,
          isOngoing:
            isTodaySlot && isNowToday && nowMin >= slot.startMin && nowMin < slot.endMin,
        });
        totalCount += 1;
      }
    }
  }

  const hasWeekendClasses = byDay[5].length > 0 || byDay[6].length > 0;
  const maxDays = activeSemester?.showWeekend || hasWeekendClasses ? 7 : 5;

  const days: WeeklyTimetableDay[] = [];
  for (let d = 0; d < maxDays; d += 1) {
    byDay[d].sort((a, b) => a.startMin - b.startMin);
    days.push({
      day: d,
      dayLabel: DAY_LABELS[d],
      isToday: d === ttDay,
      items: byDay[d].slice(0, 8),
    });
  }

  return {
    ...resolveTheme(input),
    colorScheme: input.colorScheme,
    todayDate: today,
    semesterName: (activeSemester?.name ?? '시간표').slice(0, 32),
    todayDay: ttDay,
    totalCount,
    days,
  };
}

/** 오늘 남은 수업 시작·종료 시각과 다음 날 자정의 타임라인 갱신 시점을 계산한다. */
function collectTimetableTransitionDates(
  items: readonly TimetableWidgetItem[],
  today: string,
  now: Date,
): Date[] {
  const parts = today.split('-').map(Number);
  if (parts.length !== 3) return [now];
  const [y, m, d] = parts;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const minuteSet = new Set<number>();
  for (const item of items) {
    if (item.startMin > nowMin && item.startMin < 24 * 60) minuteSet.add(item.startMin);
    if (item.endMin > nowMin && item.endMin < 24 * 60) minuteSet.add(item.endMin);
  }
  const sortedMins = [...minuteSet].sort((a, b) => a - b);
  const dates: Date[] = [now];
  for (const min of sortedMins) {
    dates.push(new Date(y, m - 1, d, Math.floor(min / 60), min % 60, 0, 0));
  }
  // 자정에 진행 중 강조가 넘어가지 않도록 다음 날 00:00 엔트리 추가
  dates.push(new Date(y, m - 1, d + 1, 0, 0, 0, 0));
  return dates;
}

function composeDashboardProps(
  themeProps: WidgetThemeProps,
  colorScheme: WidgetColorScheme,
  today: string,
  routineProps: RoutinesWidgetProps,
  todoProps: TodoWidgetProps,
  eventProps: EventsWidgetProps,
  studyProps: StudyWidgetProps,
  habitProps: HabitsWidgetProps,
  noteProps: NotesWidgetProps,
): DashboardWidgetProps {
  return {
    ...themeProps,
    colorScheme,
    dateLabel: formatDate(today),
    routineDoneCount: routineProps.doneCount,
    routineTotalCount: routineProps.totalCount,
    routines: routineProps.items.slice(0, 2),
    todoPendingCount: todoProps.pendingCount,
    todos: todoProps.items.slice(0, 2).map((t) => ({
      id: t.id,
      title: t.title,
      done: t.done,
    })),
    eventCount: eventProps.totalCount,
    events: eventProps.items.slice(0, 2).map((e) => ({
      id: e.id,
      title: e.title,
      timeLabel: e.isAllDay ? '종일' : e.timeLabel.split(' – ')[0],
    })),
    studyDurationLabel: studyProps.todayDurationLabel,
    studyGoalLabel: studyProps.goalLabel,
    studyGoalProgress: studyProps.goalProgress,
    studyIsGoalMet: studyProps.isGoalMet,
    studyStreakDays: studyProps.streakDays,
    habitDoneCount: habitProps.doneCount,
    habitTotalCount: habitProps.totalCount,
    habits: habitProps.items.slice(0, 2).map((h) => ({
      id: h.id,
      name: h.name,
      done: h.done,
      streak: h.streak,
    })),
    latestNote: noteProps.items[0]
      ? {
          id: noteProps.items[0].id,
          title: noteProps.items[0].title,
          preview: '',
          pinned: noteProps.items[0].pinned,
        }
      : { id: '', title: '', preview: '', pinned: false },
  };
}

export function buildDashboardWidgetProps(
  input: WidgetSyncInput,
  today = todayISO(),
): DashboardWidgetProps {
  return composeDashboardProps(
    resolveTheme(input),
    input.colorScheme,
    today,
    buildRoutinesWidgetProps(input, today),
    buildTodoWidgetProps(input, today),
    buildEventsWidgetProps(input, today),
    buildStudyWidgetProps(input, today),
    buildHabitsWidgetProps(input, today),
    buildNotesWidgetProps(input, today),
  );
}

let lastDashboardParts: {
  today: string;
  routines?: RoutinesWidgetProps;
  todo?: TodoWidgetProps;
  events?: EventsWidgetProps;
  study?: StudyWidgetProps;
  habits?: HabitsWidgetProps;
  notes?: NotesWidgetProps;
} = { today: '' };

export function syncAllWidgets(input: WidgetSyncInput): void {
  const today = todayISO();
  const themeProps = resolveTheme(input);
  if (lastDashboardParts.today !== today) {
    lastDashboardParts = { today };
  }

  // 로딩 전(undefined) 데이터로 기존 위젯 내용을 덮어쓰지 않고, 준비된 위젯부터 즉시 반영한다.
  const routineProps =
    input.routines !== undefined && input.routineLogs !== undefined
      ? buildRoutinesWidgetProps(input, today)
      : undefined;
  const todoProps = input.todos !== undefined ? buildTodoWidgetProps(input, today) : undefined;
  const eventProps = input.events !== undefined ? buildEventsWidgetProps(input, today) : undefined;
  const noteProps = input.notes !== undefined ? buildNotesWidgetProps(input, today) : undefined;
  const habitProps =
    input.habits !== undefined && input.habitLogs !== undefined
      ? buildHabitsWidgetProps(input, today)
      : undefined;
  const studyProps =
    input.studySessions !== undefined ? buildStudyWidgetProps(input, today) : undefined;
  const workoutsProps =
    input.workouts !== undefined ? buildWorkoutsWidgetProps(input, today) : undefined;
  const timetableProps =
    input.timetable !== undefined ? buildTimetableWidgetProps(input, today) : undefined;
  const weeklyTimetableProps =
    input.timetable !== undefined ? buildWeeklyTimetableWidgetProps(input, today) : undefined;

  const jobs: (() => void)[] = [];
  if (routineProps) {
    jobs.push(() => pushIfChanged('routines', routineProps, (p) => RoutinesWidget.updateSnapshot(p)));
  }
  if (todoProps) {
    jobs.push(() => pushIfChanged('todo', todoProps, (p) => TodoWidget.updateSnapshot(p)));
  }
  if (eventProps) {
    jobs.push(() => pushIfChanged('events', eventProps, (p) => EventsWidget.updateSnapshot(p)));
  }
  if (noteProps) {
    jobs.push(() => pushIfChanged('notes', noteProps, (p) => NotesWidget.updateSnapshot(p)));
  }
  if (habitProps) {
    jobs.push(() => pushIfChanged('habits', habitProps, (p) => HabitsWidget.updateSnapshot(p)));
  }
  if (studyProps) {
    jobs.push(() => pushIfChanged('study', studyProps, (p) => StudyWidget.updateSnapshot(p)));
  }
  if (workoutsProps) {
    jobs.push(() =>
      pushIfChanged('workouts', workoutsProps, (p) => WorkoutsWidget.updateSnapshot(p)),
    );
  }
  if (timetableProps) {
    if (Platform.OS === 'ios') {
      const now = new Date();
      const dates = collectTimetableTransitionDates(timetableProps.items, today, now);
      const entries = dates.map((date) => ({
        date,
        props: buildTimetableWidgetProps(input, toISODate(date), date),
      }));
      jobs.push(() =>
        pushIfChanged('timetable', entries, (list) => TimetableWidget.updateTimeline(list)),
      );
    } else {
      jobs.push(() =>
        pushIfChanged('timetable', timetableProps, (p) => TimetableWidget.updateSnapshot(p)),
      );
    }
  }
  if (weeklyTimetableProps) {
    if (Platform.OS === 'ios') {
      const now = new Date();
      const todayDayItems =
        weeklyTimetableProps.days.find((d) => d.isToday)?.items ?? [];
      const dates = collectTimetableTransitionDates(todayDayItems, today, now);
      const entries = dates.map((date) => ({
        date,
        props: buildWeeklyTimetableWidgetProps(input, toISODate(date), date),
      }));
      jobs.push(() =>
        pushIfChanged('weeklyTimetable', entries, (list) =>
          WeeklyTimetableWidget.updateTimeline(list),
        ),
      );
    } else {
      jobs.push(() =>
        pushIfChanged('weeklyTimetable', weeklyTimetableProps, (p) =>
          WeeklyTimetableWidget.updateSnapshot(p),
        ),
      );
    }
  }
  if (routineProps) lastDashboardParts.routines = routineProps;
  if (todoProps) lastDashboardParts.todo = todoProps;
  if (eventProps) lastDashboardParts.events = eventProps;
  if (studyProps) lastDashboardParts.study = studyProps;
  if (habitProps) lastDashboardParts.habits = habitProps;
  if (noteProps) lastDashboardParts.notes = noteProps;

  if (routineProps || todoProps || eventProps || studyProps || habitProps) {
    const dashboardProps = composeDashboardProps(
      themeProps,
      input.colorScheme,
      today,
      lastDashboardParts.routines ?? buildRoutinesWidgetProps(input, today),
      lastDashboardParts.todo ?? buildTodoWidgetProps(input, today),
      lastDashboardParts.events ?? buildEventsWidgetProps(input, today),
      lastDashboardParts.study ?? buildStudyWidgetProps(input, today),
      lastDashboardParts.habits ?? buildHabitsWidgetProps(input, today),
      lastDashboardParts.notes ?? buildNotesWidgetProps(input, today),
    );
    jobs.push(() =>
      pushIfChanged('dashboard', dashboardProps, (p) => DashboardWidget.updateSnapshot(p)),
    );
    jobs.push(() =>
      pushIfChanged('dashboardMedium', dashboardProps, (p) =>
        DashboardMediumWidget.updateSnapshot(p),
      ),
    );
  }

  for (const run of jobs) {
    try {
      run();
    } catch {
      // Expo Go 등 위젯 네이티브 모듈이 없거나 갱신에 실패하면 조용히 넘어간다.
    }
  }
}

/** 로그아웃·개발 데이터 초기화 시 홈/잠금 화면 위젯에 남은 개인 데이터를 비운다. */
export function clearAllWidgets(colorScheme: WidgetColorScheme = 'dark'): void {
  lastSnapshotJson.clear();
  lastDashboardParts = { today: '' };
  const emptyInput: WidgetSyncInput = {
    colorScheme,
    routines: [],
    routineLogs: new Map(),
    todos: [],
    events: [],
    notes: [],
    habits: [],
    habitLogs: new Map(),
    studySessions: [],
    studySubjects: [],
    studyProfile: null,
    timetable: { semesters: [], courses: [] },
    workouts: [],
    bodyProfile: null,
  };
  syncAllWidgets(emptyInput);
  // 다음 로그인 후 첫 동기화가 반드시 실행되도록 직렬화 캐시를 다시 비운다.
  lastSnapshotJson.clear();
}
