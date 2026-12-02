import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
    BarChart3,
    Calendar,
    CheckSquare,
    ChevronDown,
    ChevronRight,
    Clock,
    CloudSun,
    Flame,
    Pause,
    Plane,
    Play,
    Plus,
    Rocket,
    Search,
    Sun,
    Timer,
    Wallet,
    type LucideIcon,
} from "lucide-react-native";
import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    type PropsWithChildren,
} from "react";
import {
    AppState,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    useWindowDimensions,
    View,
    type ScrollViewInstance,
    type StyleProp,
    type ViewStyle,
} from "react-native";

import { openCommandPalette } from "@/components/command-palette";
import { ProgressBar, SubjectDot, useNow } from "@/components/study/common";
import {
    openFlightTimerModal,
    openSpaceTimerModal,
} from "@/components/study/study-modal-host";
import { ThemedText } from "@/components/themed-text";
import { TodoPriorityBadge } from "@/components/todo-priority";
import {
    BoardDragController,
    EditableBox,
} from "@/components/today-board-edit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    SectionSkeleton,
    StaggeredReveal,
    type SectionSkeletonVariant,
} from "@/components/ui/loading-animation";
import { Card, Screen } from "@/components/ui/screen";
import {
    getWeatherAtmosphere,
    WeatherBackdrop,
} from "@/components/weather-backdrop";
import { WeatherCityPicker } from "@/components/weather-city-picker";
import { Radius, Spacing } from "@/constants/theme";
import { useMonthlyBudget } from "@/hooks/use-budget";
import { timeLabel, useEvents } from "@/hooks/use-events";
import {
    streakOf,
    useDeleteHabit,
    useHabitLogs,
    useHabits,
    useToggleHabitLog,
} from "@/hooks/use-habits";
import {
    useRoutineLogs,
    useRoutines,
    useToggleRoutineLog,
} from "@/hooks/use-routines";
import {
    useStudyProfile,
    useStudySessions,
    useStudySubjects,
} from "@/hooks/use-study";
import { useColorScheme, useTheme, useThemeMode } from "@/hooks/use-theme";
import { useTodayISO } from "@/hooks/use-today";
import { useTodayLayout, type TodaySectionId } from "@/hooks/use-today-layout";
import { useTodos, useToggleTodo, type Todo } from "@/hooks/use-todos";
import { useTransactions } from "@/hooks/use-transactions";
import {
    useSaveWeatherCity,
    useWeather,
    useWeatherCity,
} from "@/hooks/use-weather";
import { useAuth } from "@/lib/auth";
import { formatDate, toISODate, yearMonthOf } from "@/lib/dates";
import { confirm, errorMessage, formatWon } from "@/lib/format";
import { todoStartOf } from "@/lib/repeat";
import {
    minutesUntilLabel,
    pickNowAndNext,
    routineMinutes,
    routinesForDate,
    routineTimeLabel,
} from "@/lib/routines";
import {
    formatClock,
    formatDuration,
    splitByDay,
    sumSeconds,
    type StudySubject,
} from "@/lib/study";
import {
    runningSeconds,
    startStudy,
    stopStudy,
    useStudyTimer,
} from "@/lib/study-timer";
import { tagColorValue } from "@/lib/tags";
import {
    buildMockKmaWeather,
    describeWeather,
    formatTemperature,
    type WeatherTestPreset,
} from "@/lib/weather";

/**
 * 오늘 화면. 앱을 열면 가장 먼저 보인다.
 * 다른 화면에 흩어져 있는 것 중 "오늘 볼 것"만 모아서 보여준다.
 * 데이터는 각 기능의 훅(use-todos 등)을 그대로 쓰므로, 여기서 체크하면 다른 화면에도 반영된다.
 */
