import { requireOptionalNativeModule } from "expo";
import { router, type Href } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import {
    classifyWeather,
    type WeatherKind,
} from "@/components/weather-backdrop";
import { useEvents } from "@/hooks/use-events";
import {
    toggleHabitLogCoalesced,
    useHabitLogs,
    useHabits,
} from "@/hooks/use-habits";
import { useNotes } from "@/hooks/use-notes";
import {
    toggleRoutineLogDirect,
    useRoutineLogs,
    useRoutines,
} from "@/hooks/use-routines";
import {
    useStudyProfile,
    useStudySessions,
    useStudySubjects,
} from "@/hooks/use-study";
import { useColorScheme } from "@/hooks/use-theme";
import { useTimetable } from "@/hooks/use-timetable";
import { toggleTodoCoalesced, useTodos } from "@/hooks/use-todos";
import { useWeather, useWeatherCity } from "@/hooks/use-weather";
import { useWidgetSettings } from "@/hooks/use-widget-settings";
import { addDays, todayISO, yearMonthOf } from "@/lib/dates";
import type { WidgetColorScheme } from "@/widgets/types";

/** Expo Go 등 네이티브 위젯 모듈이 없는 환경에서는 false 다. */
const widgetsSupported =
  Platform.OS !== "web" && requireOptionalNativeModule("ExpoWidgets") !== null;

/** 위젯에서 허용하는 내부 화면 이동 경로만 통과시켜 외부 URL 오픈(Open Redirect)을 막는다. */
const ALLOWED_WIDGET_ROUTE_RE =
  /^\/($|(todos|calendar|notes|habits|study|routines|settings|widget-settings|note\/[A-Za-z0-9_-]+)(\?[A-Za-z0-9=&_-]+)?$)/;

function loadWidgetsModule() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("@/widgets/sync") as typeof import("@/widgets/sync");
}

function loadAddUserInteractionListener() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require("expo-widgets") as typeof import("expo-widgets"))
    .addUserInteractionListener;
}

/** 로그아웃·초기화 시 네이티브 홈 화면 위젯의 개인정보를 즉시 비운다. */
export function clearNativeWidgets(
  colorScheme: WidgetColorScheme = "dark",
): void {
  if (!widgetsSupported) return;
  try {
    loadWidgetsModule().clearAllWidgets(colorScheme);
  } catch {
    // 무시
  }
}

export function WidgetSync() {
  // 위젯을 지원하지 않는 환경(Expo Go 등)에서는 쿼리를 실행하지 않는다.
  if (!widgetsSupported) return null;
  return <WidgetSyncActive />;
}

/**
 * 앱 데이터(루틴, 할 일, 일정, 시간표, 메모, 습관, 공부)와 커스텀 위젯 설정을
 * 모든 홈 화면 위젯에 동기화하고, 위젯에서 누른 완료 체크·화면 이동 이벤트를 처리한다.
 */
