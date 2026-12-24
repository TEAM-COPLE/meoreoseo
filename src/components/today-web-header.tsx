import { router } from 'expo-router';
import {
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Droplets,
  Plus,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { ThemedModal } from '@/components/ui/themed-modal';
import {
  getWeatherAtmosphere,
  WeatherBackdrop,
} from '@/components/weather-backdrop';
import { WeatherCityPicker } from '@/components/weather-city-picker';
import { WeatherIcon } from '@/components/weather-icon';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useEvents } from '@/hooks/use-events';
import { useResponsive } from '@/hooks/use-responsive';
import { useRoutineLogs, useRoutines } from '@/hooks/use-routines';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { useTimetable } from '@/hooks/use-timetable';
import type { TodaySectionId } from '@/hooks/use-today-layout';
import { useTodos } from '@/hooks/use-todos';
import {
  useSaveWeatherCity,
  useWeather,
  useWeatherCity,
} from '@/hooks/use-weather';
import { formatClockHour } from '@/lib/clock-format';
import { formatDate, parseISODate, yearMonthOf } from '@/lib/dates';
import { todoStartOf } from '@/lib/repeat';
import { routinesForDate } from '@/lib/routines';
import {
  describeWeather,
  formatTemperature,
  isOfflineWeatherError,
} from '@/lib/weather';

const UMBRELLA_RAIN_CHANCE = 50;

type Props = {
  today: string;
  hidden: readonly TodaySectionId[];
  showWeatherPill: boolean;
  showSummary: boolean;
  /** true 면 모바일/좁은 화면용 상단 메타 헤더(날짜·날씨 알약·요약·빠른 추가)로 렌더링한다. */
  compact?: boolean;
  editingLayout: boolean;
  onToggleEdit: () => void;
};

/**
 * 오늘 화면 상단 헤더 (웹 데스크톱 + 모바일 공용).
 * - 웹: "오늘  12월 22일 (화)  [☀️ 서울 6° · 구름 많음 · 💧 20%]" + 요약 + 오른쪽 액션
 * - 모바일(compact): Screen 기본 제목("오늘") 아래에 날짜·그라데이션 날씨 알약·한 줄 요약·빠른 추가 배치
 * - 숨김 처리한 섹션은 상단 요약에서도 자동으로 제외된다.
 * - 날씨 알약을 누르면 현재 날씨 배경 디자인이 그대로 적용된 상세 날씨 팝업이 열린다.
 */
