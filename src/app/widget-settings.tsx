import { router } from 'expo-router';
import {
  CloudSun,
  Moon,
  RotateCcw,
  Sliders,
  Smartphone,
  Sun,
  X,
} from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { GlassBackdrop, getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Segmented } from '@/components/ui/segmented';
import { classifyWeather, type WeatherKind } from '@/components/weather-backdrop';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { timeLabel, useEvents } from '@/hooks/use-events';
import { useHabitLogs, useHabits } from '@/hooks/use-habits';
import { useNotes } from '@/hooks/use-notes';
import { useRoutineLogs, useRoutines } from '@/hooks/use-routines';
import { useStudyProfile, useStudySessions, useStudySubjects } from '@/hooks/use-study';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { useTimetable } from '@/hooks/use-timetable';
import { useTodos } from '@/hooks/use-todos';
import { useWeather, useWeatherCity } from '@/hooks/use-weather';
import { useWidgetSettings } from '@/hooks/use-widget-settings';
import { useBodyProfile, useWorkouts } from '@/hooks/use-workouts';
import { formatMinutesClock, formatTimeString } from '@/lib/clock-format';
import { addDays, formatDate, parseISODate, todayISO, yearMonthOf } from '@/lib/dates';
import { notePlainText } from '@/lib/note-rich-text';
import { routineTimeLabel } from '@/lib/routines';
import { DAY_LABELS } from '@/lib/timetable';
import { describeWeather } from '@/lib/weather';
import {
  CATEGORY_LABELS,
  effectiveMinutes,
  formatKcal,
  formatMinutes as formatWorkoutMinutes,
  sumWorkouts,
  workoutCalories,
  workoutSummary,
} from '@/lib/workouts';
import {
  clampTransparency,
  DEFAULT_WIDGET_DESIGN_SETTINGS,
  resolveWidgetPalette,
  type WidgetBackgroundMode,
  type WidgetDesignSettings,
  type WidgetTextColorMode,
} from '@/lib/widget-settings';
import {
  INITIAL_EVENTS_WIDGET_PROPS,
  INITIAL_HABITS_WIDGET_PROPS,
  INITIAL_NOTES_WIDGET_PROPS,
  INITIAL_ROUTINES_WIDGET_PROPS,
  INITIAL_STUDY_WIDGET_PROPS,
  INITIAL_TIMETABLE_WIDGET_PROPS,
  INITIAL_TODO_WIDGET_PROPS,
  INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS,
  INITIAL_WORKOUTS_WIDGET_PROPS,
  type WeeklyTimetableDay,
  type WidgetPalette,
  type WorkoutWidgetItem,
} from '@/widgets/types';

type PreviewWidgetKey =
  | 'dashboard-medium'
  | 'dashboard-large'
  | 'timetable-today'
  | 'timetable-weekly'
  | 'todos'
  | 'events'
  | 'routines'
  | 'study'
  | 'workouts'
  | 'habits'
  | 'notes';

type WallpaperPreset = 'gradient' | 'dark' | 'light';

const WIDGET_PREVIEW_TABS: readonly { key: PreviewWidgetKey; label: string; size: string }[] = [
  { key: 'dashboard-medium', label: '오늘 통합', size: '4×2' },
  { key: 'dashboard-large', label: '오늘 통합', size: '4×4' },
  { key: 'timetable-today', label: '오늘 시간표', size: '4×2' },
  { key: 'timetable-weekly', label: '주간 시간표', size: '4×4' },
  { key: 'todos', label: '할 일', size: '4×2' },
  { key: 'events', label: '일정', size: '4×2' },
  { key: 'routines', label: '하루 루틴', size: '4×2' },
  { key: 'study', label: '공부 타이머', size: '4×2' },
  { key: 'workouts', label: '운동', size: '4×2' },
  { key: 'habits', label: '습관', size: '4×2' },
  { key: 'notes', label: '메모', size: '4×2' },
];

const BG_MODE_OPTIONS: readonly { value: WidgetBackgroundMode; label: string }[] = [
  { value: 'dark', label: '다크' },
  { value: 'light', label: '라이트' },
  { value: 'system', label: '시스템' },
  { value: 'weather', label: '날씨' },
];

const TEXT_COLOR_OPTIONS: readonly { value: WidgetTextColorMode; label: string }[] = [
  { value: 'auto', label: '자동' },
  { value: 'white', label: '흰색' },
  { value: 'black', label: '검은색' },
];

const TRANSPARENCY_PRESETS = [0, 25, 50, 75, 100] as const;

function closeScreen() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/settings');
  }
}