function WidgetSyncActive() {
  const [today, setToday] = useState(todayISO);
  const month = yearMonthOf(today);
  const colorScheme = useColorScheme();
  const { settings: widgetSettings } = useWidgetSettings();

  const needsWeather = widgetSettings.backgroundMode === "weather";
  const cityQuery = useWeatherCity(needsWeather);
  const weatherQuery = useWeather(cityQuery.data, needsWeather);
  const weatherKind: WeatherKind = useMemo(() => {
    const w = weatherQuery.data;
    if (!w) return "clear-day";
    return classifyWeather(w.code, w.isDay);
  }, [weatherQuery.data]);

  const routinesQuery = useRoutines();
  const routineLogsQuery = useRoutineLogs();
  const todosQuery = useTodos();
  const eventsQuery = useEvents(month);
  const notesQuery = useNotes();
  const habitsQuery = useHabits();
  const habitLogsQuery = useHabitLogs();
  const timetableQuery = useTimetable();
  const studyFrom = addDays(today, -30);
  const studySessionsQuery = useStudySessions(studyFrom, today);
  const studySubjectsQuery = useStudySubjects();
  const studyProfileQuery = useStudyProfile();

  const latestRef = useRef({
    colorScheme,
    widgetSettings,
    weatherKind,
    routines: routinesQuery.data,
    routineLogs: routineLogsQuery.data,
    todos: todosQuery.data,
    events: eventsQuery.data,
    notes: notesQuery.data,
    habits: habitsQuery.data,
    habitLogs: habitLogsQuery.data,
    timetable: timetableQuery.data,
    studySessions: studySessionsQuery.data,
    studySubjects: studySubjectsQuery.data,
    studyProfile: studyProfileQuery.data,
  });

  useEffect(() => {
    latestRef.current = {
      colorScheme,
      widgetSettings,
      weatherKind,
      routines: routinesQuery.data,
      routineLogs: routineLogsQuery.data,
      todos: todosQuery.data,
      events: eventsQuery.data,
      notes: notesQuery.data,
      habits: habitsQuery.data,
      habitLogs: habitLogsQuery.data,
      timetable: timetableQuery.data,
      studySessions: studySessionsQuery.data,
      studySubjects: studySubjectsQuery.data,
      studyProfile: studyProfileQuery.data,
    };
  }, [
    colorScheme,
    widgetSettings,
    weatherKind,
    routinesQuery.data,
    routineLogsQuery.data,
    todosQuery.data,
    eventsQuery.data,
    notesQuery.data,
    habitsQuery.data,
    habitLogsQuery.data,
    timetableQuery.data,
    studySessionsQuery.data,
    studySubjectsQuery.data,
    studyProfileQuery.data,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        loadWidgetsModule().syncAllWidgets(latestRef.current);
      } catch {
        // 위젯 동기화 중 오류가 나도 앱에는 영향을 주지 않는다.
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [
    today,
    colorScheme,
    widgetSettings,
    weatherKind,
    routinesQuery.data,
    routineLogsQuery.data,
    todosQuery.data,
    eventsQuery.data,
    notesQuery.data,
    habitsQuery.data,
    habitLogsQuery.data,
    timetableQuery.data,
    studySessionsQuery.data,
    studySubjectsQuery.data,
    studyProfileQuery.data,
  ]);

  // 위젯 디자인 설정이 바뀌면 지체 없이 즉시 모든 위젯에 반영한다.
  useEffect(() => {
    try {
      loadWidgetsModule().syncAllWidgets(latestRef.current);
    } catch {
      // 무시
    }
  }, [widgetSettings]);

  useEffect(() => {
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      const nowToday = todayISO();
      setToday((prev) => (prev === nowToday ? prev : nowToday));
      try {
        loadWidgetsModule().syncAllWidgets(latestRef.current);
      } catch {
        // 위젯 동기화 중 오류가 나도 앱에는 영향을 주지 않는다.
      }
    });
    return () => appStateSub.remove();
  }, []);

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    try {
      sub = loadAddUserInteractionListener()((event) => {
        const target = event.target;
        if (!target) return;

        if (target.startsWith("toggle-routine:")) {
          const routineId = target.slice("toggle-routine:".length);
          if (!routineId || routineId.startsWith("preview-")) return;
          const currentToday = todayISO();
          const done =
            latestRef.current.routineLogs?.get(routineId)?.has(currentToday) ??
            false;
          toggleRoutineLogDirect({ routineId, date: currentToday, done }).catch(
            () => {},
          );
          return;
        }

        if (target.startsWith("toggle-todo:")) {
          const id = target.slice("toggle-todo:".length);
          if (!id || id.startsWith("preview-")) return;
          const todo = (latestRef.current.todos ?? []).find((t) => t.id === id);
          if (todo) {
            toggleTodoCoalesced(todo, { delayMs: 100 }).catch(() => {});
          }
          return;
        }

        if (target.startsWith("toggle-habit:")) {
          const habitId = target.slice("toggle-habit:".length);
          if (!habitId || habitId.startsWith("preview-")) return;
          const currentToday = todayISO();
          const done =
            latestRef.current.habitLogs?.get(habitId)?.has(currentToday) ??
            false;
          toggleHabitLogCoalesced(
            { habitId, date: currentToday, done },
            { delayMs: 100 },
          ).catch(() => {});
          return;
        }

        if (target.startsWith("open:")) {
          const rawRoute = target.slice("open:".length);
          if (!ALLOWED_WIDGET_ROUTE_RE.test(rawRoute)) return;
          if (rawRoute.startsWith("/note/preview-")) {
            router.push("/notes");
            return;
          }
          const nonce = Date.now();
          let route = rawRoute;
          if (rawRoute === "/note/new") {
            route = `/note/new?t=${nonce}`;
          } else if (rawRoute.includes("add=1")) {
            route = rawRoute.replace("add=1", `add=${nonce}`);
          }
          router.push(route as Href);
        }
      });
    } catch {
      // Expo Go 등 위젯 이벤트가 없는 환경에서는 무시한다.
    }
    return () => sub?.remove();
  }, []);

  return null;
}