export function TodayWebHeader({
  today,
  hidden,
  showWeatherPill,
  showSummary,
  compact = false,
  editingLayout,
  onToggleEdit,
}: Props) {
  const theme = useTheme();
  const responsive = useResponsive();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassPill = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'pill') : null;

  const [weatherModalOpen, setWeatherModalOpen] = useState(false);

  const city = useWeatherCity();
  const weather = useWeather(city.data);
  const timetable = useTimetable();
  const events = useEvents(yearMonthOf(today));
  const todos = useTodos();
  const routines = useRoutines();
  const routineLogs = useRoutineLogs();

  // 오늘 요약 지표 계산
  const { todayClassCount, hasSemesterCourses } = useMemo(() => {
    const store = timetable.data;
    const activeSem = store?.semesters.find((s) => s.isActive) ?? store?.semesters[0] ?? null;
    const courses = (store?.courses ?? []).filter((c) => c.semesterId === activeSem?.id);
    const todayDay = (parseISODate(today).getDay() + 6) % 7;
    let count = 0;
    for (const c of courses) {
      for (const s of c.slots) {
        if (s.day === todayDay) count += 1;
      }
    }
    return { todayClassCount: count, hasSemesterCourses: courses.length > 0 };
  }, [timetable.data, today]);
  const todayEventCount = useMemo(
    () => (events.data ?? []).filter((e) => e.event_date === today).length,
    [events.data, today],
  );

  const incompleteTodayTodoCount = useMemo(() => {
    const list = todos.data ?? [];
    return list.filter((t) => {
      if (t.done) return false;
      const start = todoStartOf(t);
      if (!t.due_date) return true;
      if (start && start <= today && t.due_date >= today) return true;
      return t.due_date <= today;
    }).length;
  }, [todos.data, today]);

  const { routineDoneCount, routineTotalCount } = useMemo(() => {
    const todayRoutines = routinesForDate(routines.data ?? [], today);
    const logsMap = routineLogs.data;
    const doneCount = todayRoutines.filter(
      (r) => logsMap?.get(r.id)?.has(today) ?? false,
    ).length;
    return { routineDoneCount: doneCount, routineTotalCount: todayRoutines.length };
  }, [routines.data, routineLogs.data, today]);

  const summaryParts = useMemo(() => {
    const parts: string[] = [];
    if (!hidden.includes('timetable') && hasSemesterCourses) {
      parts.push(todayClassCount > 0 ? `오늘 수업 ${todayClassCount}개` : '오늘 공강');
    }
    if (!hidden.includes('events')) {
      parts.push(`오늘 일정 ${todayEventCount}건`);
    }
    if (!hidden.includes('todos')) {
      parts.push(`미완료 할 일 ${incompleteTodayTodoCount}개`);
    }
    if (!hidden.includes('routines') && routineTotalCount > 0) {
      parts.push(`하루 루틴 ${routineDoneCount}/${routineTotalCount} 달성`);
    }
    return parts.join(' · ');
  }, [
    hidden,
    hasSemesterCourses,
    todayClassCount,
    todayEventCount,
    incompleteTodayTodoCount,
    routineDoneCount,
    routineTotalCount,
  ]);

  const now = weather.data;
  const look = now ? describeWeather(now.code, now.isDay) : null;
  const atmosphere = now
    ? getWeatherAtmosphere(now.code, now.isDay, resolvedScheme)
    : null;

  const weatherPillNode = showWeatherPill ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="날씨 자세히 보기"
      onPress={() => setWeatherModalOpen(true)}
      style={({ pressed, hovered }) => [
        styles.weatherPill,
        !atmosphere && glassPill,
        atmosphere
          ? ({
              backgroundColor: atmosphere.background,
              borderColor: hovered ? theme.tint : atmosphere.border,
              ...(Platform.OS === 'web'
                ? { backgroundImage: atmosphere.gradient }
                : null),
            } as unknown as ViewStyle)
          : {
              backgroundColor:
                glassPill?.backgroundColor ??
                (hovered ? theme.backgroundSelected : theme.backgroundElement),
              borderColor: hovered
                ? theme.tint
                : glassPill?.borderColor ?? theme.border,
            },
        { opacity: pressed ? 0.78 : 1 },
      ]}
    >
      {now && look ? (
        <>
          <WeatherIcon
            code={now.code}
            isDay={now.isDay}
            size={15}
            color={theme.text}
            strokeWidth={1.85}
          />
          <ThemedText type="smallBold" numberOfLines={1} style={styles.weatherPillText}>
            {city.data?.name ? `${city.data.name} ` : ''}
            {formatTemperature(now.temperature)} · {look.label}
          </ThemedText>
          {now.rainChance !== null ? (
            <View style={styles.weatherPillRain}>
              <Droplets
                size={12}
                color={
                  now.rainChance >= 30
                    ? resolvedScheme === 'dark'
                      ? '#7dd3fc'
                      : '#2563eb'
                    : resolvedScheme === 'dark'
                      ? 'rgba(255,255,255,0.72)'
                      : 'rgba(15,23,42,0.58)'
                }
                strokeWidth={2}
              />
              <ThemedText
                type="smallBold"
                style={[
                  styles.weatherPillRainText,
                  {
                    color:
                      now.rainChance >= 30
                        ? resolvedScheme === 'dark'
                          ? '#7dd3fc'
                          : '#2563eb'
                        : resolvedScheme === 'dark'
                          ? 'rgba(255,255,255,0.78)'
                          : 'rgba(15,23,42,0.65)',
                  },
                ]}
              >
                {`${now.rainChance}%`}
              </ThemedText>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <CloudSun size={15} color={theme.textSecondary} strokeWidth={1.85} />
          <ThemedText type="small" themeColor="textSecondary">
            {weather.isPending ? '날씨 불러오는 중…' : '날씨 보기'}
          </ThemedText>
        </>
      )}
    </Pressable>
  ) : null;

  const quickButtonsNode = (
    <View style={styles.quickBtnGroup}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/todos', params: { add: '1' } })}
        style={({ pressed }) => [
          styles.quickPill,
          glassPill,
          {
            backgroundColor: glassPill?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassPill?.borderColor ?? theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <Plus size={12} color={theme.text} strokeWidth={2.4} />
        <ThemedText type="smallBold" style={{ color: theme.text }}>
          할 일
        </ThemedText>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/note/new')}
        style={({ pressed }) => [
          styles.quickPill,
          glassPill,
          {
            backgroundColor: glassPill?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassPill?.borderColor ?? theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <Plus size={12} color={theme.text} strokeWidth={2.4} />
        <ThemedText type="smallBold" style={{ color: theme.text }}>
          메모
        </ThemedText>
      </Pressable>
    </View>
  );

  return (
    <>
      {compact ? (
        <View style={styles.compactContainer}>
          <View style={styles.compactTopRow}>
            <ThemedText type="default" themeColor="textSecondary" style={styles.compactDateText}>
              {formatDate(today)}
            </ThemedText>
            {quickButtonsNode}
          </View>
          {weatherPillNode ? <View style={styles.compactWeatherRow}>{weatherPillNode}</View> : null}
          {showSummary && summaryParts ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.summaryText}>
              {summaryParts}
            </ThemedText>
          ) : null}
        </View>
      ) : (
        <View style={styles.headerContainer}>
          <View style={styles.leftBlock}>
            <View style={styles.titleRow}>
              <ThemedText
                accessibilityRole="header"
                style={[
                  styles.title,
                  {
                    fontSize: responsive.titleSize,
                    lineHeight: responsive.titleLineHeight,
                  },
                ]}
              >
                오늘
              </ThemedText>
              <ThemedText type="default" themeColor="textSecondary" style={styles.dateText}>
                {formatDate(today)}
              </ThemedText>
              {weatherPillNode}
            </View>

            {showSummary && summaryParts ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.summaryText}>
                {summaryParts}
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.rightActions}>
            {quickButtonsNode}
            <Button
              label={editingLayout ? '완료' : '편집'}
              variant={editingLayout ? 'primary' : 'secondary'}
              size="small"
              onPress={onToggleEdit}
            />
          </View>
        </View>
      )}

      <WeatherDetailModal
        visible={weatherModalOpen}
        onClose={() => setWeatherModalOpen(false)}
      />
    </>
  );
}

/**
 * 상단 날씨 알약을 눌렀을 때 열리는 상세 날씨 팝업.
 * 현재 날씨 카드의 배경 디자인(WeatherAtmosphere + WeatherBackdrop)을 그대로 따른다.
 */
function WeatherDetailModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const theme = useTheme();
  const { resolvedScheme } = useThemeMode();
  const { format: clockFormat } = useClockFormat();
  const city = useWeatherCity();
  const weather = useWeather(city.data);
  const saveCity = useSaveWeatherCity();
  const [picking, setPicking] = useState(false);

  const hourlyScrollRef = useRef<ScrollViewInstance>(null);
  const [draggingHourly, setDraggingHourly] = useState(false);

  function getHourlyScrollNode(): HTMLElement | null {
    const scroller = hourlyScrollRef.current;
    if (!scroller) return null;
    const raw: unknown =
      typeof scroller.getScrollableNode === 'function'
        ? scroller.getScrollableNode()
        : scroller;
    return raw && typeof raw === 'object' ? (raw as HTMLElement) : null;
  }

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const node = getHourlyScrollNode();
    if (!node || typeof node.addEventListener !== 'function') return;

    const onWheel = (e: WheelEvent) => {
      if (node.scrollWidth <= node.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        node.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', onWheel);
    };
  }, [visible, weather.data]);

  function scrollHourlyBy(delta: number) {
    const node = getHourlyScrollNode();
    if (!node) return;
    if (typeof node.scrollBy === 'function') {
      node.scrollBy({ left: delta, behavior: 'smooth' });
    } else {
      node.scrollLeft += delta;
    }
  }

  function startHourlyMouseDrag(event: unknown) {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const e = event as {
      pointerType?: string;
      clientX?: number;
      nativeEvent?: { pointerType?: string; clientX?: number };
      preventDefault?: () => void;
    };
    const pointerType = e.pointerType ?? e.nativeEvent?.pointerType;
    if (pointerType && pointerType !== 'mouse') return;
    const node = getHourlyScrollNode();
    if (!node || node.scrollWidth <= node.clientWidth) return;

    e.preventDefault?.();
    const startX = e.clientX ?? e.nativeEvent?.clientX ?? 0;
    const startScrollLeft = node.scrollLeft;
    setDraggingHourly(true);

    const onMove = (moveEvent: PointerEvent) => {
      node.scrollLeft = startScrollLeft - (moveEvent.clientX - startX);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDraggingHourly(false);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  const now = weather.data;
  const look = now ? describeWeather(now.code, now.isDay) : null;
  const atmosphere = now
    ? getWeatherAtmosphere(now.code, now.isDay, resolvedScheme)
    : null;

  return (
    <ThemedModal
      visible={visible}
      onClose={onClose}
      dismissOnBackdrop
      maxWidth={540}
      cardStyle={
        atmosphere
          ? {
              backgroundColor: atmosphere.background,
              borderColor: atmosphere.border,
              padding: Spacing.four,
            }
          : { padding: Spacing.four }
      }
    >
      {now ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <WeatherBackdrop code={now.code} isDay={now.isDay} />
        </View>
      ) : null}

      <View style={styles.modalHeader}>
        <View style={styles.modalTitleWrap}>
          <CloudSun size={18} color={theme.text} strokeWidth={1.9} />
          <ThemedText type="smallBold" style={styles.modalTitle}>
            {city.data ? `날씨 · ${city.data.name}` : '날씨'}
          </ThemedText>
        </View>
        <View style={styles.modalHeaderActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicking((open) => !open)}
            style={({ pressed }) => [
              styles.modalActionPill,
              {
                backgroundColor:
                  resolvedScheme === 'dark'
                    ? 'rgba(255,255,255,0.12)'
                    : 'rgba(15,23,42,0.08)',
                borderColor:
                  resolvedScheme === 'dark'
                    ? 'rgba(255,255,255,0.18)'
                    : 'rgba(15,23,42,0.12)',
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <ThemedText type="smallBold" style={{ fontSize: 12 }}>
              {picking ? '닫기' : '지역 변경'}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="날씨 팝업 닫기"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [
              styles.modalCloseBtn,
              {
                backgroundColor:
                  resolvedScheme === 'dark'
                    ? 'rgba(255,255,255,0.12)'
                    : 'rgba(15,23,42,0.08)',
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <X size={16} color={theme.text} strokeWidth={2.1} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.modalScrollContent}
      >
        {picking ? (
          <WeatherCityPicker
            disabled={saveCity.isPending}
            onSelect={(place) => {
              saveCity.mutate(place);
              setPicking(false);
            }}
          />
        ) : null}

        {city.isPending || weather.isPending ? (
          <ThemedText type="small" themeColor="textSecondary">
            날씨 정보를 불러오는 중…
          </ThemedText>
        ) : weather.error ? (
          <View style={styles.errorWrap}>
            <ThemedText type="small" themeColor="danger">
              {isOfflineWeatherError(weather.error)
                ? '인터넷에 연결해 주세요. 연결 후 기상청 날씨를 불러올 수 있어요.'
                : '날씨를 불러오지 못했습니다.'}
            </ThemedText>
            <Button
              label="다시 시도"
              size="small"
              variant="secondary"
              onPress={() => weather.refetch()}
            />
          </View>
        ) : null}

        {now && look ? (
          <>
            <View style={styles.weatherHero}>
              <WeatherIcon
                code={now.code}
                isDay={now.isDay}
                size={42}
                color={theme.text}
                strokeWidth={1.7}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <ThemedText type="default" style={styles.weatherHeroTemp}>
                  {formatTemperature(now.temperature)} {look.label}
                </ThemedText>
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={resolvedScheme === 'dark' ? styles.subDark : undefined}
                >
                  체감 {formatTemperature(now.feelsLike)} · 최고{' '}
                  {formatTemperature(now.high)} · 최저{' '}
                  {formatTemperature(now.low)}
                </ThemedText>
                {now.rainChance !== null ? (
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={resolvedScheme === 'dark' ? styles.subDark : undefined}
                  >
                    {'비 올 확률 '}
                    <ThemedText
                      type="smallBold"
                      style={{
                        color:
                          now.rainChance >= 30
                            ? resolvedScheme === 'dark'
                              ? '#7dd3fc'
                              : '#2563eb'
                            : resolvedScheme === 'dark'
                              ? 'rgba(255,255,255,0.78)'
                              : 'rgba(15,23,42,0.68)',
                      }}
                    >
                      {`${now.rainChance}%`}
                    </ThemedText>
                    {now.rainChance >= UMBRELLA_RAIN_CHANCE ? (
                      <ThemedText type="smallBold" themeColor="accentWarm">
                        {' · 우산을 챙기세요'}
                      </ThemedText>
                    ) : null}
                  </ThemedText>
                ) : null}
              </View>
            </View>

            {now.hourly.length > 0 || now.days.length > 1 ? (
              <View
                style={[
                  styles.forecastCard,
                  resolvedScheme === 'dark'
                    ? styles.forecastSurfaceDark
                    : styles.forecastSurfaceLight,
                ]}
              >
                {now.hourly.length > 0 ? (
                  <View style={styles.forecastBlock}>
                    <View style={styles.hourlyHeader}>
                      <ThemedText
                        type="small"
                        themeColor="textSecondary"
                        style={[
                          styles.forecastTitle,
                          resolvedScheme === 'dark' ? styles.subDark : undefined,
                        ]}
                      >
                        시간별 예보
                      </ThemedText>
                      {Platform.OS === 'web' ? (
                        <View style={styles.hourlyNav}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="이전 시간 보기"
                            hitSlop={6}
                            onPress={() => scrollHourlyBy(-180)}
                            style={({ pressed }) => [
                              styles.hourlyNavBtn,
                              {
                                borderColor: theme.border,
                                opacity: pressed ? 0.6 : 0.85,
                              },
                            ]}
                          >
                            <ChevronLeft
                              size={13}
                              color={theme.textSecondary}
                              strokeWidth={2.2}
                            />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="다음 시간 보기"
                            hitSlop={6}
                            onPress={() => scrollHourlyBy(180)}
                            style={({ pressed }) => [
                              styles.hourlyNavBtn,
                              {
                                borderColor: theme.border,
                                opacity: pressed ? 0.6 : 0.85,
                              },
                            ]}
                          >
                            <ChevronRight
                              size={13}
                              color={theme.textSecondary}
                              strokeWidth={2.2}
                            />
                          </Pressable>
                        </View>
                      ) : null}
                    </View>

                    <View
                      {...(Platform.OS === 'web'
                        ? ({ onPointerDown: startHourlyMouseDrag } as Record<string, unknown>)
                        : null)}
                      style={
                        Platform.OS === 'web'
                          ? [
                              styles.hourlyDragWrap,
                              draggingHourly && styles.hourlyDragging,
                            ]
                          : undefined
                      }
                    >
                      <ScrollView
                        ref={hourlyScrollRef}
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.hourlyList}
                      >
                        {now.hourly.map((slot, idx) => {
                          const prevDate =
                            idx > 0 ? now.hourly[idx - 1].date : now.days[0]?.date;
                          const isNextDayStart =
                            slot.hour === 0 || (prevDate && slot.date !== prevDate);
                          const hourText = formatClockHour(slot.hour, clockFormat);
                          const timeText = isNextDayStart ? `내일 ${hourText}` : hourText;
                          const rainVal = slot.rainChance ?? 0;
                          const highRain = rainVal >= 30;
                          return (
                            <View
                              key={`${slot.date}-${slot.hour}`}
                              style={styles.hourCol}
                            >
                              <ThemedText
                                type="small"
                                themeColor="textSecondary"
                                numberOfLines={1}
                                style={[
                                  styles.hourTime,
                                  resolvedScheme === 'dark' ? styles.subDark : undefined,
                                ]}
                              >
                                {timeText}
                              </ThemedText>
                              <View style={styles.hourIconWrap}>
                                <WeatherIcon
                                  code={slot.code}
                                  isDay={slot.isDay}
                                  size={18}
                                  color={theme.text}
                                  strokeWidth={1.85}
                                />
                              </View>
                              <ThemedText type="smallBold" style={styles.hourTemp}>
                                {formatTemperature(slot.temperature)}
                              </ThemedText>
                              <ThemedText
                                type="small"
                                style={[
                                  styles.hourRain,
                                  {
                                    color: highRain
                                      ? resolvedScheme === 'dark'
                                        ? '#7dd3fc'
                                        : '#2563eb'
                                      : resolvedScheme === 'dark'
                                        ? 'rgba(255,255,255,0.58)'
                                        : 'rgba(15,23,42,0.42)',
                                  },
                                ]}
                              >
                                {`${rainVal}%`}
                              </ThemedText>
                            </View>
                          );
                        })}
                      </ScrollView>
                    </View>
                  </View>
                ) : null}

                {now.hourly.length > 0 && now.days.length > 1 ? (
                  <View
                    style={[
                      styles.forecastDivider,
                      {
                        backgroundColor:
                          resolvedScheme === 'dark'
                            ? 'rgba(255,255,255,0.14)'
                            : 'rgba(15,23,42,0.08)',
                      },
                    ]}
                  />
                ) : null}

                {now.days.length > 1
                  ? (() => {
                      const upcoming = now.days.slice(1, 3);
                      const minAll = Math.min(now.low, ...upcoming.map((d) => d.low));
                      const maxAll = Math.max(now.high, ...upcoming.map((d) => d.high));
                      const span = Math.max(1, maxAll - minAll);
                      return (
                        <View style={styles.forecastBlock}>
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            style={[
                              styles.forecastTitle,
                              resolvedScheme === 'dark' ? styles.subDark : undefined,
                            ]}
                          >
                            내일 · 모레 예보
                          </ThemedText>
                          <View style={styles.daysList}>
                            {upcoming.map((day, idx) => {
                              const leftPct = ((day.low - minAll) / span) * 100;
                              const widthPct = Math.max(
                                12,
                                ((day.high - day.low) / span) * 100,
                              );
                              const rainVal = day.rainChance ?? 0;
                              const label = idx === 0 ? '내일' : '모레';
                              return (
                                <View key={day.date} style={styles.dayRow}>
                                  <ThemedText type="smallBold" style={styles.dayLabel}>
                                    {label}
                                  </ThemedText>
                                  <View style={styles.dayIconWrap}>
                                    <WeatherIcon
                                      code={day.code}
                                      isDay
                                      size={18}
                                      color={theme.text}
                                      strokeWidth={1.85}
                                    />
                                    <ThemedText
                                      type="small"
                                      style={[
                                        styles.dayRain,
                                        {
                                          color:
                                            rainVal >= 30
                                              ? resolvedScheme === 'dark'
                                                ? '#7dd3fc'
                                                : '#2563eb'
                                              : resolvedScheme === 'dark'
                                                ? 'rgba(255,255,255,0.55)'
                                                : 'rgba(15,23,42,0.45)',
                                        },
                                      ]}
                                    >
                                      {`${rainVal}%`}
                                    </ThemedText>
                                  </View>
                                  <View style={styles.rangeWrap}>
                                    <ThemedText
                                      type="small"
                                      themeColor="textSecondary"
                                      style={[
                                        styles.dayLow,
                                        resolvedScheme === 'dark' ? styles.subDark : undefined,
                                      ]}
                                    >
                                      {formatTemperature(day.low)}
                                    </ThemedText>
                                    <View
                                      style={[
                                        styles.rangeTrack,
                                        {
                                          backgroundColor:
                                            resolvedScheme === 'dark'
                                              ? 'rgba(255,255,255,0.16)'
                                              : 'rgba(15,23,42,0.18)',
                                        },
                                      ]}
                                    >
                                      <View
                                        style={[
                                          styles.rangeFill,
                                          {
                                            left: `${leftPct}%`,
                                            width: `${Math.min(100 - leftPct, widthPct)}%`,
                                            backgroundColor: '#FFFFFF',
                                          },
                                        ]}
                                      />
                                    </View>
                                    <ThemedText type="smallBold" style={styles.dayHigh}>
                                      {formatTemperature(day.high)}
                                    </ThemedText>
                                  </View>
                                </View>
                              );
                            })}
                          </View>
                        </View>
                      );
                    })()
                  : null}
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  compactContainer: {
    gap: Spacing.two,
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  compactDateText: {
    fontSize: 14,
    fontWeight: '500',
  },
  compactWeatherRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  quickBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingBottom: Spacing.one,
  },
  leftBlock: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two + 2,
  },
  title: {
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  dateText: {
    fontSize: 15,
    fontWeight: '500',
    marginTop: 2,
  },
  weatherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.two + 3,
    paddingVertical: 5,
    borderRadius: Radius.medium,
    borderWidth: 1,
    marginTop: 1,
    cursor: 'pointer',
  } as unknown as ViewStyle,
  weatherPillText: {
    fontSize: 13,
  },
  weatherPillRain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: 2,
  },
  weatherPillRainText: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  summaryText: {
    fontSize: 13,
    lineHeight: 18,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: 4,
  },
  quickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: Spacing.two + 4,
    paddingVertical: Spacing.one + 1,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    zIndex: 1,
  },
  modalTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flex: 1,
  },
  modalTitle: {
    fontSize: 16,
  },
  modalHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  modalActionPill: {
    height: 32,
    paddingHorizontal: Spacing.two + 3,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScrollContent: {
    gap: Spacing.three,
    zIndex: 1,
  },
  errorWrap: {
    gap: Spacing.two,
    alignItems: 'flex-start',
  },
  weatherHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  weatherHeroTemp: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '800',
  },
  subDark: {
    color: 'rgba(255, 255, 255, 0.78)',
  },
  forecastCard: {
    borderRadius: Radius.large,
    padding: Spacing.three,
    gap: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
  },
  forecastSurfaceDark: {
    backgroundColor: 'rgba(15, 23, 42, 0.34)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  forecastSurfaceLight: {
    backgroundColor: 'rgba(255, 255, 255, 0.62)',
    borderColor: 'rgba(15, 23, 42, 0.08)',
  },
  forecastBlock: {
    gap: Spacing.two,
  },
  forecastTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  forecastDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  hourlyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  hourlyNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hourlyNavBtn: {
    width: 24,
    height: 24,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourlyDragWrap: {
    cursor: 'grab',
    userSelect: 'none',
  } as unknown as ViewStyle,
  hourlyDragging: {
    cursor: 'grabbing',
  } as unknown as ViewStyle,
  hourlyList: {
    flexDirection: 'row',
    flexGrow: 1,
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  hourCol: {
    minWidth: 58,
    alignItems: 'center',
    gap: 4,
  },
  hourTime: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
  },
  hourIconWrap: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hourTemp: {
    fontSize: 14,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  hourRain: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  daysList: {
    gap: 10,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
    gap: Spacing.two,
  },
  dayLabel: {
    width: 34,
    fontSize: 13,
  },
  dayIconWrap: {
    width: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dayRain: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rangeWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dayLow: {
    width: 28,
    textAlign: 'right',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rangeTrack: {
    flex: 1,
    height: 5,
    borderRadius: Radius.full,
    overflow: 'hidden',
    position: 'relative',
  },
  rangeFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: Radius.full,
  },
  dayHigh: {
    width: 28,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