export default function WidgetSettingsScreen() {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= 920;

  const { settings, saveSettings } = useWidgetSettings();
  const { format: clockFormat } = useClockFormat();
  const [draft, setDraft] = useState<WidgetDesignSettings>(settings);
  const [prevSaved, setPrevSaved] = useState<WidgetDesignSettings>(settings);
  const [previewKey, setPreviewKey] = useState<PreviewWidgetKey>('dashboard-medium');
  const [wallpaper, setWallpaper] = useState<WallpaperPreset>('gradient');
  const [saving, setSaving] = useState(false);

  // 저장소에서 초기 설정이 늦게 로드되면 아직 수정 전일 때 드래프트에 동기화
  if (
    settings.backgroundMode !== prevSaved.backgroundMode ||
    settings.transparency !== prevSaved.transparency ||
    settings.textColorMode !== prevSaved.textColorMode
  ) {
    setPrevSaved(settings);
    setDraft(settings);
  }

  // 날씨 배경 미리보기 & 실시간 데이터 미리보기
  const today = todayISO();
  const month = yearMonthOf(today);
  const cityQuery = useWeatherCity();
  const weatherQuery = useWeather(cityQuery.data);
  const routinesQuery = useRoutines();
  const routineLogsQuery = useRoutineLogs();
  const todosQuery = useTodos();
  const eventsQuery = useEvents(month);
  const notesQuery = useNotes();
  const habitsQuery = useHabits();
  const habitLogsQuery = useHabitLogs();
  const timetableQuery = useTimetable();
  const studySessionsQuery = useStudySessions(addDays(today, -30), today);
  const studySubjectsQuery = useStudySubjects();
  const studyProfileQuery = useStudyProfile();
  const weekStart = addDays(today, -parseISODate(today).getDay());
  const workoutsQuery = useWorkouts(weekStart, addDays(weekStart, 6));
  const bodyProfileQuery = useBodyProfile();

  const weatherKind: WeatherKind = useMemo(() => {
    const w = weatherQuery.data;
    if (!w) return 'clear-day';
    return classifyWeather(w.code, w.isDay);
  }, [weatherQuery.data]);

  const weatherStatusText = useMemo(() => {
    const cityName = cityQuery.data?.name ?? '서울';
    const w = weatherQuery.data;
    if (!w) return `${cityName} · 현재 날씨에 맞춰 배경색이 자동으로 바뀌어요.`;
    return `${cityName} · ${Math.round(w.temperature)}° ${describeWeather(w.code, w.isDay).label} 기준 배경 적용 중`;
  }, [cityQuery.data?.name, weatherQuery.data]);

  const previewPalette = useMemo(
    () => resolveWidgetPalette(draft, resolvedScheme, weatherKind),
    [draft, resolvedScheme, weatherKind],
  );

  // 실제 사용자 데이터 기반 미리보기 데이터 (비어 있으면 샘플 표시)
  const previewData = useMemo(() => {
    const dateLabel = formatDate(today);
    const todayEvents = (eventsQuery.data ?? []).filter((e) => e.event_date === today);
    const pendingTodos = (todosQuery.data ?? []).filter((t) => !t.done);
    const todayRoutines = routinesQuery.data ?? [];
    const rLogs = routineLogsQuery.data ?? new Map<string, Set<string>>();
    const hLogs = habitLogsQuery.data ?? new Map<string, Set<string>>();
    const activeHabits = habitsQuery.data ?? [];
    const activeNotes = notesQuery.data ?? [];

    // 오늘 요일 + 주간 시간표 추출 (0=월 .. 6=일)
    const nowDate = new Date();
    const jsDay = nowDate.getDay();
    const ttDay = (jsDay + 6) % 7;
    const nowMin = nowDate.getHours() * 60 + nowDate.getMinutes();
    const ttStore = timetableQuery.data;
    const activeSem =
      ttStore?.semesters.find((s) => s.isActive) ?? ttStore?.semesters[0] ?? null;
    type PreviewTimetableEntry = {
      id: string;
      name: string;
      startLabel: string;
      endLabel: string;
      timeLabel: string;
      room: string;
      color: string;
      startMin: number;
      endMin: number;
      isOngoing: boolean;
    };
    const byDay: PreviewTimetableEntry[][] = Array.from({ length: 7 }, () => []);
    let weeklyTotalCount = 0;
    if (ttStore && activeSem) {
      for (const c of ttStore.courses) {
        if (c.semesterId !== activeSem.id) continue;
        for (const s of c.slots) {
          if (s.day < 0 || s.day > 6) continue;
          const startLabel = formatMinutesClock(s.startMin, clockFormat);
          const endLabel = formatMinutesClock(s.endMin, clockFormat);
          byDay[s.day].push({
            id: `${c.id}-${s.day}-${s.startMin}`,
            name: c.name,
            startLabel,
            endLabel,
            timeLabel: `${startLabel} – ${endLabel}`,
            room: c.room,
            color: c.color,
            startMin: s.startMin,
            endMin: s.endMin,
            isOngoing: s.day === ttDay && nowMin >= s.startMin && nowMin < s.endMin,
          });
          weeklyTotalCount += 1;
        }
      }
      for (let d = 0; d < 7; d += 1) {
        byDay[d].sort((a, b) => a.startMin - b.startMin);
      }
    }
    const todayClasses = byDay[ttDay];
    const hasWeekend = byDay[5].length > 0 || byDay[6].length > 0;
    const maxWeekDays = activeSem?.showWeekend || hasWeekend ? 7 : 5;
    const fallbackTimetableItems = INITIAL_TIMETABLE_WIDGET_PROPS.items.map((item) => {
      const startLabel = formatTimeString(item.startLabel, clockFormat);
      const endLabel = formatTimeString(item.endLabel, clockFormat);
      return {
        ...item,
        startLabel,
        endLabel,
        timeLabel: `${startLabel} – ${endLabel}`,
      };
    });
    const fallbackWeeklyDays: WeeklyTimetableDay[] =
      INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS.days.map((day) => ({
        ...day,
        items: day.items.map((item) => {
          const startLabel = formatTimeString(item.startLabel, clockFormat);
          const endLabel = formatTimeString(item.endLabel, clockFormat);
          return {
            ...item,
            startLabel,
            endLabel,
            timeLabel: `${startLabel} – ${endLabel}`,
          };
        }),
      }));
    const fallbackEvents = INITIAL_EVENTS_WIDGET_PROPS.items.map((item) => {
      const parts = item.timeLabel.split(' – ');
      const formatted =
        parts.length === 2
          ? `${formatTimeString(parts[0], clockFormat)} – ${formatTimeString(parts[1], clockFormat)}`
          : formatTimeString(item.timeLabel, clockFormat);
      return { ...item, timeLabel: formatted };
    });
    const fallbackRoutines = INITIAL_ROUTINES_WIDGET_PROPS.items.map((item) => ({
      ...item,
      timeLabel: formatTimeString(item.timeLabel, clockFormat),
    }));

    const weeklyDays: WeeklyTimetableDay[] =
      weeklyTotalCount > 0
        ? Array.from({ length: maxWeekDays }, (_, d) => ({
            day: d,
            dayLabel: DAY_LABELS[d],
            isToday: d === ttDay,
            items: byDay[d],
          })).filter((d) => d.items.length > 0)
        : fallbackWeeklyDays;

    const todayStudySec = (studySessionsQuery.data ?? [])
      .filter((s) => s.study_date === today)
      .reduce((acc, s) => acc + s.seconds, 0);
    const studyHours = Math.floor(todayStudySec / 3600);
    const studyMins = Math.floor((todayStudySec % 3600) / 60);
    const studyLabel =
      todayStudySec === 0
        ? INITIAL_STUDY_WIDGET_PROPS.todayDurationLabel
        : studyHours > 0
          ? `${studyHours}시간 ${studyMins}분`
          : `${studyMins}분`;

    const goalMin = studyProfileQuery.data?.daily_goal_minutes ?? 180;
    const goalProgress =
      todayStudySec === 0
        ? INITIAL_STUDY_WIDGET_PROPS.goalProgress
        : Math.min(1, todayStudySec / Math.max(60, goalMin * 60));

    const allWeekWorkouts = workoutsQuery.data ?? [];
    const todayWorkouts = allWeekWorkouts.filter((w) => w.workout_date === today);
    const bodyWeight = bodyProfileQuery.data?.weight_kg ?? null;
    const todayWorkoutTotals = sumWorkouts(todayWorkouts, bodyWeight);
    const weekWorkoutTotals = sumWorkouts(allWeekWorkouts, bodyWeight);
    const weeklyWorkoutDays = new Set(allWeekWorkouts.map((w) => w.workout_date)).size;
    const workoutBadgeLabel =
      todayWorkouts.length > 0
        ? todayWorkoutTotals.calories > 0
          ? `${formatWorkoutMinutes(todayWorkoutTotals.minutes)} · ${formatKcal(todayWorkoutTotals.calories)}`
          : formatWorkoutMinutes(todayWorkoutTotals.minutes)
        : allWeekWorkouts.length > 0
          ? `이번 주 ${weeklyWorkoutDays}일`
          : `${INITIAL_WORKOUTS_WIDGET_PROPS.todayDurationLabel} · ${INITIAL_WORKOUTS_WIDGET_PROPS.todayCaloriesLabel}`;
    const workoutWeeklySummary =
      weeklyWorkoutDays > 0
        ? `이번 주 ${weeklyWorkoutDays}일 · ${formatWorkoutMinutes(weekWorkoutTotals.minutes)}`
        : INITIAL_WORKOUTS_WIDGET_PROPS.weeklySummaryLabel;
    const workoutItems: readonly WorkoutWidgetItem[] =
      todayWorkouts.length > 0
        ? todayWorkouts.slice(0, 3).map((w) => {
            const kcal = workoutCalories(w, bodyWeight);
            const mins = effectiveMinutes(w);
            return {
              id: w.id,
              title: w.title,
              categoryLabel: CATEGORY_LABELS[w.category],
              summary: workoutSummary(w),
              metricLabel:
                kcal !== null
                  ? formatKcal(kcal)
                  : mins !== null
                    ? formatWorkoutMinutes(mins)
                    : '',
            };
          })
        : INITIAL_WORKOUTS_WIDGET_PROPS.items;

    return {
      dateLabel,
      dayLabel: `${DAY_LABELS[ttDay]}요일`,
      semesterName: activeSem?.name ?? INITIAL_TIMETABLE_WIDGET_PROPS.semesterName,
      timetableItems:
        todayClasses.length > 0 ? todayClasses.slice(0, 3) : fallbackTimetableItems,
      weeklyTimetableDays: weeklyDays,
      weeklyTimetableTotalCount:
        weeklyTotalCount > 0 ? weeklyTotalCount : INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS.totalCount,
      todoPendingCount:
        pendingTodos.length > 0 ? pendingTodos.length : INITIAL_TODO_WIDGET_PROPS.pendingCount,
      todos:
        pendingTodos.length > 0
          ? pendingTodos.slice(0, 3).map((t) => ({
              id: t.id,
              title: t.title,
              dueLabel: t.due_date === today ? '오늘' : '',
              isOverdue: Boolean(t.due_date && t.due_date < today),
              done: t.done,
            }))
          : INITIAL_TODO_WIDGET_PROPS.items,
      eventCount:
        todayEvents.length > 0 ? todayEvents.length : INITIAL_EVENTS_WIDGET_PROPS.totalCount,
      events:
        todayEvents.length > 0
          ? todayEvents.slice(0, 3).map((e) => ({
              id: e.key,
              title: e.title,
              timeLabel: e.start_time ? timeLabel(e, clockFormat) : '종일',
              isAllDay: !e.start_time,
            }))
          : fallbackEvents,
      routineDoneCount:
        todayRoutines.length > 0
          ? todayRoutines.filter((r) => rLogs.get(r.id)?.has(today)).length
          : INITIAL_ROUTINES_WIDGET_PROPS.doneCount,
      routineTotalCount:
        todayRoutines.length > 0 ? todayRoutines.length : INITIAL_ROUTINES_WIDGET_PROPS.totalCount,
      routines:
        todayRoutines.length > 0
          ? todayRoutines.slice(0, 3).map((r) => ({
              id: r.id,
              title: r.title,
              timeLabel: r.time_of_day ? routineTimeLabel(r, clockFormat) : '오늘',
              done: rLogs.get(r.id)?.has(today) ?? false,
            }))
          : fallbackRoutines,
      habitDoneCount:
        activeHabits.length > 0
          ? activeHabits.filter((h) => hLogs.get(h.id)?.has(today)).length
          : INITIAL_HABITS_WIDGET_PROPS.doneCount,
      habitTotalCount:
        activeHabits.length > 0 ? activeHabits.length : INITIAL_HABITS_WIDGET_PROPS.totalCount,
      habits:
        activeHabits.length > 0
          ? activeHabits.slice(0, 3).map((h) => ({
              id: h.id,
              name: h.name,
              done: hLogs.get(h.id)?.has(today) ?? false,
              streak: 3,
            }))
          : INITIAL_HABITS_WIDGET_PROPS.items,
      noteCount:
        activeNotes.length > 0 ? activeNotes.length : INITIAL_NOTES_WIDGET_PROPS.totalCount,
      notes:
        activeNotes.length > 0
          ? activeNotes.slice(0, 2).map((n) => ({
              id: n.id,
              title: n.title.trim() || '제목 없음',
              preview: notePlainText(n.body).replace(/\s+/g, ' ').trim().slice(0, 60),
              pinned: n.pinned,
              updatedLabel: '오늘',
            }))
          : INITIAL_NOTES_WIDGET_PROPS.items,
      studyLabel,
      goalProgress,
      studySubjectsCount: studySubjectsQuery.data?.length ?? 0,
      workoutBadgeLabel,
      workoutWeeklySummary,
      workoutItems,
    };
  }, [
    bodyProfileQuery.data?.weight_kg,
    eventsQuery.data,
    habitLogsQuery.data,
    habitsQuery.data,
    notesQuery.data,
    routineLogsQuery.data,
    routinesQuery.data,
    studyProfileQuery.data?.daily_goal_minutes,
    studySessionsQuery.data,
    studySubjectsQuery.data?.length,
    timetableQuery.data,
    today,
    clockFormat,
    workoutsQuery.data,
    todosQuery.data,
  ]);

  const handleSave = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    try {
      await saveSettings(draft);
      closeScreen();
    } finally {
      setSaving(false);
    }
  }, [draft, saveSettings, saving]);

  const handleReset = useCallback(() => {
    setDraft(DEFAULT_WIDGET_DESIGN_SETTINGS);
  }, []);

  const surfaceStyle = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, 'card')
    : {
        backgroundColor: theme.backgroundElement,
        borderColor: theme.border,
        borderWidth: 1,
      };

  const wallpaperBgStyle =
    wallpaper === 'dark'
      ? { backgroundColor: '#11131A' }
      : wallpaper === 'light'
        ? { backgroundColor: '#E8EDF5' }
        : Platform.OS === 'web'
          ? ({
              backgroundImage:
                'linear-gradient(135deg, #1E3A8A 0%, #3B82F6 45%, #8B5CF6 100%)',
            } as object)
          : { backgroundColor: '#2B4C8C' };

  if (Platform.OS === 'web') {
    return (
      <View
        style={[
          styles.root,
          {
            backgroundColor: isGlass ? 'transparent' : theme.background,
            alignItems: 'center',
            justifyContent: 'center',
            padding: Spacing.four,
          },
        ]}>
        <View
          style={[
            surfaceStyle,
            {
              width: '100%',
              maxWidth: 400,
              borderRadius: Radius.large,
              padding: Spacing.four,
              alignItems: 'center',
              gap: Spacing.three,
            },
          ]}>
          <Smartphone size={26} color={theme.textSecondary} strokeWidth={1.8} />
          <View style={{ alignItems: 'center', gap: 6 }}>
            <ThemedText type="default" style={{ fontSize: 16, fontWeight: '700' }}>
              모바일 앱 전용 기능
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
              홈 화면 위젯 디자인 설정은 Android·iOS 앱에서만 이용할 수 있어요.
            </ThemedText>
          </View>
          <Button label="설정으로 돌아가기" variant="secondary" size="small" onPress={closeScreen} />
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top,
        },
      ]}>
      {isGlass ? <GlassBackdrop /> : null}

      {/* 상단 바 — 사진처럼 깔끔한 '위젯 설정' + 닫기(X) */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="기본값으로 되돌리기"
          onPress={handleReset}
          style={({ pressed }) => [
            styles.headerIconBtn,
            {
              backgroundColor: theme.backgroundSelected,
              borderColor: theme.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <RotateCcw size={15} color={theme.textSecondary} strokeWidth={2} />
        </Pressable>
        <ThemedText type="default" style={styles.headerTitle}>
          위젯 설정
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="닫기"
          onPress={closeScreen}
          style={({ pressed }) => [
            styles.headerIconBtn,
            {
              backgroundColor: theme.backgroundSelected,
              borderColor: theme.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <X size={17} color={theme.text} strokeWidth={2.2} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
          { paddingBottom: Math.max(insets.bottom, 16) + 92 },
        ]}
        showsVerticalScrollIndicator={false}>
        <View style={isWide ? styles.wideRow : styles.stack}>
          {/* 좌측 / 상단: 실시간 위젯 미리보기 스테이지 */}
          <View style={isWide ? styles.widePreviewCol : styles.stack}>
            <View style={[styles.previewStage, wallpaperBgStyle, { borderColor: theme.border }]}>
              {/* 배경화면 테스트 전환 칩 */}
              <View style={styles.wallpaperSwitchRow}>
                {(
                  [
                    { key: 'gradient', label: '배경화면', icon: CloudSun },
                    { key: 'dark', label: '어두운 배경', icon: Moon },
                    { key: 'light', label: '밝은 배경', icon: Sun },
                  ] as const
                ).map((item) => {
                  const active = wallpaper === item.key;
                  const Icon = item.icon;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      onPress={() => setWallpaper(item.key)}
                      style={({ pressed }) => [
                        styles.wallpaperChip,
                        {
                          backgroundColor: active
                            ? 'rgba(255,255,255,0.92)'
                            : 'rgba(9,9,11,0.42)',
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}>
                      <Icon
                        size={11}
                        color={active ? '#09090B' : '#FFFFFF'}
                        strokeWidth={2.2}
                      />
                      <ThemedText
                        type="smallBold"
                        style={{
                          fontSize: 11,
                          color: active ? '#09090B' : '#FFFFFF',
                        }}>
                        {item.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>

              {/* 실제 위젯 미리보기 카드 */}
              <View style={styles.previewCenter}>
                <WidgetLivePreview
                  widgetKey={previewKey}
                  palette={previewPalette}
                  data={previewData}
                />
              </View>
            </View>

            {/* 미리볼 위젯 선택 */}
            <View style={styles.previewSelectorWrap}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.previewChipRow}>
                {WIDGET_PREVIEW_TABS.map((item) => {
                  const selected = item.key === previewKey;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      onPress={() => setPreviewKey(item.key)}
                      style={({ pressed }) => [
                        styles.previewTabChip,
                        {
                          backgroundColor: selected ? theme.tint : theme.backgroundElement,
                          borderColor: selected ? theme.tint : theme.border,
                          opacity: pressed ? 0.78 : 1,
                        },
                      ]}>
                      <ThemedText
                        type="smallBold"
                        style={{
                          color: selected ? theme.onTint : theme.text,
                          fontSize: 12,
                        }}>
                        {item.label}
                      </ThemedText>
                      <ThemedText
                        type="small"
                        style={{
                          color: selected ? theme.onTint : theme.textSecondary,
                          opacity: selected ? 0.78 : 0.85,
                          fontSize: 10,
                        }}>
                        {item.size}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>

          {/* 우측 / 하단: 사진 구성 그대로 [배경] [투명도] [글자색상] */}
          <View style={isWide ? styles.wideControlCol : styles.stack}>
            {/* 1. 배경 */}
            <View style={[styles.sectionCard, surfaceStyle]}>
              <View style={styles.sectionTitleRow}>
                <ThemedText type="default" style={styles.sectionLabel}>
                  배경
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {draft.backgroundMode === 'dark'
                    ? '모노크롬 다크'
                    : draft.backgroundMode === 'light'
                      ? '스튜디오 화이트'
                      : draft.backgroundMode === 'system'
                        ? '기기 다크/라이트 자동'
                        : '현재 날씨 테마'}
                </ThemedText>
              </View>
              <Segmented
                options={BG_MODE_OPTIONS}
                value={draft.backgroundMode}
                onChange={(backgroundMode) => setDraft((prev) => ({ ...prev, backgroundMode }))}
                singleLine
              />
              {draft.backgroundMode === 'weather' ? (
                <View
                  style={[
                    styles.infoBanner,
                    {
                      backgroundColor: theme.backgroundSelected,
                      borderColor: theme.border,
                    },
                  ]}>
                  <CloudSun size={14} color={theme.textSecondary} strokeWidth={2} />
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={styles.infoBannerText}>
                    {weatherStatusText}
                  </ThemedText>
                </View>
              ) : null}
              {draft.backgroundMode === 'system' ? (
                <View
                  style={[
                    styles.infoBanner,
                    {
                      backgroundColor: theme.backgroundSelected,
                      borderColor: theme.border,
                    },
                  ]}>
                  <Smartphone size={14} color={theme.textSecondary} strokeWidth={2} />
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={styles.infoBannerText}>
                    휴대폰의 다크·라이트 모드 전환에 맞춰 위젯 배경이 자동으로 바뀌어요.
                  </ThemedText>
                </View>
              ) : null}
            </View>

            {/* 2. 투명도 */}
            <View style={[styles.sectionCard, surfaceStyle]}>
              <View style={styles.sectionTitleRow}>
                <ThemedText type="default" style={styles.sectionLabel}>
                  투명도
                </ThemedText>
                <ThemedText type="default" style={styles.percentValue}>
                  {`${draft.transparency}%`}
                </ThemedText>
              </View>

              <TransparencySlider
                value={draft.transparency}
                onChange={(transparency) => setDraft((prev) => ({ ...prev, transparency }))}
              />

              <View style={styles.presetRow}>
                {TRANSPARENCY_PRESETS.map((pct) => {
                  const active = draft.transparency === pct;
                  return (
                    <Pressable
                      key={pct}
                      accessibilityRole="button"
                      onPress={() => setDraft((prev) => ({ ...prev, transparency: pct }))}
                      style={({ pressed }) => [
                        styles.presetBtn,
                        {
                          backgroundColor: active ? theme.tint : theme.backgroundSelected,
                          borderColor: active ? theme.tint : theme.border,
                          opacity: pressed ? 0.78 : 1,
                        },
                      ]}>
                      <ThemedText
                        type="smallBold"
                        style={{
                          fontSize: 11,
                          color: active ? theme.onTint : theme.textSecondary,
                        }}>
                        {`${pct}%`}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. 글자색상 */}
            <View style={[styles.sectionCard, surfaceStyle]}>
              <View style={styles.textColorRow}>
                <View style={styles.textColorTitleWrap}>
                  <ThemedText type="default" style={styles.sectionLabel}>
                    글자색상
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {draft.textColorMode === 'auto'
                      ? '배경 밝기에 맞춰 자동'
                      : draft.textColorMode === 'white'
                        ? '흰색 고정 (어두운 배경화면 추천)'
                        : '검은색 고정 (밝은 배경화면 추천)'}
                  </ThemedText>
                </View>
              </View>
              <Segmented
                options={TEXT_COLOR_OPTIONS}
                value={draft.textColorMode}
                onChange={(textColorMode) => setDraft((prev) => ({ ...prev, textColorMode }))}
                singleLine
              />
            </View>

            {/* 지원 위젯 안내 */}
            <View
              style={[
                styles.guideBox,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}>
              <Sliders size={14} color={theme.textSecondary} strokeWidth={2} />
              <ThemedText type="small" themeColor="textSecondary" style={styles.guideText}>
                저장하면 홈 화면에 배치된 모든 위젯(오늘 통합 4×2·4×4, 오늘 시간표, 주간 시간표,
                할 일, 일정, 루틴, 공부, 습관, 메모)에 디자인이 바로 반영돼요.
              </ThemedText>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* 하단 고정 액션 바 — 사진처럼 [취소] [저장] */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.background,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}>
        <View style={[styles.footerInner, isWide && styles.footerInnerWide]}>
          <View style={styles.footerBtnWrap}>
            <Button label="취소" variant="secondary" onPress={closeScreen} disabled={saving} />
          </View>
          <View style={styles.footerBtnWrap}>
            <Button label="저장" onPress={handleSave} loading={saving} disabled={saving} />
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * 0% ~ 100% 부드러운 드래그·탭 지원 투명도 슬라이더 (Android · iOS · Web 공용).
 */
function TransparencySlider({
  value,
  onChange,
}: {
  value: number;
  onChange: (next: number) => void;
}) {
  const theme = useTheme();
  const trackRef = useRef<ComponentRef<typeof View>>(null);
  const metricsRef = useRef<{ x: number; width: number }>({ x: 0, width: 1 });

  const updateFromPageX = useCallback(
    (pageX: number, fallbackLocationX?: number) => {
      const { x, width } = metricsRef.current;
      if (width <= 1) return;
      const rel = x > 0 || pageX > 0 ? pageX - x : (fallbackLocationX ?? 0);
      const ratio = Math.max(0, Math.min(1, rel / width));
      onChange(clampTransparency(Math.round(ratio * 100)));
    },
    [onChange],
  );

  const handleGrant = useCallback(
    (e: GestureResponderEvent) => {
      const { pageX, locationX } = e.nativeEvent;
      if (trackRef.current && typeof trackRef.current.measureInWindow === 'function') {
        trackRef.current.measureInWindow((x: number, _y: number, width: number) => {
          if (width > 1) {
            metricsRef.current = { x, width };
            updateFromPageX(pageX, locationX);
          }
        });
      } else {
        const width = metricsRef.current.width;
        if (width > 1) {
          onChange(clampTransparency(Math.round((locationX / width) * 100)));
        }
      }
    },
    [onChange, updateFromPageX],
  );

  const handleMove = useCallback(
    (e: GestureResponderEvent) => {
      updateFromPageX(e.nativeEvent.pageX, e.nativeEvent.locationX);
    },
    [updateFromPageX],
  );

  const pct = clampTransparency(value);

  return (
    <View
      ref={trackRef}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="위젯 투명도"
      accessibilityValue={{ min: 0, max: 100, now: pct, text: `${pct}%` }}
      onLayout={(e) => {
        metricsRef.current.width = Math.max(1, e.nativeEvent.layout.width);
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={handleGrant}
      onResponderMove={handleMove}
      style={styles.sliderTouchArea}>
      <View style={[styles.sliderTrack, { backgroundColor: theme.backgroundSelected }]}>
        <View
          style={[
            styles.sliderFill,
            {
              width: `${pct}%`,
              backgroundColor: theme.tint,
            },
          ]}
        />
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.sliderThumb,
          {
            left: `${pct}%`,
            backgroundColor: theme.backgroundElement,
            borderColor: theme.tint,
          },
        ]}
      />
    </View>
  );
}

type PreviewData = {
  dateLabel: string;
  dayLabel: string;
  semesterName: string;
  timetableItems: readonly {
    id: string;
    name: string;
    startLabel: string;
    endLabel: string;
    timeLabel: string;
    room: string;
    color: string;
    isOngoing?: boolean;
  }[];
  weeklyTimetableDays: readonly WeeklyTimetableDay[];
  weeklyTimetableTotalCount: number;
  todoPendingCount: number;
  todos: readonly {
    id: string;
    title: string;
    dueLabel: string;
    isOverdue: boolean;
    done: boolean;
  }[];
  eventCount: number;
  events: readonly { id: string; title: string; timeLabel: string; isAllDay: boolean }[];
  routineDoneCount: number;
  routineTotalCount: number;
  routines: readonly { id: string; title: string; timeLabel: string; done: boolean }[];
  habitDoneCount: number;
  habitTotalCount: number;
  habits: readonly { id: string; name: string; done: boolean; streak: number }[];
  noteCount: number;
  notes: readonly {
    id: string;
    title: string;
    preview: string;
    pinned: boolean;
    updatedLabel: string;
  }[];
  studyLabel: string;
  goalProgress: number;
  workoutBadgeLabel: string;
  workoutWeeklySummary: string;
  workoutItems: readonly WorkoutWidgetItem[];
};

function WidgetLivePreview({
  widgetKey,
  palette: c,
  data,
}: {
  widgetKey: PreviewWidgetKey;
  palette: WidgetPalette;
  data: PreviewData;
}) {
  const isLarge = widgetKey === 'dashboard-large' || widgetKey === 'timetable-weekly';

  return (
    <View
      style={[
        styles.widgetFrame,
        isLarge ? styles.widgetFrameLarge : styles.widgetFrameMedium,
        { backgroundColor: c.bg },
      ]}>
      {widgetKey === 'dashboard-medium' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>멀어서 · 오늘</ThemedText>
            </View>
            <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                {`루틴 ${data.routineDoneCount}/${data.routineTotalCount} · ${data.studyLabel}`}
              </ThemedText>
            </View>
          </View>
          <View style={[styles.wRowCard, { backgroundColor: c.surface }]}>
            <ThemedText style={[styles.wTagLabel, { color: c.tint }]}>
              {`할 일 (${data.todoPendingCount})`}
            </ThemedText>
            <ThemedText numberOfLines={1} style={[styles.wRowText, { color: c.text }]}>
              {data.todos[0]?.title ?? '남은 할 일이 없어요'}
            </ThemedText>
          </View>
          <View style={[styles.wRowCard, { backgroundColor: c.surface }]}>
            <ThemedText style={[styles.wTagLabel, { color: c.warm }]}>
              {`일정 (${data.eventCount})`}
            </ThemedText>
            <ThemedText numberOfLines={1} style={[styles.wRowText, { color: c.text }]}>
              {data.events[0]
                ? `${data.events[0].timeLabel} ${data.events[0].title}`
                : '오늘 일정이 없어요'}
            </ThemedText>
          </View>
        </View>
      ) : null}

      {widgetKey === 'dashboard-large' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>
                {`멀어서 · ${data.dateLabel}`}
              </ThemedText>
            </View>
            <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                {`할 일 ${data.todoPendingCount} · 일정 ${data.eventCount}`}
              </ThemedText>
            </View>
          </View>
          <View style={styles.wQuickRow}>
            {['+ 할 일', '+ 일정', '▶ 공부', '+ 메모'].map((lbl) => (
              <View key={lbl} style={[styles.wQuickBtn, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wQuickText, { color: c.tint }]}>{lbl}</ThemedText>
              </View>
            ))}
          </View>
          <View style={[styles.wRowCard, { backgroundColor: c.surface }]}>
            <ThemedText style={[styles.wTagLabel, { color: c.warm }]}>
              {`루틴 (${data.routineDoneCount}/${data.routineTotalCount})`}
            </ThemedText>
            <ThemedText numberOfLines={1} style={[styles.wRowText, { color: c.text }]}>
              {data.routines[0]
                ? `${data.routines[0].timeLabel} ${data.routines[0].title}`
                : '오늘 루틴 없음'}
            </ThemedText>
          </View>
          <View style={[styles.wGroupCard, { backgroundColor: c.surface }]}>
            <View style={styles.wHeaderRow}>
              <ThemedText style={[styles.wTagLabel, { color: c.tint }]}>할 일</ThemedText>
              <ThemedText style={[styles.wMeta, { color: c.textSecondary }]}>
                {`${data.todoPendingCount}개 남음`}
              </ThemedText>
            </View>
            {data.todos.slice(0, 2).map((t) => (
              <View key={t.id} style={styles.wCheckRow}>
                <View
                  style={[
                    styles.wCheckBox,
                    { backgroundColor: t.done ? c.tint : c.checkEmpty },
                  ]}>
                  <ThemedText style={{ fontSize: 9, fontWeight: '700', color: c.onTint }}>
                    {t.done ? '✓' : ''}
                  </ThemedText>
                </View>
                <ThemedText
                  numberOfLines={1}
                  style={[styles.wRowText, { color: t.done ? c.textSecondary : c.text }]}>
                  {t.title}
                </ThemedText>
              </View>
            ))}
          </View>
          <View style={[styles.wRowCard, { backgroundColor: c.surface }]}>
            <ThemedText style={[styles.wTagLabel, { color: c.warm }]}>
              {`일정 (${data.eventCount})`}
            </ThemedText>
            <ThemedText numberOfLines={1} style={[styles.wRowText, { color: c.text }]}>
              {data.events[0]
                ? `${data.events[0].timeLabel} ${data.events[0].title}`
                : '오늘 일정 없음'}
            </ThemedText>
          </View>
          <View style={[styles.wRowCard, { backgroundColor: c.surface }]}>
            <ThemedText style={[styles.wTagLabel, { color: c.tint }]}>공부</ThemedText>
            <ThemedText style={[styles.wRowTextBold, { color: c.text }]}>
              {data.studyLabel}
            </ThemedText>
          </View>
        </View>
      ) : null}

      {widgetKey === 'timetable-today' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>오늘 시간표</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.dayLabel} · ${data.timetableItems.length}개`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>전체 보기</ThemedText>
            </View>
          </View>
          {data.timetableItems.slice(0, 3).map((item) => {
            const ongoing = Boolean(item.isOngoing);
            const isLightPalette = c.text === '#09090B';
            const cardBg = ongoing ? (isLightPalette ? '#09090B' : '#FFFFFF') : c.surface;
            const titleColor = ongoing ? (isLightPalette ? '#FFFFFF' : '#09090B') : c.text;
            const subColor = ongoing
              ? isLightPalette
                ? '#D4D4D8'
                : '#3F3F46'
              : c.textSecondary;
            const timeColor = ongoing ? (isLightPalette ? '#FFFFFF' : '#09090B') : c.tint;
            const badgeBg = isLightPalette ? '#FFFFFF' : '#09090B';
            const badgeText = isLightPalette ? '#09090B' : '#FFFFFF';

            return (
              <View key={item.id} style={[styles.wRowCard, { backgroundColor: cardBg }]}>
                <View style={[styles.wColorBarTall, { backgroundColor: item.color }]} />
                <View style={styles.wTimetableBody}>
                  <View style={styles.wHeaderRow}>
                    <ThemedText numberOfLines={1} style={[styles.wRowTextBold, { color: titleColor }]}>
                      {item.name}
                    </ThemedText>
                    {ongoing ? (
                      <View style={[styles.wBadge, { backgroundColor: badgeBg }]}>
                        <ThemedText style={[styles.wBadgeText, { color: badgeText, fontSize: 9 }]}>
                          진행 중
                        </ThemedText>
                      </View>
                    ) : item.room ? (
                      <ThemedText
                        numberOfLines={1}
                        style={[styles.wMeta, { color: subColor }]}>
                        {item.room}
                      </ThemedText>
                    ) : null}
                  </View>
                  <ThemedText style={[styles.wTagLabel, { color: timeColor }]}>
                    {`${item.timeLabel || `${item.startLabel} – ${item.endLabel}`}${ongoing && item.room ? ` · ${item.room}` : ''}`}
                  </ThemedText>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {widgetKey === 'timetable-weekly' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>주간 시간표</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.semesterName} · ${data.weeklyTimetableTotalCount}개`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>전체 보기</ThemedText>
            </View>
          </View>
          {data.weeklyTimetableDays.slice(0, 3).map((dayEntry) => (
            <View key={`wk-${dayEntry.day}`} style={styles.wWeekDayGroup}>
              <View style={styles.wWeekDayHeader}>
                <View
                  style={[
                    styles.wWeekDayPill,
                    { backgroundColor: dayEntry.isToday ? c.tint : c.tintSoft },
                  ]}>
                  <ThemedText
                    style={[
                      styles.wWeekDayPillText,
                      { color: dayEntry.isToday ? c.onTint : c.tint },
                    ]}>
                    {dayEntry.isToday
                      ? `${dayEntry.dayLabel}요일 · 오늘`
                      : `${dayEntry.dayLabel}요일`}
                  </ThemedText>
                </View>
                <ThemedText style={[styles.wMeta, { color: c.textSecondary }]}>
                  {`${dayEntry.items.length}개`}
                </ThemedText>
              </View>
              {dayEntry.items.slice(0, 2).map((item) => {
                const ongoing = dayEntry.isToday && Boolean(item.isOngoing);
                const isLightPalette = c.text === '#09090B';
                const cardBg = ongoing ? (isLightPalette ? '#09090B' : '#FFFFFF') : c.surface;
                const titleColor = ongoing ? (isLightPalette ? '#FFFFFF' : '#09090B') : c.text;
                const subColor = ongoing
                  ? isLightPalette
                    ? '#D4D4D8'
                    : '#3F3F46'
                  : c.textSecondary;
                const timeColor = ongoing ? (isLightPalette ? '#FFFFFF' : '#09090B') : c.tint;
                const badgeBg = isLightPalette ? '#FFFFFF' : '#09090B';
                const badgeText = isLightPalette ? '#09090B' : '#FFFFFF';

                return (
                  <View key={item.id} style={[styles.wRowCard, { backgroundColor: cardBg }]}>
                    <View style={[styles.wColorBarTall, { backgroundColor: item.color }]} />
                    <View style={styles.wTimetableBody}>
                      <View style={styles.wHeaderRow}>
                        <ThemedText
                          numberOfLines={1}
                          style={[styles.wRowTextBold, { color: titleColor }]}>
                          {item.name}
                        </ThemedText>
                        {ongoing ? (
                          <View style={[styles.wBadge, { backgroundColor: badgeBg }]}>
                            <ThemedText
                              style={[styles.wBadgeText, { color: badgeText, fontSize: 9 }]}>
                              진행 중
                            </ThemedText>
                          </View>
                        ) : item.room ? (
                          <ThemedText
                            numberOfLines={1}
                            style={[styles.wMeta, { color: subColor }]}>
                            {item.room}
                          </ThemedText>
                        ) : null}
                      </View>
                      <ThemedText style={[styles.wTagLabel, { color: timeColor }]}>
                        {`${item.timeLabel || `${item.startLabel} – ${item.endLabel}`}${ongoing && item.room ? ` · ${item.room}` : ''}`}
                      </ThemedText>
                    </View>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      {widgetKey === 'todos' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>할 일</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.todoPendingCount}개`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>+ 추가</ThemedText>
            </View>
          </View>
          {data.todos.slice(0, 3).map((item) => (
            <View key={item.id} style={[styles.wRowCard, { backgroundColor: c.surface }]}>
              <View
                style={[
                  styles.wCheckBox,
                  { backgroundColor: item.done ? c.tint : c.checkEmpty },
                ]}>
                <ThemedText style={{ fontSize: 9, fontWeight: '700', color: c.onTint }}>
                  {item.done ? '✓' : ''}
                </ThemedText>
              </View>
              <ThemedText
                numberOfLines={1}
                style={[styles.wRowText, { color: item.done ? c.textSecondary : c.text }]}>
                {item.title}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}

      {widgetKey === 'events' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.warm }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>일정</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.eventCount}건`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>+ 추가</ThemedText>
            </View>
          </View>
          {data.events.slice(0, 2).map((item) => (
            <View key={item.id} style={[styles.wRowCard, { backgroundColor: c.surface }]}>
              <View
                style={[styles.wDot, { backgroundColor: item.isAllDay ? c.warm : c.tint }]}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText numberOfLines={1} style={[styles.wRowTextBold, { color: c.text }]}>
                  {item.title}
                </ThemedText>
                <ThemedText style={[styles.wMeta, { color: c.textSecondary }]}>
                  {item.timeLabel}
                </ThemedText>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {widgetKey === 'routines' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.warm }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>하루 루틴</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.routineDoneCount}/${data.routineTotalCount}`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>+ 추가</ThemedText>
            </View>
          </View>
          {data.routines.slice(0, 3).map((item) => (
            <View key={item.id} style={[styles.wRowCard, { backgroundColor: c.surface }]}>
              <View
                style={[
                  styles.wCheckBox,
                  { backgroundColor: item.done ? c.success : c.checkEmpty },
                ]}>
                <ThemedText style={{ fontSize: 9, fontWeight: '700', color: c.onTint }}>
                  {item.done ? '✓' : ''}
                </ThemedText>
              </View>
              <ThemedText style={[styles.wTagLabel, { color: c.tint }]}>
                {item.timeLabel}
              </ThemedText>
              <ThemedText
                numberOfLines={1}
                style={[styles.wRowText, { color: item.done ? c.textSecondary : c.text }]}>
                {item.title}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}

      {widgetKey === 'study' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>공부 타이머</ThemedText>
              <ThemedText style={[styles.wMeta, { color: c.warm, fontWeight: '700' }]}>
                🔥 6일
              </ThemedText>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>▶ 시작</ThemedText>
            </View>
          </View>
          <View style={[styles.wGroupCard, { backgroundColor: c.surface }]}>
            <View style={styles.wHeaderRow}>
              <ThemedText style={{ fontSize: 18, fontWeight: '700', color: c.text }}>
                {data.studyLabel}
              </ThemedText>
              <ThemedText style={[styles.wMeta, { color: c.textSecondary }]}>
                {`목표 ${Math.round(data.goalProgress * 100)}%`}
              </ThemedText>
            </View>
            <View style={[styles.wProgressTrack, { backgroundColor: c.checkEmpty }]}>
              <View
                style={[
                  styles.wProgressFill,
                  {
                    width: `${Math.round(data.goalProgress * 100)}%`,
                    backgroundColor: c.tint,
                  },
                ]}
              />
            </View>
          </View>
          <View style={styles.wQuickRow}>
            <View style={[styles.wQuickBtn, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wQuickText, { color: c.tint }]}>✈️ 비행기</ThemedText>
            </View>
            <View style={[styles.wQuickBtn, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wQuickText, { color: c.tint }]}>🚀 우주선</ThemedText>
            </View>
          </View>
        </View>
      ) : null}

      {widgetKey === 'workouts' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.success }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>운동</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.success }]}>
                  {data.workoutBadgeLabel}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>+ 기록</ThemedText>
            </View>
          </View>
          {data.workoutItems.slice(0, 2).map((item) => (
            <View key={item.id} style={[styles.wRowCard, { backgroundColor: c.surface }]}>
              <View style={[styles.wWeekDayPill, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wWeekDayPillText, { color: c.tint }]}>
                  {item.categoryLabel}
                </ThemedText>
              </View>
              <View style={styles.wTimetableBody}>
                <View style={styles.wHeaderRow}>
                  <ThemedText numberOfLines={1} style={[styles.wRowTextBold, { color: c.text }]}>
                    {item.title}
                  </ThemedText>
                  {item.metricLabel ? (
                    <ThemedText style={[styles.wTagLabel, { color: c.success }]}>
                      {item.metricLabel}
                    </ThemedText>
                  ) : null}
                </View>
                <ThemedText numberOfLines={1} style={[styles.wMeta, { color: c.textSecondary }]}>
                  {item.summary}
                </ThemedText>
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {widgetKey === 'habits' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.success }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>습관</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.habitDoneCount}/${data.habitTotalCount}`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>+ 추가</ThemedText>
            </View>
          </View>
          {data.habits.slice(0, 3).map((item) => (
            <View key={item.id} style={[styles.wRowCard, { backgroundColor: c.surface }]}>
              <View
                style={[
                  styles.wCircleCheck,
                  { backgroundColor: item.done ? c.success : c.checkEmpty },
                ]}>
                <ThemedText style={{ fontSize: 9, fontWeight: '700', color: c.onTint }}>
                  {item.done ? '✓' : ''}
                </ThemedText>
              </View>
              <ThemedText
                numberOfLines={1}
                style={[styles.wRowText, { color: item.done ? c.textSecondary : c.text }]}>
                {item.name}
              </ThemedText>
              <ThemedText style={[styles.wMeta, { color: c.warm, fontWeight: '700' }]}>
                {`🔥 ${item.streak}일`}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}

      {widgetKey === 'notes' ? (
        <View style={styles.wCol}>
          <View style={styles.wHeaderRow}>
            <View style={styles.wHeaderLeft}>
              <View style={[styles.wDot, { backgroundColor: c.tint }]} />
              <ThemedText style={[styles.wTitle, { color: c.text }]}>메모</ThemedText>
              <View style={[styles.wBadge, { backgroundColor: c.tintSoft }]}>
                <ThemedText style={[styles.wBadgeText, { color: c.tint }]}>
                  {`${data.noteCount}개`}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.wActionChip, { backgroundColor: c.tintSoft }]}>
              <ThemedText style={[styles.wActionText, { color: c.tint }]}>+ 새 메모</ThemedText>
            </View>
          </View>
          {data.notes.slice(0, 2).map((item) => (
            <View key={item.id} style={[styles.wGroupCard, { backgroundColor: c.surface }]}>
              <View style={styles.wHeaderRow}>
                <ThemedText numberOfLines={1} style={[styles.wRowTextBold, { color: c.text }]}>
                  {item.pinned ? `📌 ${item.title}` : item.title}
                </ThemedText>
                <ThemedText style={[styles.wMeta, { color: c.textSecondary }]}>
                  {item.updatedLabel}
                </ThemedText>
              </View>
              {item.preview ? (
                <ThemedText numberOfLines={1} style={[styles.wMeta, { color: c.textSecondary }]}>
                  {item.preview}
                </ThemedText>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    height: 54,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontWeight: '700',
    fontSize: 17,
  },
  headerIconBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.three,
    gap: Spacing.three,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  scrollContentWide: {
    maxWidth: 1080,
    padding: Spacing.four,
  },
  stack: {
    gap: Spacing.three,
  },
  wideRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
  },
  widePreviewCol: {
    flex: 1.05,
    minWidth: 0,
    gap: Spacing.three,
  },
  wideControlCol: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.three,
  },
  previewStage: {
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.three,
    minHeight: 244,
    gap: Spacing.three,
    overflow: 'hidden',
  },
  wallpaperSwitchRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 6,
  },
  wallpaperChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.small,
  },
  previewCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.one,
  },
  previewSelectorWrap: {
    marginHorizontal: -Spacing.one,
  },
  previewChipRow: {
    paddingHorizontal: Spacing.one,
    gap: 6,
  },
  previewTabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  sectionCard: {
    borderRadius: Radius.large,
    padding: Spacing.three + 2,
    gap: Spacing.two + 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  sectionLabel: {
    fontWeight: '700',
    fontSize: 15,
  },
  percentValue: {
    fontWeight: '700',
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  infoBannerText: {
    flex: 1,
    lineHeight: 17,
  },
  sliderTouchArea: {
    height: 36,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: 6,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  sliderFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  sliderThumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    marginLeft: -11,
    borderRadius: Radius.full,
    borderWidth: 2.5,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
  },
  presetBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textColorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textColorTitleWrap: {
    gap: 2,
  },
  guideBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  guideText: {
    flex: 1,
    lineHeight: 18,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two + 4,
  },
  footerInner: {
    flexDirection: 'row',
    gap: Spacing.two + 2,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  footerInnerWide: {
    maxWidth: 1080,
  },
  footerBtnWrap: {
    flex: 1,
  },
  /* Live widget mockup styles */
  widgetFrame: {
    width: '100%',
    maxWidth: 332,
    borderRadius: 20,
    padding: 12,
  },
  widgetFrameMedium: {
    minHeight: 148,
  },
  widgetFrameLarge: {
    minHeight: 274,
  },
  wCol: {
    gap: 7,
  },
  wHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  wHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  wDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
  },
  wTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  wBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  wBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  wActionChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  wActionText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  wQuickRow: {
    flexDirection: 'row',
    gap: 5,
  },
  wQuickBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  wQuickText: {
    fontSize: 10,
    fontWeight: '700',
  },
  wRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  wGroupCard: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 5,
  },
  wTagLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  wRowText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
  },
  wRowTextBold: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  wMeta: {
    fontSize: 10.5,
  },
  wCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wCheckBox: {
    width: 16,
    height: 16,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wCircleCheck: {
    width: 16,
    height: 16,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wColorBar: {
    width: 4,
    height: 18,
    borderRadius: 99,
  },
  wColorBarTall: {
    width: 4,
    height: 28,
    borderRadius: 99,
  },
  wTimetableBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  wWeekDayGroup: {
    gap: 4,
  },
  wWeekDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wWeekDayPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  wWeekDayPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  wProgressTrack: {
    height: 6,
    borderRadius: 99,
    overflow: 'hidden',
  },
  wProgressFill: {
    height: '100%',
    borderRadius: 99,
  },
});
