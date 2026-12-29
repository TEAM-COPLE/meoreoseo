import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { openLiveSession } from '@/components/gym/open-live';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useUpcomingEvents } from '@/hooks/use-events';
import { useExams } from '@/hooks/use-exams';
import { useHabitLogs, useHabits } from '@/hooks/use-habits';
import { useNotificationSettings } from '@/hooks/use-notification-settings';
import { useRoutineLogs, useRoutines } from '@/hooks/use-routines';
import { useStudySubjects } from '@/hooks/use-study';
import { useTodayISO } from '@/hooks/use-today';
import { useTodos } from '@/hooks/use-todos';
import { useWeather, useWeatherCity } from '@/hooks/use-weather';
import { useAuth } from '@/lib/auth';
import { LIVE_SESSION_URL } from '@/lib/gym-rest';
import { sendWaitingActions } from '@/lib/notification-actions';
import {
  cancelAllReminders,
  hasNotificationPermission,
  notificationsSupported,
  onReminderOpened,
  replaceReminders,
  snoozedTargets,
} from '@/lib/notifications';
import { isTargetOpen, targetKey, type ReminderTarget } from '@/lib/reminder-actions';
import { buildReminders, EVENT_DAYS_AHEAD } from '@/lib/reminders';
import { loadTimetableStore } from '@/lib/timetable';

/**
 * 화면에는 아무것도 그리지 않고, 휴대폰의 예약 알림을 데이터와 맞춰 주는 부품.
 * 로그인해 있는 동안 src/app/_layout.tsx 에 놓여 있다.
 *
 * 할 일·일정·습관·루틴·시험·알림 설정 중 하나라도 바뀌면 예약 알림을 다시 만든다.
 */