export default function TodayScreen() {
  const today = useTodayISO();
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === "web" && width >= 960;
  const {
    order,
    hidden,
    collapsed,
    moveSection,
    setOrder,
    toggleHidden,
    toggleCollapsed,
    resetLayout,
  } = useTodayLayout();
  // "편집"을 누르면 상자 모양은 그대로 두고, 각 상자에 "옮기기" 손잡이와 "숨기기" 버튼이 생긴다.
  // 손잡이를 잡고 끌면 그 자리에서 상자를 옮길 수 있다. "완료"를 누르면 원래 화면으로 돌아온다.
  const [editingLayout, setEditingLayout] = useState(false);
  const [draggingId, setDraggingId] = useState<TodaySectionId | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [boardDrag] = useState(() => new BoardDragController());

  useEffect(() => () => boardDrag.dispose(), [boardDrag]);

  // 끌기 처리기에게 항상 최신 순서를 알려 주고, 순서가 바뀌어 다시 그려진 직후 새 자리를 재게 한다.
  useLayoutEffect(() => {
    boardDrag.setCallbacks({
      order,
      onReorder: setOrder,
      onDraggingChange: setDraggingId,
      scrollTo: (y) => scrollRef.current?.scrollTo({ y, animated: false }),
    });
  }, [boardDrag, order, setOrder]);
  useLayoutEffect(() => {
    boardDrag.onOrderCommitted();
  }, [order, boardDrag]);

  const visibleOrder = order.filter((id) => !hidden.includes(id));
  // 편집 중에는 숨긴 상자도 흐리게 보여 줘서 다시 켤 수 있게 한다.
  const shownOrder = editingLayout ? order : visibleOrder;

  function renderSection(id: TodaySectionId, index: number) {
    const isCollapsed = collapsed.includes(id);
    const onToggleCollapse = () => toggleCollapsed(id);
    switch (id) {
      case "weather":
        return (
          <WeatherSection
            key={id}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "routines":
        return (
          <RoutineSection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "todos":
        return (
          <TodoSection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "events":
        return (
          <EventSection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "study":
        return (
          <StudySection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "habits":
        return (
          <HabitSection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "money":
        return (
          <MoneySection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
    }
  }

  /** 상자 하나를 그린다. 편집 중이면 옮기기 손잡이가 달린 틀로 감싼다. */
  function renderBox(
    id: TodaySectionId,
    index: number,
    style?: StyleProp<ViewStyle>,
  ) {
    const section = renderSection(id, index);
    if (editingLayout) {
      return (
        <EditableBox
          key={id}
          id={id}
          controller={boardDrag}
          isHidden={hidden.includes(id)}
          isDragging={draggingId === id}
          onToggleHidden={() => toggleHidden(id)}
          onMove={(direction) => moveSection(id, direction)}
          style={style}
        >
          {section}
        </EditableBox>
      );
    }
    if (!style) return section;
    return (
      <View key={id} style={style}>
        {section}
      </View>
    );
  }

  return (
    <Screen
      title="오늘"
      wide
      scrollEnabled={draggingId === null}
      scrollRef={scrollRef}
      onScroll={boardDrag.handleScroll}
      onContentSizeChange={boardDrag.handleContentSize}
      onScrollLayout={boardDrag.handleLayout}
      onRefresh={() => queryClient.refetchQueries({ type: "active" })}
      action={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="통합 검색 및 빠른 추가"
            onPress={openCommandPalette}
            style={({ pressed }) => ({
              width: 32,
              height: 32,
              borderRadius: Radius.full,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.backgroundElement,
              borderWidth: 1,
              borderColor: theme.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Search size={15} color={theme.text} strokeWidth={2} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="주간 월간 통합 리포트"
            onPress={() => router.push("/report")}
            style={({ pressed }) => ({
              width: 32,
              height: 32,
              borderRadius: Radius.full,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.backgroundElement,
              borderWidth: 1,
              borderColor: theme.border,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <BarChart3 size={15} color={theme.tint} strokeWidth={2} />
          </Pressable>
          <Button
            label={editingLayout ? "완료" : "편집"}
            variant={editingLayout ? "primary" : "secondary"}
            size="small"
            onPress={() => setEditingLayout((prev) => !prev)}
          />
        </View>
      }
    >
      <View style={styles.topMetaRow}>
        <ThemedText type="default" themeColor="textSecondary">
          {formatDate(today)}
        </ThemedText>
        <View style={styles.quickActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: "/todos", params: { add: "1" } })
            }
            style={({ pressed }) => [
              styles.quickPill,
              {
                backgroundColor: "#FFFFFF",
                borderColor: theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Plus size={12} color="#000000" strokeWidth={2.4} />
            <ThemedText type="smallBold" style={styles.quickPillText}>
              할 일
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: "/money", params: { add: "1" } })
            }
            style={({ pressed }) => [
              styles.quickPill,
              {
                backgroundColor: "#FFFFFF",
                borderColor: theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Plus size={12} color="#000000" strokeWidth={2.4} />
            <ThemedText type="smallBold" style={styles.quickPillText}>
              가계부
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/note/new")}
            style={({ pressed }) => [
              styles.quickPill,
              {
                backgroundColor: "#FFFFFF",
                borderColor: theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Plus size={12} color="#000000" strokeWidth={2.4} />
            <ThemedText type="smallBold" style={styles.quickPillText}>
              메모
            </ThemedText>
          </Pressable>
        </View>
      </View>

      {editingLayout ? (
        <View style={[styles.editHint, { backgroundColor: theme.tintSoft }]}>
          <ThemedText type="small" themeColor="tint">
            상자의 &quot;옮기기&quot;를 잡고 원하는 자리로 끌어 놓으세요. 다
            됐으면 오른쪽 위 &quot;완료&quot;를 누르세요.
          </ThemedText>
        </View>
      ) : null}

      {isWideWeb && !editingLayout ? (
        <View style={styles.webDashboard}>
          {shownOrder[0] === "weather" ? renderBox("weather", 0) : null}
          {(() => {
            const offset = shownOrder[0] === "weather" ? 1 : 0;
            const rest = shownOrder.slice(offset);
            if (rest.length === 0) return null;
            const left = rest.filter((_, i) => i % 2 === 0);
            const right = rest.filter((_, i) => i % 2 === 1);
            return (
              <View style={styles.webColumns}>
                <View style={styles.webColumn}>
                  {left.map((id, i) => renderBox(id, offset + i * 2))}
                </View>
                {right.length > 0 ? (
                  <View style={styles.webColumn}>
                    {right.map((id, i) => renderBox(id, offset + i * 2 + 1))}
                  </View>
                ) : null}
              </View>
            );
          })()}
        </View>
      ) : (
        <View
          style={
            isWideWeb && editingLayout
              ? styles.webEditStack
              : styles.mobileStack
          }
        >
          {shownOrder.map((id, idx) => renderBox(id, idx))}
        </View>
      )}

      {editingLayout ? (
        <View style={styles.editFooter}>
          <Button
            label="기본값으로 되돌리기"
            variant="secondary"
            size="small"
            onPress={resetLayout}
          />
        </View>
      ) : null}

      {!editingLayout && visibleOrder.length === 0 ? (
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            표시할 상자가 없습니다. 오른쪽 위 &quot;편집&quot;을 눌러 상자를
            다시 켜 보세요.
          </ThemedText>
        </Card>
      ) : null}
    </Screen>
  );
}

/** 비 올 확률이 이 값(%) 이상이면 우산을 챙기라고 알려준다. */
const UMBRELLA_RAIN_CHANCE = 50;

const WEATHER_VIEW_MODE_KEY = "meoreoseo:weather-view-mode";
type WeatherViewMode = "simple" | "detail";

/** 고른 도시의 지금 날씨와 오늘 최고·최저 기온. "지역 변경"으로 도시를 바꾼다. */
function WeatherSection({
  index,
  collapsed,
  onToggleCollapse,
}: {
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const { resolvedScheme } = useThemeMode();
  const city = useWeatherCity();
  const weather = useWeather(city.data);
  const saveCity = useSaveWeatherCity();
  // 도시 고르는 목록을 펼쳤는지 여부
  const [picking, setPicking] = useState(false);
  const [testPreset, setTestPreset] = useState<WeatherTestPreset>("clear");
  const [viewMode, setViewMode] = useState<WeatherViewMode>("simple");

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(WEATHER_VIEW_MODE_KEY)
      .then((saved) => {
        if (mounted && (saved === "simple" || saved === "detail")) {
          setViewMode(saved);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  function handleChangeViewMode(next: WeatherViewMode) {
    setViewMode(next);
    void AsyncStorage.setItem(WEATHER_VIEW_MODE_KEY, next).catch(() => {});
  }

  const isTestMode = Boolean(weather.data?.isTest);
  const now = isTestMode ? buildMockKmaWeather(testPreset) : weather.data;
  const look = now ? describeWeather(now.code, now.isDay) : null;
  const atmosphere = now
    ? getWeatherAtmosphere(now.code, now.isDay, resolvedScheme)
    : null;

  return (
    <Section
      index={index}
      highlight={!atmosphere}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      cardStyle={
        atmosphere
          ? {
              backgroundColor: atmosphere.background,
              borderColor: atmosphere.border,
              overflow: "hidden",
            }
          : undefined
      }
      backdrop={
        !collapsed && now ? (
          <WeatherBackdrop code={now.code} isDay={now.isDay} />
        ) : null
      }
      title={city.data ? `날씨 · ${city.data.name}` : "날씨"}
      icon={CloudSun}
      linkLabel={picking ? "닫기" : "지역 변경"}
      onLink={() => setPicking((open) => !open)}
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

      <SectionStatus
        loading={city.isPending || weather.isPending}
        error={weather.error}
        onRetry={weather.refetch}
        variant="weather"
      />

      {now && look ? (
        <>
          {isTestMode ? (
            <View style={styles.weatherTestBar}>
              <View
                style={[
                  styles.weatherTestBadge,
                  resolvedScheme === "dark"
                    ? styles.weatherForecastSurfaceDark
                    : styles.weatherForecastSurfaceLight,
                ]}
              >
                <ThemedText type="smallBold" style={styles.weatherTestBadgeText}>
                  기상청 테스트 (오프라인)
                </ThemedText>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.weatherTestPresets}
              >
                {(
                  [
                    { id: "clear", label: "☀️ 맑음" },
                    { id: "cloudy", label: "⛅ 구름" },
                    { id: "rain", label: "🌧️ 비" },
                    { id: "snow", label: "🌨️ 눈" },
                    { id: "night", label: "🌙 밤" },
                  ] as const
                ).map((item) => {
                  const active = testPreset === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setTestPreset(item.id)}
                      style={({ pressed }) => [
                        styles.weatherTestChip,
                        resolvedScheme === "dark"
                          ? styles.weatherForecastSurfaceDark
                          : styles.weatherForecastSurfaceLight,
                        active && styles.weatherTestChipActive,
                        { opacity: pressed ? 0.72 : 1 },
                      ]}
                    >
                      <ThemedText
                        type="small"
                        numberOfLines={1}
                        style={[
                          styles.weatherTestChipText,
                          active
                            ? styles.weatherTestChipTextActive
                            : resolvedScheme === "dark"
                              ? styles.weatherSubDark
                              : undefined,
                        ]}
                      >
                        {item.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          <View style={styles.weatherMain}>
            <ThemedText
              style={styles.weatherIcon}
              accessibilityLabel={look.label}
            >
              {look.icon}
            </ThemedText>
            <View style={styles.rowBody}>
              <ThemedText type="default" style={styles.weatherTemp}>
                {formatTemperature(now.temperature)} {look.label}
              </ThemedText>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={
                  resolvedScheme === "dark" ? styles.weatherSubDark : undefined
                }
              >
                체감 {formatTemperature(now.feelsLike)} · 최고{" "}
                {formatTemperature(now.high)} · 최저{" "}
                {formatTemperature(now.low)}
              </ThemedText>
            </View>
          </View>
          <View style={styles.weatherMetaRow}>
            {now.rainChance !== null ? (
              <ThemedText
                type="small"
                themeColor={
                  now.rainChance >= UMBRELLA_RAIN_CHANCE
                    ? "accentWarm"
                    : "textSecondary"
                }
                style={[
                  styles.weatherRainText,
                  resolvedScheme === "dark" &&
                  now.rainChance < UMBRELLA_RAIN_CHANCE
                    ? styles.weatherSubDark
                    : undefined,
                ]}
              >
                {`비 올 확률 ${now.rainChance}%`}
                {now.rainChance >= UMBRELLA_RAIN_CHANCE
                  ? " · 우산을 챙기세요"
                  : ""}
              </ThemedText>
            ) : (
              <View style={styles.weatherRainText} />
            )}

            <View
              style={[
                styles.weatherModeToggle,
                resolvedScheme === "dark"
                  ? styles.weatherToggleTrackDark
                  : styles.weatherToggleTrackLight,
              ]}
            >
              {(
                [
                  { id: "simple", label: "간단" },
                  { id: "detail", label: "자세히" },
                ] as const
              ).map((option) => {
                const active = viewMode === option.id;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => handleChangeViewMode(option.id)}
                    style={({ pressed }) => [
                      styles.weatherModeBtn,
                      active && styles.weatherModeBtnActive,
                      { opacity: pressed ? 0.78 : 1 },
                    ]}
                  >
                    <ThemedText
                      type="small"
                      numberOfLines={1}
                      style={[
                        styles.weatherModeBtnText,
                        active
                          ? styles.weatherModeBtnTextActive
                          : resolvedScheme === "dark"
                            ? styles.weatherSubDark
                            : undefined,
                      ]}
                    >
                      {option.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {viewMode === "detail" && (now.hourly.length > 0 || now.days.length > 1) ? (
            <View
              style={[
                styles.weatherForecastCard,
                resolvedScheme === "dark"
                  ? styles.weatherForecastSurfaceDark
                  : styles.weatherForecastSurfaceLight,
              ]}
            >
              {now.hourly.length > 0 ? (
                <View style={styles.weatherForecastBlock}>
                  <ThemedText
                    type="small"
                    themeColor="textSecondary"
                    style={[
                      styles.weatherForecastTitle,
                      resolvedScheme === "dark" ? styles.weatherSubDark : undefined,
                    ]}
                  >
                    시간별 예보
                  </ThemedText>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.weatherHourlyList}
                  >
                    {now.hourly.map((slot, idx) => {
                      const slotLook = describeWeather(slot.code, slot.isDay);
                      const prevDate = idx > 0 ? now.hourly[idx - 1].date : now.days[0]?.date;
                      const isNextDayStart = slot.hour === 0 || (prevDate && slot.date !== prevDate);
                      const timeText = isNextDayStart ? `내일 ${slot.hour}시` : `${slot.hour}시`;
                      const rainVal = slot.rainChance ?? 0;
                      const highRain = rainVal >= 30;
                      return (
                        <View key={`${slot.date}-${slot.hour}`} style={styles.weatherHourCol}>
                          <ThemedText
                            type="small"
                            themeColor="textSecondary"
                            numberOfLines={1}
                            style={[
                              styles.weatherHourTime,
                              resolvedScheme === "dark" ? styles.weatherSubDark : undefined,
                            ]}
                          >
                            {timeText}
                          </ThemedText>
                          <ThemedText style={styles.weatherHourIcon} accessibilityLabel={slotLook.label}>
                            {slotLook.icon}
                          </ThemedText>
                          <ThemedText type="smallBold" style={styles.weatherHourTemp}>
                            {formatTemperature(slot.temperature)}
                          </ThemedText>
                          <ThemedText
                            type="small"
                            style={[
                              styles.weatherHourRain,
                              {
                                color: highRain
                                  ? resolvedScheme === "dark"
                                    ? "#7dd3fc"
                                    : "#2563eb"
                                  : resolvedScheme === "dark"
                                    ? "rgba(255, 255, 255, 0.58)"
                                    : "rgba(15, 23, 42, 0.42)",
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
              ) : null}

              {now.hourly.length > 0 && now.days.length > 1 ? (
                <View
                  style={[
                    styles.weatherForecastDivider,
                    {
                      backgroundColor:
                        resolvedScheme === "dark"
                          ? "rgba(255, 255, 255, 0.14)"
                          : "rgba(15, 23, 42, 0.08)",
                    },
                  ]}
                />
              ) : null}

              {now.days.length > 1 ? (() => {
                const upcoming = now.days.slice(1, 3);
                const minAll = Math.min(now.low, ...upcoming.map((d) => d.low));
                const maxAll = Math.max(now.high, ...upcoming.map((d) => d.high));
                const span = Math.max(1, maxAll - minAll);
                return (
                  <View style={styles.weatherForecastBlock}>
                    <ThemedText
                      type="small"
                      themeColor="textSecondary"
                      style={[
                        styles.weatherForecastTitle,
                        resolvedScheme === "dark" ? styles.weatherSubDark : undefined,
                      ]}
                    >
                      내일 · 모레 예보
                    </ThemedText>
                    <View style={styles.weatherDaysList}>
                      {upcoming.map((day, idx) => {
                        const dayLook = describeWeather(day.code, true);
                        const dayLabel = idx === 0 ? "내일" : "모레";
                        const leftPct = Math.max(0, Math.min(100, ((day.low - minAll) / span) * 100));
                        const widthPct = Math.max(
                          16,
                          Math.min(100 - leftPct, ((day.high - day.low) / span) * 100),
                        );
                        const dayRainVal = day.rainChance ?? 0;
                        const dayHighRain = dayRainVal >= 30;
                        return (
                          <View key={day.date} style={styles.weatherDayRow}>
                            <ThemedText type="smallBold" style={styles.weatherDayLabel}>
                              {dayLabel}
                            </ThemedText>
                            <View style={styles.weatherDayIconWrap}>
                              <ThemedText style={styles.weatherDayIcon} accessibilityLabel={dayLook.label}>
                                {dayLook.icon}
                              </ThemedText>
                              <ThemedText
                                type="small"
                                style={[
                                  styles.weatherDayRain,
                                  {
                                    color: dayHighRain
                                      ? resolvedScheme === "dark"
                                        ? "#7dd3fc"
                                        : "#2563eb"
                                      : resolvedScheme === "dark"
                                        ? "rgba(255, 255, 255, 0.58)"
                                        : "rgba(15, 23, 42, 0.42)",
                                  },
                                ]}
                              >
                                {`${dayRainVal}%`}
                              </ThemedText>
                            </View>
                            <View style={styles.weatherRangeWrap}>
                              <ThemedText
                                type="small"
                                themeColor="textSecondary"
                                style={[
                                  styles.weatherDayLow,
                                  resolvedScheme === "dark" ? styles.weatherSubDark : undefined,
                                ]}
                              >
                                {formatTemperature(day.low)}
                              </ThemedText>
                              <View
                                style={[
                                  styles.weatherRangeTrack,
                                  {
                                    backgroundColor:
                                      resolvedScheme === "dark"
                                        ? "rgba(255, 255, 255, 0.14)"
                                        : "rgba(15, 23, 42, 0.10)",
                                  },
                                ]}
                              >
                                <View
                                  style={[
                                    styles.weatherRangeFill,
                                    {
                                      left: `${leftPct}%`,
                                      width: `${widthPct}%`,
                                      backgroundColor:
                                        resolvedScheme === "dark" ? "#fbbf24" : "#f59e0b",
                                    },
                                  ]}
                                />
                              </View>
                              <ThemedText type="smallBold" style={styles.weatherDayHigh}>
                                {formatTemperature(day.high)}
                              </ThemedText>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })() : null}
            </View>
          ) : null}
        </>
      ) : null}

      {saveCity.error ? <SaveError /> : null}
    </Section>
  );
}

/**
 * 오늘 챙길 할 일인지 판단한다: 시작일(없으면 마감일)이 오늘이거나 지났고, 아직 안 했거나 오늘 끝낸 것.
 * 시작일 ~ 마감일 기간 중인 할 일도 여기에 들어간다.
 */
function isForToday(todo: Todo, today: string): boolean {
  const start = todoStartOf(todo);
  if (start === null || start > today) return false;
  if (!todo.done) return true;
  // 오늘 완료한 것은 체크된 채로 남겨 둔다. 누르자마자 사라지면 잘못 눌렀을 때 되돌리기 어렵다.
  return todo.done_at !== null && toISODate(new Date(todo.done_at)) === today;
}

function TodoSection({
  today,
  index,
  collapsed,
  onToggleCollapse,
}: {
  today: string;
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const theme = useTheme();
  const todos = useTodos(!collapsed);
  const toggle = useToggleTodo();

  const { items, laterCount } = useMemo(() => {
    const all = todos.data ?? [];
    const todayItems = all
      .filter((todo) => isForToday(todo, today))
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return b.priority - a.priority;
      });
    let totalOpen = 0;
    for (const todo of all) if (!todo.done) totalOpen += 1;
    let todayOpen = 0;
    for (const todo of todayItems) if (!todo.done) todayOpen += 1;
    return { items: todayItems, laterCount: totalOpen - todayOpen };
  }, [todos.data, today]);

  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title="할 일"
      icon={CheckSquare}
      onQuickAdd={() =>
        router.push({ pathname: "/todos", params: { add: "1" } })
      }
      linkLabel="전체 보기"
      onLink={() => router.navigate("/todos")}
    >
      <SectionStatus
        loading={todos.isPending}
        error={todos.error}
        onRetry={todos.refetch}
        variant="list"
      />

      {todos.data && items.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          오늘 마감인 할 일이 없습니다.
          {laterCount > 0
            ? ` 진행 중인 다른 할 일이 ${laterCount}개 있습니다.`
            : ""}
        </ThemedText>
      ) : null}

      {items.map((todo, idx) => {
        const overdue =
          !todo.done && todo.due_date !== null && todo.due_date < today;
        return (
          <View
            key={todo.id}
            style={[
              styles.row,
              idx > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: theme.border,
                paddingTop: Spacing.two,
              },
            ]}
          >
            <Checkbox
              checked={todo.done}
              label={`${todo.title} 완료 표시`}
              onPress={() => toggle.mutate(todo)}
            />
            <View style={styles.rowBody}>
              <View style={styles.todoTitleRow}>
                <ThemedText
                  type="default"
                  themeColor={todo.done ? "textSecondary" : "text"}
                  style={[
                    styles.todoTitleText,
                    todo.done && styles.doneTitle,
                    !todo.done && todo.priority === 2 && styles.urgentTitle,
                  ]}
                >
                  {todo.title}
                </ThemedText>
                {todo.priority > 0 ? (
                  <TodoPriorityBadge
                    priority={todo.priority}
                    muted={todo.done}
                    compact
                  />
                ) : null}
              </View>
              {overdue && todo.due_date ? (
                <ThemedText type="small" themeColor="danger">
                  {formatDate(todo.due_date)} · 기한 지남
                </ThemedText>
              ) : null}
            </View>
          </View>
        );
      })}

      {toggle.error ? <SaveError /> : null}
    </Section>
  );
}

function EventSection({
  today,
  index,
  collapsed,
  onToggleCollapse,
}: {
  today: string;
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const theme = useTheme();
  const month = useMemo(() => yearMonthOf(today), [today]);
  const events = useEvents(month);
  const items = useMemo(
    () => (events.data ?? []).filter((event) => event.event_date === today),
    [events.data, today],
  );

  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title="일정"
      icon={Calendar}
      onQuickAdd={() =>
        router.push({ pathname: "/calendar", params: { add: "1" } })
      }
      linkLabel="달력 보기"
      onLink={() => router.navigate("/calendar")}
    >
      <SectionStatus
        loading={events.isPending}
        error={events.error}
        onRetry={events.refetch}
        variant="list"
      />

      {events.data && items.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          오늘은 일정이 없습니다.
        </ThemedText>
      ) : null}

      {items.map((event, idx) => (
        <View
          key={event.key}
          style={[
            styles.row,
            idx > 0 && {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: theme.border,
              paddingTop: Spacing.two,
            },
          ]}
        >
          <ThemedText
            type="smallBold"
            themeColor="accentWarm"
            style={styles.time}
          >
            {timeLabel(event)}
          </ThemedText>
          <ThemedText type="default" style={styles.rowBody}>
            {event.title}
          </ThemedText>
        </View>
      ))}
    </Section>
  );
}

function HabitSection({
  today,
  index,
  collapsed,
  onToggleCollapse,
}: {
  today: string;
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const theme = useTheme();
  const habits = useHabits();
  const logs = useHabitLogs();
  const toggle = useToggleHabitLog();
  const removeHabit = useDeleteHabit();
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const items = habits.data ?? [];
  const ready = habits.data !== undefined && logs.data !== undefined;
  const doneCount = useMemo(
    () =>
      (habits.data ?? []).filter((habit) =>
        logs.data?.get(habit.id)?.has(today),
      ).length,
    [habits.data, logs.data, today],
  );
  const streakMap = useMemo(() => {
    if (collapsed || !habits.data || !logs.data)
      return new Map<string, number>();
    const map = new Map<string, number>();
    for (const habit of habits.data) {
      map.set(habit.id, streakOf(logs.data.get(habit.id), today));
    }
    return map;
  }, [collapsed, habits.data, logs.data, today]);

  async function deleteHabit(id: string, name: string) {
    if (removeHabit.isPending) return;
    const ok = await confirm({
      title: "습관을 삭제할까요?",
      message: `'${name}' 습관과 지금까지의 실천 기록이 모두 삭제됩니다.`,
      confirmLabel: "삭제",
    });
    if (!ok) return;
    setDeleteError(null);
    try {
      await removeHabit.mutateAsync(id);
    } catch (e) {
      setDeleteError(errorMessage(e));
    }
  }

  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title={
        ready && items.length > 0 ? `습관 ${doneCount}/${items.length}` : "습관"
      }
      icon={Flame}
      onQuickAdd={() =>
        router.push({ pathname: "/habits", params: { add: "1" } })
      }
      // 습관을 추가·수정하거나 지난 7일을 보려면 습관 화면(src/app/habits.tsx)으로 간다.
      linkLabel="관리"
      onLink={() => router.push("/habits")}
    >
      <SectionStatus
        loading={habits.isPending || logs.isPending}
        error={habits.error ?? logs.error}
        onRetry={() => {
          habits.refetch();
          logs.refetch();
        }}
        variant="list"
      />

      {ready && items.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {'아직 습관이 없습니다. "관리"를 눌러 매일 할 일을 정해 보세요.'}
        </ThemedText>
      ) : null}

      {ready
        ? items.map((habit, idx) => {
            const dates = logs.data?.get(habit.id);
            const done = dates?.has(today) ?? false;
            const streak = streakMap.get(habit.id) ?? 0;
            return (
              <View
                key={habit.id}
                style={[
                  styles.row,
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                    paddingTop: Spacing.two,
                  },
                ]}
              >
                <Checkbox
                  checked={done}
                  label={`${habit.name} 오늘 실천 표시`}
                  onPress={() =>
                    toggle.mutate({ habitId: habit.id, date: today, done })
                  }
                  onLongPress={() => deleteHabit(habit.id, habit.name)}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${habit.name} 수정 또는 삭제`}
                  delayLongPress={320}
                  onPress={() =>
                    router.push({
                      pathname: "/habits",
                      params: { editId: habit.id },
                    })
                  }
                  onLongPress={() => deleteHabit(habit.id, habit.name)}
                  style={({ pressed }) => [
                    styles.rowBody,
                    pressed && styles.pressed,
                  ]}
                >
                  <ThemedText type="default">{habit.name}</ThemedText>
                </Pressable>
                {streak > 0 ? (
                  <View
                    style={[
                      styles.streakBadge,
                      { backgroundColor: theme.tintSoft },
                    ]}
                  >
                    <Flame size={12} color={theme.tint} strokeWidth={2} />
                    <ThemedText
                      type="smallBold"
                      themeColor="tint"
                      style={styles.streakBadgeText}
                    >
                      {streak}일
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            );
          })
        : null}

      {toggle.error ? <SaveError /> : null}
      {deleteError ? (
        <ThemedText type="small" themeColor="danger">
          {deleteError}
        </ThemedText>
      ) : null}
    </Section>
  );
}

/** 지금이 하루의 몇 분째인지. 30초마다 새로 계산해서 "지금/다음 루틴"이 저절로 바뀌게 한다. */
function useNowMinutes(enabled: boolean): number {
  const read = () => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  };
  const [minutes, setMinutes] = useState(read);
  useEffect(() => {
    if (!enabled) return;
    const sync = () => setMinutes(read());
    sync();
    let timer: ReturnType<typeof setInterval> | null = setInterval(
      sync,
      30_000,
    );
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        sync();
        if (!timer) timer = setInterval(sync, 30_000);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [enabled]);
  return minutes;
}

/**
 * 하루 루틴 상자. 오늘 요일의 루틴을 시각 순서로 보여 주고,
 * "지금 할 루틴"과 "다음 루틴"을 위쪽에 크게 알려 준다. 체크하면 오늘 완료로 기록된다.
 */
function RoutineSection({
  today,
  index,
  collapsed,
  onToggleCollapse,
}: {
  today: string;
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const theme = useTheme();
  const routines = useRoutines();
  const logs = useRoutineLogs();
  const toggle = useToggleRoutineLog();
  const nowMinutes = useNowMinutes(!collapsed);

  const ready = routines.data !== undefined && logs.data !== undefined;
  const all = routines.data ?? [];
  const items = routinesForDate(all, today);
  const isDone = (id: string) => logs.data?.get(id)?.has(today) ?? false;
  const doneCount = items.filter((routine) => isDone(routine.id)).length;
  const { now, next } = pickNowAndNext(items, (r) => isDone(r.id), nowMinutes);

  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title={
        ready && items.length > 0
          ? `하루 루틴 ${doneCount}/${items.length}`
          : "하루 루틴"
      }
      icon={Clock}
      onQuickAdd={() =>
        router.push({ pathname: "/routines", params: { add: "1" } })
      }
      // 루틴을 추가·수정하거나 요일을 바꾸려면 루틴 화면(src/app/routines.tsx)으로 간다.
      linkLabel="관리"
      onLink={() => router.push("/routines")}
    >
      <SectionStatus
        loading={routines.isPending || logs.isPending}
        error={routines.error ?? logs.error}
        onRetry={() => {
          routines.refetch();
          logs.refetch();
        }}
        variant="list"
      />

      {ready && all.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {
            '아직 루틴이 없습니다. "관리"를 눌러 06:00 아침 브리핑, 06:10 샤워처럼 시간별로 정해 보세요.'
          }
        </ThemedText>
      ) : null}
      {ready && all.length > 0 && items.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          오늘은 정해 둔 루틴이 없는 날이에요.
        </ThemedText>
      ) : null}
      {ready && items.length > 0 && doneCount === items.length ? (
        <ThemedText type="small" themeColor="tint">
          오늘 루틴을 모두 마쳤어요! 👏
        </ThemedText>
      ) : null}

      {ready && (now || next) ? (
        <View
          style={[styles.routineNowBox, { backgroundColor: theme.tintSoft }]}
        >
          {now ? (
            <ThemedText type="smallBold" themeColor="tint">
              지금 · {routineTimeLabel(now)} {now.title}
            </ThemedText>
          ) : null}
          {next ? (
            <ThemedText type="small" themeColor="textSecondary">
              다음 · {routineTimeLabel(next)} {next.title} (
              {minutesUntilLabel(routineMinutes(next) - nowMinutes)})
            </ThemedText>
          ) : null}
        </View>
      ) : null}

      {ready
        ? items.map((routine, idx) => {
            const done = isDone(routine.id);
            const badge =
              routine.id === now?.id
                ? "지금"
                : routine.id === next?.id
                  ? "다음"
                  : null;
            return (
              <View
                key={routine.id}
                style={[
                  styles.row,
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
                    paddingTop: Spacing.two,
                  },
                ]}
              >
                <Checkbox
                  checked={done}
                  label={`${routine.title} 오늘 완료 표시`}
                  onPress={() =>
                    toggle.mutate({ routineId: routine.id, date: today, done })
                  }
                />
                <ThemedText
                  type="smallBold"
                  themeColor="accentWarm"
                  style={styles.routineTime}
                >
                  {routineTimeLabel(routine)}
                </ThemedText>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${routine.title} 수정`}
                  onPress={() =>
                    router.push({
                      pathname: "/routines",
                      params: { editId: routine.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.rowBody,
                    styles.routineTitleRow,
                    pressed && styles.pressed,
                  ]}
                >
                  {routine.kind === "briefing" ? (
                    <Sun
                      size={14}
                      color={theme.textSecondary}
                      strokeWidth={1.8}
                    />
                  ) : null}
                  <ThemedText
                    type="default"
                    themeColor={done ? "textSecondary" : "text"}
                    style={done && styles.doneTitle}
                  >
                    {routine.title}
                  </ThemedText>
                </Pressable>
                {badge && !done ? (
                  <View
                    style={[
                      styles.streakBadge,
                      { backgroundColor: theme.tintSoft },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      themeColor="tint"
                      style={styles.streakBadgeText}
                    >
                      {badge}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            );
          })
        : null}

      {toggle.error ? <SaveError /> : null}
    </Section>
  );
}

function StudySection({
  today,
  index,
  collapsed,
  onToggleCollapse,
}: {
  today: string;
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { userId } = useAuth();
  const timer = useStudyTimer();
  const profile = useStudyProfile();
  const sessions = useStudySessions(today, today);
  const subjects = useStudySubjects();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const running = timer.running && !timer.running.leftAt ? timer.running : null;
  const now = useNow(running !== null);
  const subjectList = subjects.data ?? [];
  const subjectById = new Map(subjectList.map((s) => [s.id, s]));

  const runningToday = running
    ? splitByDay(running.startedAt, now)
        .filter((part) => part.date === today)
        .reduce(
          (total, part) => total + Math.floor((part.end - part.start) / 1000),
          0,
        )
    : 0;
  const todayTotal = sumSeconds(sessions.data ?? []) + runningToday;
  const goalSeconds = (profile.data?.daily_goal_minutes ?? 180) * 60;
  const goalRatio = todayTotal / goalSeconds;

  const activeSubjectId = running
    ? running.subjectId
    : selectedId && subjectById.has(selectedId)
      ? selectedId
      : null;
  const activeSubject = activeSubjectId
    ? (subjectById.get(activeSubjectId) ?? null)
    : null;
  const needsSubject = !running && !activeSubject;
  const subjectColor = activeSubject
    ? tagColorValue(activeSubject.color, scheme)
    : theme.tint;

  async function toggleTimer() {
    if (!userId || busy) return;
    if (!running && !activeSubject) {
      setError("과목을 먼저 선택해 주세요.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (running) {
        const seconds = await stopStudy();
        if (seconds === 0) setError("5초보다 짧은 기록은 남기지 않아요.");
      } else if (activeSubject) {
        await startStudy(userId, {
          id: activeSubject.id,
          name: activeSubject.name,
          color: tagColorValue(activeSubject.color, scheme),
        });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function pickSubject(subject: StudySubject) {
    setSelectedId(subject.id);
    if (running && userId && running.subjectId !== subject.id) {
      setBusy(true);
      setError(null);
      try {
        await startStudy(userId, { id: subject.id, name: subject.name });
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    }
  }

  return (
    <>
      <Section
        index={index}
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
        title="공부 타이머"
        icon={Timer}
        linkLabel="공부 보기"
        onLink={() => router.navigate("/study")}
      >
        <View style={styles.studyRow}>
          <View style={styles.studyClockCol}>
            <ThemedText
              style={[styles.studyClock, { color: theme.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              accessibilityLabel={formatDuration(todayTotal)}
            >
              {formatClock(todayTotal)}
            </ThemedText>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              numberOfLines={1}
            >
              {running
                ? `${running.subjectName ?? "공부"} 중 · 이번 ${formatClock(runningSeconds(running, now))}`
                : needsSubject
                  ? subjectList.length === 0
                    ? "공부 탭에서 과목을 먼저 추가해 주세요"
                    : "아래에서 과목을 먼저 선택해 주세요"
                  : `목표 ${formatDuration(goalSeconds)} · ${Math.floor(goalRatio * 100)}%`}
            </ThemedText>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              running
                ? "공부 타이머 멈추기"
                : needsSubject
                  ? "과목을 먼저 선택해 주세요"
                  : "공부 타이머 시작하기"
            }
            disabled={
              busy ||
              !timer.loaded ||
              needsSubject ||
              (running !== null &&
                ((running.mode ?? "normal") === "flight" ||
                  (running.mode ?? "normal") === "space"))
            }
            onPress={toggleTimer}
            style={({ pressed }) => [
              styles.studyToggleBtn,
              {
                backgroundColor: running
                  ? theme.backgroundSelected
                  : subjectColor,
                borderColor: subjectColor,
                opacity:
                  busy || !timer.loaded || needsSubject
                    ? 0.45
                    : pressed
                      ? 0.8
                      : 1,
              },
            ]}
          >
            {running ? (
              <Pause
                size={15}
                color={subjectColor}
                fill={subjectColor}
                strokeWidth={2}
              />
            ) : (
              <Play
                size={15}
                color={theme.background}
                fill={theme.background}
                strokeWidth={2}
              />
            )}
            <ThemedText
              type="smallBold"
              style={{ color: running ? subjectColor : theme.background }}
            >
              {running ? "멈춤" : "시작"}
            </ThemedText>
          </Pressable>
        </View>

        <View style={styles.studyThemeRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="비행 타이머 열기"
            disabled={
              !timer.loaded ||
              needsSubject ||
              (running !== null && (running.mode ?? "normal") !== "flight")
            }
            onPress={() => openFlightTimerModal(activeSubjectId)}
            style={({ pressed }) => [
              styles.studyThemeBtn,
              {
                backgroundColor:
                  running && (running.mode ?? "normal") === "flight"
                    ? theme.tintSoft
                    : theme.backgroundSelected,
                borderColor:
                  running && (running.mode ?? "normal") === "flight"
                    ? theme.tint
                    : theme.border,
                opacity:
                  !timer.loaded ||
                  needsSubject ||
                  (running !== null && (running.mode ?? "normal") !== "flight")
                    ? 0.4
                    : pressed
                      ? 0.72
                      : 1,
              },
            ]}
          >
            <Plane
              size={14}
              color={
                running && (running.mode ?? "normal") === "flight"
                  ? theme.tint
                  : theme.text
              }
              strokeWidth={1.9}
            />
            <ThemedText
              type="smallBold"
              style={{
                color:
                  running && (running.mode ?? "normal") === "flight"
                    ? theme.tint
                    : theme.text,
                fontSize: 12,
              }}
            >
              비행기
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="우주선 타이머 열기"
            disabled={
              !timer.loaded ||
              needsSubject ||
              (running !== null && (running.mode ?? "normal") !== "space")
            }
            onPress={() => openSpaceTimerModal(activeSubjectId)}
            style={({ pressed }) => [
              styles.studyThemeBtn,
              {
                backgroundColor:
                  running && (running.mode ?? "normal") === "space"
                    ? theme.tintSoft
                    : theme.backgroundSelected,
                borderColor:
                  running && (running.mode ?? "normal") === "space"
                    ? theme.tint
                    : theme.border,
                opacity:
                  !timer.loaded ||
                  needsSubject ||
                  (running !== null && (running.mode ?? "normal") !== "space")
                    ? 0.4
                    : pressed
                      ? 0.72
                      : 1,
              },
            ]}
          >
            <Rocket
              size={14}
              color={
                running && (running.mode ?? "normal") === "space"
                  ? theme.tint
                  : theme.text
              }
              strokeWidth={1.9}
            />
            <ThemedText
              type="smallBold"
              style={{
                color:
                  running && (running.mode ?? "normal") === "space"
                    ? theme.tint
                    : theme.text,
                fontSize: 12,
              }}
            >
              우주선
            </ThemedText>
          </Pressable>
        </View>

        <ProgressBar ratio={goalRatio} />

        {subjectList.length > 0 ? (
          <View style={styles.studyChips}>
            {subjectList.map((subject) => {
              const selected = subject.id === activeSubjectId;
              const color = tagColorValue(subject.color, scheme);
              return (
                <Pressable
                  key={subject.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => pickSubject(subject)}
                  style={({ pressed }) => [
                    styles.studyChip,
                    {
                      borderColor: selected ? color : theme.border,
                      backgroundColor: selected
                        ? `${color}22`
                        : theme.background,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <SubjectDot color={subject.color} size={8} />
                  <ThemedText
                    type="small"
                    style={selected && { fontWeight: "700" }}
                  >
                    {subject.name}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {error ? (
          <ThemedText type="small" themeColor="danger">
            {error}
          </ThemedText>
        ) : null}
      </Section>
    </>
  );
}

function MoneySection({
  today,
  index,
  collapsed,
  onToggleCollapse,
}: {
  today: string;
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const theme = useTheme();
  const { budget } = useMonthlyBudget();
  const month = useMemo(() => yearMonthOf(today), [today]);
  const transactions = useTransactions(month);
  const items = transactions.data ?? [];

  const { income, expense, todayExpense } = useMemo(() => {
    let inc = 0;
    let exp = 0;
    let todayExp = 0;
    for (const item of transactions.data ?? []) {
      if (item.kind === "income") {
        inc += item.amount;
      } else if (item.kind === "expense") {
        exp += item.amount;
        if (item.occurred_on === today) todayExp += item.amount;
      }
    }
    return { income: inc, expense: exp, todayExpense: todayExp };
  }, [transactions.data, today]);
  const budgetRatio = budget && budget > 0 ? expense / budget : 0;
  const budgetColor =
    budgetRatio >= 1
      ? theme.danger
      : budgetRatio >= 0.75
        ? theme.accentWarm
        : theme.tint;

  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title="이번 달 가계부"
      icon={Wallet}
      onQuickAdd={() =>
        router.push({ pathname: "/money", params: { add: "1" } })
      }
      linkLabel="내역 보기"
      onLink={() => router.navigate("/money")}
    >
      <SectionStatus
        loading={transactions.isPending}
        error={transactions.error}
        onRetry={transactions.refetch}
        variant="stats"
      />

      {transactions.data ? (
        <>
          <View style={styles.stats}>
            <Stat
              label="오늘 쓴 돈"
              value={formatWon(todayExpense)}
              color={todayExpense > 0 ? theme.danger : theme.text}
            />
            <Stat
              label="이번 달 지출"
              value={formatWon(expense)}
              color={theme.danger}
            />
            <Stat
              label="남은 돈"
              value={formatWon(income - expense)}
              color={
                income - expense > 0
                  ? theme.success
                  : income - expense < 0
                    ? theme.danger
                    : theme.text
              }
            />
          </View>
          {budget ? (
            <View style={styles.budgetWrap}>
              <View
                style={[
                  styles.budgetTrack,
                  { backgroundColor: theme.backgroundSelected },
                ]}
              >
                <View
                  style={[
                    styles.budgetFill,
                    {
                      backgroundColor: budgetColor,
                      width: `${Math.min(100, Math.max(0, budgetRatio * 100))}%`,
                    },
                  ]}
                />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                예산 {formatWon(budget)} 중 {Math.round(budgetRatio * 100)}%
                사용
              </ThemedText>
            </View>
          ) : null}
          {items.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              이번 달에는 아직 기록이 없습니다.
            </ThemedText>
          ) : null}
        </>
      ) : null}
    </Section>
  );
}

/** 제목 줄(왼쪽 제목, 오른쪽 이동/추가/접기 버튼)과 내용을 담는 상자. */
function Section({
  index = 0,
  highlight = false,
  collapsed = false,
  onToggleCollapse,
  onQuickAdd,
  cardStyle,
  backdrop,
  title,
  icon: Icon,
  linkLabel,
  onLink,
  children,
}: PropsWithChildren<{
  index?: number;
  highlight?: boolean;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onQuickAdd?: () => void;
  cardStyle?: StyleProp<ViewStyle>;
  backdrop?: React.ReactNode;
  title: string;
  icon?: LucideIcon;
  linkLabel: string;
  onLink: () => void;
}>) {
  const theme = useTheme();
  return (
    <StaggeredReveal index={index}>
      <Card highlight={highlight} style={cardStyle}>
        {backdrop}
        <View style={styles.sectionForeground}>
        <View style={styles.sectionHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title} ${collapsed ? "펼치기" : "접기"}`}
            onPress={onToggleCollapse}
            style={styles.sectionTitlePress}
          >
            {Icon ? (
              <Icon size={16} color={theme.textSecondary} strokeWidth={1.9} />
            ) : null}
            <ThemedText
              accessibilityRole="header"
              type="default"
              numberOfLines={1}
              style={styles.sectionTitle}
            >
              {title}
            </ThemedText>
            {onToggleCollapse ? (
              collapsed ? (
                <ChevronRight
                  size={15}
                  color={theme.textSecondary}
                  strokeWidth={2}
                />
              ) : (
                <ChevronDown
                  size={15}
                  color={theme.textSecondary}
                  strokeWidth={2}
                />
              )
            ) : null}
          </Pressable>
          <View style={styles.sectionHeaderActions}>
            {onQuickAdd ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title} 빠르게 추가`}
                hitSlop={8}
                onPress={onQuickAdd}
                style={({ pressed }) => [
                  styles.sectionAddBtn,
                  {
                    backgroundColor: theme.background,
                    borderColor: theme.border,
                    borderWidth: 1,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Plus size={14} color={theme.text} strokeWidth={2.2} />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${title} ${linkLabel}`}
              hitSlop={10}
              onPress={onLink}
              style={({ pressed }) => [
                styles.sectionLinkBtn,
                pressed && styles.pressed,
              ]}
            >
              <ThemedText type="smallBold" themeColor="tint" numberOfLines={1}>
                {linkLabel}
              </ThemedText>
              <ChevronRight size={14} color={theme.tint} strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>
        {!collapsed ? children : null}
        </View>
      </Card>
    </StaggeredReveal>
  );
}

/** 상자 안에서 "불러오는 중"이나 "불러오지 못함"을 작게 보여준다. 정상일 때는 아무것도 그리지 않는다. */
function SectionStatus({
  loading,
  error,
  onRetry,
  variant = "list",
}: {
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  variant?: SectionSkeletonVariant;
}) {
  if (loading) {
    return <SectionSkeleton variant={variant} />;
  }
  if (error) {
    return (
      <View style={styles.row}>
        <ThemedText type="small" themeColor="danger" style={styles.rowBody}>
          불러오지 못했습니다.
        </ThemedText>
        <Button
          label="다시 시도"
          variant="secondary"
          size="small"
          onPress={onRetry}
        />
      </View>
    );
  }
  return null;
}

function SaveError() {
  return (
    <ThemedText type="small" themeColor="danger">
      저장하지 못했습니다. 다시 시도해 주세요.
    </ThemedText>
  );
}

function Stat({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View style={styles.stat}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <ThemedText type="default" style={[styles.statValue, { color }]}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionForeground: {
    zIndex: 1,
    gap: Spacing.three,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  sectionTitle: {
    flexShrink: 1,
    fontWeight: 700,
  },
  sectionHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    flexShrink: 0,
  },
  sectionLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    flexShrink: 0,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: 36,
  },
  rowBody: {
    flex: 1,
  },
  doneTitle: {
    textDecorationLine: "line-through",
  },
  urgentTitle: {
    fontWeight: "700",
  },
  todoTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.one + 2,
  },
  todoTitleText: {
    flexShrink: 1,
  },
  time: {
    minWidth: 96,
  },
  routineTime: {
    minWidth: 44,
    fontVariant: ["tabular-nums"],
  },
  routineNowBox: {
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    gap: Spacing.half,
  },
  stats: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.three,
  },
  stat: {
    flexGrow: 1,
    flexBasis: 96,
    gap: Spacing.half,
  },
  statValue: {
    fontWeight: 700,
    fontVariant: ["tabular-nums"],
  },
  routineTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  streakBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  streakBadgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ["tabular-nums"],
  },
  pressed: {
    opacity: 0.6,
  },
  weatherMain: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  weatherIcon: {
    fontSize: 40,
    lineHeight: 48,
  },
  weatherTemp: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: 700,
  },
  weatherSubDark: {
    color: "rgba(255, 255, 255, 0.82)",
  },
  weatherForecastSurfaceLight: {
    backgroundColor: "rgba(255, 255, 255, 0.62)",
    borderColor: "rgba(15, 23, 42, 0.08)",
  },
  weatherForecastSurfaceDark: {
    backgroundColor: "rgba(15, 23, 42, 0.34)",
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  weatherToggleTrackLight: {
    backgroundColor: "rgba(15, 23, 42, 0.08)",
    borderColor: "rgba(15, 23, 42, 0.06)",
  },
  weatherToggleTrackDark: {
    backgroundColor: "rgba(255, 255, 255, 0.14)",
    borderColor: "rgba(255, 255, 255, 0.12)",
  },
  weatherForecastCard: {
    marginTop: 2,
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  weatherForecastBlock: {
    gap: 10,
  },
  weatherForecastTitle: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  weatherForecastDivider: {
    height: StyleSheet.hairlineWidth,
    width: "100%",
  },
  weatherHourlyList: {
    flexDirection: "row",
    flexGrow: 1,
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 2,
    paddingVertical: 2,
  },
  weatherHourCol: {
    minWidth: 50,
    alignItems: "center",
    gap: 4,
  },
  weatherHourTime: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
  },
  weatherHourIcon: {
    fontSize: 22,
    lineHeight: 30,
  },
  weatherHourTemp: {
    fontSize: 14,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  weatherHourRain: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  weatherDaysList: {
    gap: 10,
  },
  weatherDayRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 2,
    gap: Spacing.two,
  },
  weatherDayLabel: {
    width: 34,
    fontSize: 13,
  },
  weatherDayIconWrap: {
    width: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  weatherDayIcon: {
    fontSize: 18,
    lineHeight: 26,
  },
  weatherDayRain: {
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  weatherRangeWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  weatherDayLow: {
    width: 28,
    textAlign: "right",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  weatherRangeTrack: {
    flex: 1,
    height: 5,
    borderRadius: Radius.full,
    overflow: "hidden",
    position: "relative",
  },
  weatherRangeFill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: Radius.full,
  },
  weatherDayHigh: {
    width: 28,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
  weatherTestBar: {
    gap: 6,
  },
  weatherTestBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  weatherTestBadgeText: {
    fontSize: 11,
  },
  weatherTestPresets: {
    flexDirection: "row",
    gap: 6,
  },
  weatherTestChip: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  weatherTestChipActive: {
    borderColor: "rgba(15, 23, 42, 0.12)",
    backgroundColor: "#FFFFFF",
  },
  weatherTestChipText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
  },
  weatherTestChipTextActive: {
    color: "#171626",
    fontWeight: "700",
  },
  weatherMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  weatherRainText: {
    flex: 1,
  },
  weatherModeToggle: {
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  weatherModeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  weatherModeBtnActive: {
    backgroundColor: "#FFFFFF",
  },
  weatherModeBtnText: {
    fontSize: 11,
    fontWeight: "600",
  },
  weatherModeBtnTextActive: {
    color: "#171626",
    fontWeight: "700",
  },
  topMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  quickActions: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  quickPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: Spacing.one + 1,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  quickPillText: {
    color: "#000000",
  },
  webDashboard: {
    gap: Spacing.three,
  },
  webColumns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.three,
  },
  webColumn: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.three,
  },
  webEditStack: {
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    gap: Spacing.three,
  },
  mobileStack: {
    gap: Spacing.three,
  },
  editHint: {
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  editFooter: {
    alignItems: "flex-start",
  },
  sectionTitlePress: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.one,
  },
  sectionAddBtn: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  budgetWrap: {
    gap: Spacing.one,
  },
  budgetTrack: {
    height: 7,
    borderRadius: Radius.full,
    overflow: "hidden",
  },
  budgetFill: {
    height: 7,
    borderRadius: Radius.full,
  },
  studyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  studyClockCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  studyClock: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
    letterSpacing: 0.5,
  },
  studyThemeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  studyThemeBtn: {
    flex: 1,
    minHeight: 34,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  studyToggleBtn: {
    minHeight: 38,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    flexShrink: 0,
  },
  studyChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.one + 2,
  },
  studyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
});