export function NotificationSync() {
  const { userId } = useAuth();
  const { format: clockFormat } = useClockFormat();
  const today = useTodayISO();

  // 알림을 눌러 앱을 열면, 알림에 담긴 화면(예: 아침 뉴스 → 뉴스 화면)으로 간다.
  useEffect(
    () =>
      onReminderOpened((url) => {
        if (url === LIVE_SESSION_URL) openLiveSession();
        else router.push(url as Href);
      }),
    [],
  );

  const settings = useNotificationSettings().data;
  const enabled = Boolean(settings?.enabled);
  const todosQuery = useTodos(enabled);
  const eventsQuery = useUpcomingEvents(EVENT_DAYS_AHEAD, enabled);
  const habitsQuery = useHabits(enabled);
  const logsQuery = useHabitLogs(enabled);
  const routinesQuery = useRoutines(enabled);
  const routineLogsQuery = useRoutineLogs(enabled);
  const examsQuery = useExams(enabled);
  const subjectsQuery = useStudySubjects();
  // 데이터를 다 받아왔거나, 받다가 실패해서 더 기다릴 필요가 없는 상태인지.
  // 하나가 실패했다고 다른 알림(특히 루틴·시간표)까지 멈추지 않게, 실패한 것은 빈 목록으로 본다.
  const allSettled = [
    todosQuery,
    eventsQuery,
    habitsQuery,
    logsQuery,
    routinesQuery,
    routineLogsQuery,
    examsQuery,
    subjectsQuery,
  ].every((query) => query.data !== undefined || query.isError);
  const todos = todosQuery.data;
  const events = eventsQuery.data;
  const habits = habitsQuery.data;
  const logs = logsQuery.data;
  const routines = routinesQuery.data;
  const routineLogs = routineLogsQuery.data;
  const exams = examsQuery.data;
  const subjects = subjectsQuery.data;
  const timetableCourses = useQuery({
    queryKey: ['timetable-notifications', userId],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      const store = await loadTimetableStore(userId);
      const active = store.semesters.find((s) => s.isActive) ?? store.semesters[0];
      if (!active) return [];
      return store.courses.filter((c) => c.semesterId === active.id);
    },
  }).data;
  // 아침 브리핑에 넣을 날씨. 날씨는 못 받아도 기다리지 않는다(브리핑에서 날씨 줄만 빠진다).
  const city = useWeatherCity(enabled).data;
  const weather = useWeather(city, enabled).data;
  const forecast = city && weather ? { city: city.name, days: weather.days } : null;
  // 날씨가 30분마다 새로 와도, 예보 내용이 같으면 알림을 다시 예약하지 않도록 글자로 비교한다.
  const forecastKey = JSON.stringify(forecast);
  const lastScheduledKeyRef = useRef<string>('');
  const syncGenRef = useRef(0);

  // 앱이 다시 화면에 나타날 때마다 숫자를 올려, 아래의 예약 작업을 한 번 더 돌린다.
  // (날짜가 바뀌었거나 휴대폰 설정에서 알림 권한을 바꿨을 수 있다.)
  const [wakeCount, setWakeCount] = useState(0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setWakeCount((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

  // 알림의 "완료" 버튼을 눌렀는데 인터넷이 끊겨 저장하지 못한 것이 있으면, 앱으로 돌아올 때 다시 보낸다.
  useEffect(() => {
    if (notificationsSupported && userId) void sendWaitingActions();
  }, [userId, wakeCount]);

  useEffect(() => {
    if (!settings) return;
    if (!settings.enabled) {
      syncGenRef.current += 1;
      if (lastScheduledKeyRef.current !== 'off') {
        lastScheduledKeyRef.current = 'off';
        cancelAllReminders().catch(() => {});
      }
      return;
    }
    // 데이터를 받는 중에는 건드리지 않는다. 덜 받은 상태로 예약하면 알림이 빠진다.
    if (!allSettled) return;

    const gen = ++syncGenRef.current;
    const habitList = habits ?? [];
    const routineList = routines ?? [];
    const subjectNames = new Map((subjects ?? []).map((subject) => [subject.id, subject.name]));
    const reminders = buildReminders(settings, {
      todos: todos ?? [],
      events: events ?? [],
      habits: habitList,
      habitsDoneToday: new Set(
        habitList.filter((habit) => logs?.get(habit.id)?.has(today)).map((habit) => habit.id),
      ),
      forecast: JSON.parse(forecastKey),
      routines: routineList,
      routinesDoneToday: new Set(
        routineList
          .filter((routine) => routineLogs?.get(routine.id)?.has(today))
          .map((routine) => routine.id),
      ),
      timetableCourses: timetableCourses ?? [],
      exams: (exams ?? []).map((exam) => ({
        ...exam,
        subjectName: exam.subject_id ? subjectNames.get(exam.subject_id) : null,
      })),
    }, new Date(), clockFormat);
    const planned = reminders.map((r) => [
      r.at.getTime(),
      r.title,
      r.body,
      r.target ? targetKey(r.target) : '',
    ]);
    // 미뤄 둔 알림 중 그사이 끝낸 것은 울리지 않게 한다.
    const isOpen = (target: ReminderTarget) =>
      isTargetOpen(target, { todos, routines, routineLogs, habits, habitLogs: logs });

    // 연달아 여러 번 바뀔 때(예: 체크를 빠르게 여러 개) 마지막 한 번만 예약한다.
    const timer = setTimeout(async () => {
      try {
        if (gen !== syncGenRef.current) return;
        if (await hasNotificationPermission()) {
          const snoozed = (await snoozedTargets()).filter(isOpen).map(targetKey);
          const remindersKey = JSON.stringify([planned, snoozed]);
          if (gen !== syncGenRef.current || lastScheduledKeyRef.current === remindersKey) return;
          await replaceReminders(reminders, isOpen);
          if (gen === syncGenRef.current) {
            lastScheduledKeyRef.current = remindersKey;
          }
        } else {
          // 휴대폰 설정에서 알림 권한을 껐다면 예약해 둔 것도 지운다.
          if (gen === syncGenRef.current && lastScheduledKeyRef.current !== 'off') {
            await cancelAllReminders();
            if (gen === syncGenRef.current) {
              lastScheduledKeyRef.current = 'off';
            }
          }
        }
      } catch {
        // 예약에 실패해도 앱 사용에는 지장이 없다. 다음에 데이터가 바뀌면 다시 시도한다.
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [
    settings,
    allSettled,
    todos,
    events,
    habits,
    logs,
    routines,
    routineLogs,
    timetableCourses,
    exams,
    subjects,
    forecastKey,
    wakeCount,
    clockFormat,
    today,
  ]);

  // 로그아웃하면 이 부품이 화면에서 빠진다. 그때 예약해 둔 알림도 지운다.
  useEffect(() => {
    return () => {
      lastScheduledKeyRef.current = '';
      cancelAllReminders().catch(() => {});
    };
  }, []);

  return null;
}
