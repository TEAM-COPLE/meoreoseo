import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import {
    BarChart3,
    Calendar,
    CalendarDays,
    CheckCircle2,
    CheckSquare,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Clock,
    CloudSun,
    Dumbbell,
    Flame,
    LayoutGrid,
    Newspaper,
    Pause,
    Plane,
    Play,
    Plus,
    Rocket,
    Search,
    Sun,
    Timer,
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
import Animated, {
    interpolate,
    Easing as ReanimatedEasing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

import { openCommandPalette } from "@/components/command-palette";
import { NewsList } from "@/components/news-list";
import { ProgressBar, SubjectDot, useNow } from "@/components/study/common";
import {
    openFlightTimerModal,
    openSpaceTimerModal,
} from "@/components/study/study-modal-host";
import { ThemedText } from "@/components/themed-text";
import {
    BoardDragController,
    EditableBox,
} from "@/components/today-board-edit";
import { TodayTimetableBody } from "@/components/today-timetable-section";
import { TodayWebGrid } from "@/components/today-web-grid";
import { TodayWebHeader } from "@/components/today-web-header";
import { TodayWorkoutBody } from "@/components/today-workout-section";
import { TodoPriorityBadge } from "@/components/todo-priority";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { getGlassSurfaceStyle } from "@/components/ui/glass-surface";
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
import { WeatherIcon } from "@/components/weather-icon";
import { Radius, Spacing } from "@/constants/theme";
import { timeLabel, useEvents } from "@/hooks/use-events";
import {
    streakOf,
    useDeleteHabit,
    useHabitLogs,
    useHabits,
    useToggleHabitLog,
} from "@/hooks/use-habits";
import { useNews } from "@/hooks/use-news";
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
import { useTagColorOf } from "@/hooks/use-tags";
import { useColorScheme, useTheme, useThemeMode } from "@/hooks/use-theme";
import { useTodayISO } from "@/hooks/use-today";
import { useTodayLayout, type TodaySectionId } from "@/hooks/use-today-layout";
import { useTodos, useToggleTodo, type Todo } from "@/hooks/use-todos";
import {
    useSaveWeatherCity,
    useWeather,
    useWeatherCity,
} from "@/hooks/use-weather";
import { useAuth } from "@/lib/auth";
import { formatDate, toISODate, yearMonthOf } from "@/lib/dates";
import { confirm, errorMessage } from "@/lib/format";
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
import { setSwipeLocked } from "@/lib/swipe-navigation";
import { isHexColor, tagColorValue } from "@/lib/tags";
import {
    describeWeather,
    formatTemperature,
    isOfflineWeatherError,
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
    webBoard,
    webWeatherMode,
    webShowSummary,
    moveSection,
    setOrder,
    toggleHidden,
    toggleCollapsed,
    setWebColumnCount,
    setWebWeatherMode,
    setWebShowSummary,
    moveWebCard,
    stepWebCard,
    shiftWebCardColumn,
    toggleWebFullWidth,
    resetLayout,
  } = useTodayLayout();
  // "편집"을 누르면 상자 모양은 그대로 두고, 각 상자에 "옮기기" 손잡이와 "숨기기" 버튼이 생긴다.
  // 손잡이를 잡고 끌면 그 자리에서 상자를 옮길 수 있다. "완료"를 누르면 원래 화면으로 돌아온다.
  const [editingLayout, setEditingLayout] = useState(false);
  const [draggingId, setDraggingId] = useState<TodaySectionId | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [boardDrag] = useState(() => new BoardDragController());

  useEffect(() => () => boardDrag.dispose(), [boardDrag]);

  useEffect(() => {
    if (!editingLayout) return;
    setSwipeLocked(true);
    return () => setSwipeLocked(false);
  }, [editingLayout]);

  // 상단 날씨 모드('header')일 때는 모바일 스택에서도 중복되는 날씨 블럭을 제외한다.
  const activeMobileOrder = useMemo(
    () =>
      webWeatherMode === "header"
        ? order.filter((id) => id !== "weather")
        : order,
    [order, webWeatherMode],
  );

  // 끌기 처리기에게 항상 최신 순서를 알려 주고, 순서가 바뀌어 다시 그려진 직후 새 자리를 재게 한다.
  useLayoutEffect(() => {
    boardDrag.setCallbacks({
      order: activeMobileOrder,
      onReorder: setOrder,
      onDraggingChange: setDraggingId,
      scrollTo: (y) => scrollRef.current?.scrollTo({ y, animated: false }),
    });
  }, [boardDrag, activeMobileOrder, setOrder]);
  useLayoutEffect(() => {
    boardDrag.onOrderCommitted();
  }, [activeMobileOrder, boardDrag]);

  const visibleOrder = activeMobileOrder.filter((id) => !hidden.includes(id));
  // 편집 중에는 숨긴 상자도 흐리게 보여 줘서 다시 켤 수 있게 한다.
  const shownOrder = editingLayout ? activeMobileOrder : visibleOrder;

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
      case "timetable":
        return (
          <TimetableSection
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
      case "workouts":
        return (
          <WorkoutSection
            key={id}
            today={today}
            index={index}
            collapsed={isCollapsed}
            onToggleCollapse={onToggleCollapse}
          />
        );
      case "news":
        return (
          <NewsSection
            key={id}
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
          canMoveUp={index > 0}
          canMoveDown={index < shownOrder.length - 1}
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
      hideHeader={isWideWeb}
      scrollEnabled={draggingId === null}
      scrollRef={scrollRef}
      onScroll={boardDrag.handleScroll}
      onContentSizeChange={boardDrag.handleContentSize}
      onScrollLayout={boardDrag.handleLayout}
      onRefresh={() => queryClient.refetchQueries({ type: "active" })}
      action={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {!isWideWeb ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="통합 검색 및 빠른 추가"
                onPress={openCommandPalette}
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: Radius.small + 2,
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
                  width: 34,
                  height: 34,
                  borderRadius: Radius.small + 2,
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
            </>
          ) : null}
          <Button
            label={editingLayout ? "완료" : "편집"}
            variant={editingLayout ? "primary" : "secondary"}
            size="small"
            onPress={() => setEditingLayout((prev) => !prev)}
          />
        </View>
      }
    >
      <TodayWebHeader
        today={today}
        hidden={hidden}
        showWeatherPill={webWeatherMode === "header"}
        showSummary={webShowSummary}
        compact={!isWideWeb}
        editingLayout={editingLayout}
        onToggleEdit={() => setEditingLayout((prev) => !prev)}
      />

      {editingLayout && !isWideWeb ? (
        <View
          style={[
            styles.mobileEditControls,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
            },
          ]}
        >
          <View style={styles.mobileControlGroup}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              날씨 표시
            </ThemedText>
            <View
              style={[
                styles.mobileSegTrack,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}
            >
              {(
                [
                  { mode: "header" as const, label: "상단", Icon: CloudSun },
                  { mode: "block" as const, label: "블럭", Icon: LayoutGrid },
                ] as const
              ).map(({ mode, label, Icon }) => {
                const active = webWeatherMode === mode;
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    onPress={() => setWebWeatherMode(mode)}
                    style={[
                      styles.mobileSegBtn,
                      active && { backgroundColor: theme.tint },
                    ]}
                  >
                    <Icon
                      size={13}
                      color={active ? theme.onTint : theme.textSecondary}
                      strokeWidth={2}
                    />
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 12,
                        color: active ? theme.onTint : theme.textSecondary,
                      }}
                    >
                      {label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.mobileControlGroup}>
            <ThemedText type="smallBold" themeColor="textSecondary">
              상단 요약
            </ThemedText>
            <View
              style={[
                styles.mobileSegTrack,
                {
                  backgroundColor: theme.backgroundSelected,
                  borderColor: theme.border,
                },
              ]}
            >
              {(
                [
                  { show: true, label: "표시" },
                  { show: false, label: "숨김" },
                ] as const
              ).map(({ show, label }) => {
                const active = webShowSummary === show;
                return (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    onPress={() => setWebShowSummary(show)}
                    style={[
                      styles.mobileSegBtn,
                      active && { backgroundColor: theme.tint },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      style={{
                        fontSize: 12,
                        color: active ? theme.onTint : theme.textSecondary,
                      }}
                    >
                      {label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}

      {editingLayout ? (
        <View style={[styles.editHint, { backgroundColor: theme.tintSoft }]}>
          <ThemedText type="small" themeColor="tint">
            {isWideWeb
              ? '2열·3열 전환과 드래그·드롭으로 카드를 원하는 열이나 전체 너비 영역에 배치하세요. 다 됐으면 오른쪽 위 "완료"를 누르세요.'
              : '↑↓ 버튼으로 순서를 바꾸거나 "옮기기"를 끌어 원하는 자리로 놓으세요. 다 됐으면 오른쪽 위 "완료"를 누르세요.'}
          </ThemedText>
        </View>
      ) : null}

      {isWideWeb ? (
        <TodayWebGrid
          webBoard={webBoard}
          webWeatherMode={webWeatherMode}
          webShowSummary={webShowSummary}
          hidden={hidden}
          editingLayout={editingLayout}
          onSetColumnCount={setWebColumnCount}
          onSetWebWeatherMode={setWebWeatherMode}
          onSetWebShowSummary={setWebShowSummary}
          onMoveWebCard={moveWebCard}
          onStepWebCard={stepWebCard}
          onShiftWebCardColumn={shiftWebCardColumn}
          onToggleWebFullWidth={toggleWebFullWidth}
          onToggleHidden={toggleHidden}
          renderSection={renderSection}
        />
      ) : (
        <View style={styles.mobileStack}>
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
  const theme = useTheme();
  const city = useWeatherCity();
  const weather = useWeather(city.data);
  const saveCity = useSaveWeatherCity();
  // 도시 고르는 목록을 펼쳤는지 여부
  const [picking, setPicking] = useState(false);
  const [viewMode, setViewMode] = useState<WeatherViewMode>("simple");
  const [toggleLayouts, setToggleLayouts] = useState<
    Partial<Record<WeatherViewMode, { x: number; width: number }>>
  >({});
  const [forecastHeight, setForecastHeight] = useState(0);
  const expandProgress = useSharedValue(0);
  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const hasAnimatedModeRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(WEATHER_VIEW_MODE_KEY)
      .then((saved) => {
        if (mounted && (saved === "simple" || saved === "detail")) {
          setViewMode(saved);
          expandProgress.set(saved === "detail" ? 1 : 0);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [expandProgress]);

  useEffect(() => {
    const layout = toggleLayouts[viewMode];
    if (!layout) return;
    if (!hasAnimatedModeRef.current) {
      pillX.set(layout.x);
      pillW.set(layout.width);
      return;
    }
    pillX.set(
      withTiming(layout.x, {
        duration: 220,
        easing: ReanimatedEasing.out(ReanimatedEasing.cubic),
      }),
    );
    pillW.set(
      withTiming(layout.width, {
        duration: 220,
        easing: ReanimatedEasing.out(ReanimatedEasing.cubic),
      }),
    );
  }, [pillW, pillX, toggleLayouts, viewMode]);

  const hourlyScrollRef = useRef<ScrollViewInstance>(null);
  const [draggingHourly, setDraggingHourly] = useState(false);

  function getHourlyScrollNode(): HTMLElement | null {
    const scroller = hourlyScrollRef.current;
    if (!scroller) return null;
    const raw: unknown =
      typeof scroller.getScrollableNode === "function"
        ? scroller.getScrollableNode()
        : scroller;
    return raw && typeof raw === "object" ? (raw as HTMLElement) : null;
  }

  // 웹 PC 마우스 휠로 시간별 예보를 가로 스크롤할 수 있게 한다.
  useEffect(() => {
    if (Platform.OS !== "web" || viewMode !== "detail") return;
    const node = getHourlyScrollNode();
    if (!node || typeof node.addEventListener !== "function") return;

    const onWheel = (e: WheelEvent) => {
      if (node.scrollWidth <= node.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        node.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      node.removeEventListener("wheel", onWheel);
    };
  }, [viewMode, weather.data]);

  function scrollHourlyBy(delta: number) {
    const node = getHourlyScrollNode();
    if (!node) return;
    if (typeof node.scrollBy === "function") {
      node.scrollBy({ left: delta, behavior: "smooth" });
    } else {
      node.scrollLeft += delta;
    }
  }

  function startHourlyMouseDrag(event: unknown) {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const e = event as {
      pointerType?: string;
      clientX?: number;
      nativeEvent?: { pointerType?: string; clientX?: number };
      preventDefault?: () => void;
    };
    const pointerType = e.pointerType ?? e.nativeEvent?.pointerType;
    if (pointerType && pointerType !== "mouse") return;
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
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      setDraggingHourly(false);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function handleChangeViewMode(next: WeatherViewMode) {
    if (next === viewMode) return;
    hasAnimatedModeRef.current = true;
    setViewMode(next);
    expandProgress.set(
      withTiming(next === "detail" ? 1 : 0, {
        duration: next === "detail" ? 280 : 220,
        easing:
          next === "detail"
            ? ReanimatedEasing.out(ReanimatedEasing.cubic)
            : ReanimatedEasing.inOut(ReanimatedEasing.cubic),
      }),
    );
    void AsyncStorage.setItem(WEATHER_VIEW_MODE_KEY, next).catch(() => {});
  }

  const togglePillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.get() }],
    width: pillW.get(),
    opacity: pillW.get() > 0 ? 1 : 0,
  }));

  const forecastWrapStyle = useAnimatedStyle(() => {
    const p = expandProgress.get();
    if (forecastHeight <= 0) {
      return {
        height: p > 0 ? undefined : 0,
        opacity: p,
      };
    }
    return {
      height: p * forecastHeight,
      opacity: interpolate(p, [0, 0.35, 1], [0, 0.25, 1]),
    };
  });

  const forecastInnerStyle = useAnimatedStyle(() => {
    const p = expandProgress.get();
    return {
      transform: [{ translateY: interpolate(p, [0, 1], [-8, 0]) }],
    };
  });

  const hasTogglePill = Boolean(toggleLayouts.simple && toggleLayouts.detail);

  const now = weather.data;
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
        errorText={
          weather.error && isOfflineWeatherError(weather.error)
            ? "인터넷에 연결해 주세요. 연결 후 기상청 날씨를 불러올 수 있어요."
            : undefined
        }
        onRetry={weather.refetch}
        variant="weather"
      />

      {now && look ? (
        <>
          <View style={styles.weatherMain}>
            <View style={styles.weatherIconWrap}>
              <WeatherIcon
                code={now.code}
                isDay={now.isDay}
                size={34}
                color={theme.text}
                strokeWidth={1.75}
              />
            </View>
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
                themeColor="textSecondary"
                style={[
                  styles.weatherRainText,
                  resolvedScheme === "dark" ? styles.weatherSubDark : undefined,
                ]}
              >
                {"비 올 확률 "}
                <ThemedText
                  type="smallBold"
                  style={{
                    color:
                      now.rainChance >= 30
                        ? resolvedScheme === "dark"
                          ? "#7dd3fc"
                          : "#2563eb"
                        : resolvedScheme === "dark"
                          ? "rgba(255, 255, 255, 0.72)"
                          : "rgba(15, 23, 42, 0.62)",
                  }}
                >
                  {`${now.rainChance}%`}
                </ThemedText>
                {now.rainChance >= UMBRELLA_RAIN_CHANCE ? (
                  <ThemedText type="smallBold" themeColor="accentWarm">
                    {" · 우산을 챙기세요"}
                  </ThemedText>
                ) : null}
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
              {hasTogglePill ? (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.weatherModeSlidingPill, togglePillStyle]}
                />
              ) : null}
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
                    onLayout={(e) => {
                      const { x, width } = e.nativeEvent.layout;
                      setToggleLayouts((prev) => {
                        const cur = prev[option.id];
                        if (
                          cur &&
                          Math.abs(cur.x - x) < 0.5 &&
                          Math.abs(cur.width - width) < 0.5
                        ) {
                          return prev;
                        }
                        return { ...prev, [option.id]: { x, width } };
                      });
                    }}
                    onPress={() => handleChangeViewMode(option.id)}
                    style={({ pressed }) => [
                      styles.weatherModeBtn,
                      !hasTogglePill && active && styles.weatherModeBtnActive,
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

          {now.hourly.length > 0 || now.days.length > 1 ? (
            <Animated.View
              pointerEvents={viewMode === "detail" ? "auto" : "none"}
              style={[styles.weatherForecastClip, forecastWrapStyle]}
            >
              <Animated.View
                onLayout={(e) => {
                  const h = Math.ceil(e.nativeEvent.layout.height);
                  if (h > 0 && Math.abs(h - forecastHeight) > 1) {
                    setForecastHeight(h);
                  }
                }}
                style={[
                  (forecastHeight > 0 || viewMode === "simple") &&
                    styles.weatherForecastMeasureAbs,
                  forecastInnerStyle,
                ]}
              >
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
                      <View style={styles.weatherHourlyHeader}>
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                          style={[
                            styles.weatherForecastTitle,
                            resolvedScheme === "dark"
                              ? styles.weatherSubDark
                              : undefined,
                          ]}
                        >
                          시간별 예보
                        </ThemedText>
                        {Platform.OS === "web" ? (
                          <View style={styles.weatherHourlyNav}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="이전 시간 보기"
                              hitSlop={6}
                              onPress={() => scrollHourlyBy(-180)}
                              style={({ pressed }) => [
                                styles.weatherHourlyNavBtn,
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
                                styles.weatherHourlyNavBtn,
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
                        {...(Platform.OS === "web"
                          ? ({
                              onPointerDown: startHourlyMouseDrag,
                            } as Record<string, unknown>)
                          : null)}
                        style={
                          Platform.OS === "web"
                            ? [
                                styles.weatherHourlyDragWrap,
                                draggingHourly && styles.weatherHourlyDragging,
                              ]
                            : undefined
                        }
                      >
                        <ScrollView
                          ref={hourlyScrollRef}
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.weatherHourlyList}
                        >
                          {now.hourly.map((slot, idx) => {
                            const prevDate =
                              idx > 0
                                ? now.hourly[idx - 1].date
                                : now.days[0]?.date;
                            const isNextDayStart =
                              slot.hour === 0 ||
                              (prevDate && slot.date !== prevDate);
                            const timeText = isNextDayStart
                              ? `내일 ${slot.hour}시`
                              : `${slot.hour}시`;
                            const rainVal = slot.rainChance ?? 0;
                            const highRain = rainVal >= 30;
                            return (
                              <View
                                key={`${slot.date}-${slot.hour}`}
                                style={styles.weatherHourCol}
                              >
                                <ThemedText
                                  type="small"
                                  themeColor="textSecondary"
                                  numberOfLines={1}
                                  style={[
                                    styles.weatherHourTime,
                                    resolvedScheme === "dark"
                                      ? styles.weatherSubDark
                                      : undefined,
                                  ]}
                                >
                                  {timeText}
                                </ThemedText>
                                <View style={styles.weatherHourIconWrap}>
                                  <WeatherIcon
                                    code={slot.code}
                                    isDay={slot.isDay}
                                    size={18}
                                    color={theme.text}
                                    strokeWidth={1.85}
                                  />
                                </View>
                                <ThemedText
                                  type="smallBold"
                                  style={styles.weatherHourTemp}
                                >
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

                  {now.days.length > 1
                    ? (() => {
                        const upcoming = now.days.slice(1, 3);
                        const minAll = Math.min(
                          now.low,
                          ...upcoming.map((d) => d.low),
                        );
                        const maxAll = Math.max(
                          now.high,
                          ...upcoming.map((d) => d.high),
                        );
                        const span = Math.max(1, maxAll - minAll);
                        return (
                          <View style={styles.weatherForecastBlock}>
                            <ThemedText
                              type="small"
                              themeColor="textSecondary"
                              style={[
                                styles.weatherForecastTitle,
                                resolvedScheme === "dark"
                                  ? styles.weatherSubDark
                                  : undefined,
                              ]}
                            >
                              내일 · 모레 예보
                            </ThemedText>
                            <View style={styles.weatherDaysList}>
                              {upcoming.map((day, idx) => {
                                const dayLabel = idx === 0 ? "내일" : "모레";
                                const leftPct = Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    ((day.low - minAll) / span) * 100,
                                  ),
                                );
                                const widthPct = Math.max(
                                  16,
                                  Math.min(
                                    100 - leftPct,
                                    ((day.high - day.low) / span) * 100,
                                  ),
                                );
                                const dayRainVal = day.rainChance ?? 0;
                                const dayHighRain = dayRainVal >= 30;
                                return (
                                  <View
                                    key={day.date}
                                    style={styles.weatherDayRow}
                                  >
                                    <ThemedText
                                      type="smallBold"
                                      style={styles.weatherDayLabel}
                                    >
                                      {dayLabel}
                                    </ThemedText>
                                    <View style={styles.weatherDayIconWrap}>
                                      <WeatherIcon
                                        code={day.code}
                                        isDay
                                        size={17}
                                        color={theme.text}
                                        strokeWidth={1.85}
                                      />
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
                                          resolvedScheme === "dark"
                                            ? styles.weatherSubDark
                                            : undefined,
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
                                                ? "rgba(255, 255, 255, 0.16)"
                                                : "rgba(15, 23, 42, 0.18)",
                                          },
                                        ]}
                                      >
                                        <View
                                          style={[
                                            styles.weatherRangeFill,
                                            {
                                              left: `${leftPct}%`,
                                              width: `${widthPct}%`,
                                              backgroundColor: "#FFFFFF",
                                            },
                                          ]}
                                        />
                                      </View>
                                      <ThemedText
                                        type="smallBold"
                                        style={styles.weatherDayHigh}
                                      >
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
              </Animated.View>
            </Animated.View>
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
  const tagColorOf = useTagColorOf();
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
          <View
            style={[
              styles.eventDot,
              {
                backgroundColor:
                  (event.color && isHexColor(event.color)
                    ? event.color
                    : null) ??
                  tagColorOf(event.tag_id) ??
                  theme.tint,
              },
            ]}
          />
          <ThemedText type="smallBold" themeColor="text" style={styles.time}>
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

/** 대학교 시간표 카드: 오늘 수업 타임라인 + 미니 주간 시간표 전환 */
function TimetableSection({
  index,
  collapsed,
  onToggleCollapse,
}: {
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title="시간표"
      icon={CalendarDays}
      linkLabel="전체 시간표"
      onLink={() =>
        router.push({ pathname: "/study", params: { section: "timetable" } })
      }
    >
      {!collapsed ? <TodayTimetableBody /> : null}
    </Section>
  );
}

/** 오늘 한 운동과 소모 칼로리. 자세한 기록과 분석은 운동 화면(src/app/workouts.tsx)에서 본다. */
function WorkoutSection({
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
  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title="운동"
      icon={Dumbbell}
      onQuickAdd={() =>
        router.push({ pathname: "/workouts", params: { add: "1" } })
      }
      linkLabel="기록 보기"
      onLink={() => router.push("/workouts")}
    >
      {!collapsed ? <TodayWorkoutBody today={today} /> : null}
    </Section>
  );
}

/** 오늘의 이슈 뉴스 카드: 주요 뉴스 5개. "더보기"를 누르면 뉴스 화면(src/app/news.tsx)으로 간다. */
function NewsSection({
  index,
  collapsed,
  onToggleCollapse,
}: {
  index: number;
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  // 접혀 있으면 뉴스를 받아 오지 않는다(쓸데없는 인터넷 사용을 줄인다).
  const news = useNews(!collapsed);
  const items = news.data?.items ?? [];

  return (
    <Section
      index={index}
      collapsed={collapsed}
      onToggleCollapse={onToggleCollapse}
      title="오늘의 뉴스"
      icon={Newspaper}
      linkLabel="더보기"
      onLink={() => router.push("/news")}
    >
      <SectionStatus
        loading={news.isPending && !collapsed}
        error={news.error}
        errorText="뉴스를 불러오지 못했습니다."
        onRetry={() => news.refetch()}
        variant="list"
      />
      {news.data && items.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          지금은 보여 줄 뉴스가 없습니다.
        </ThemedText>
      ) : null}
      {items.length > 0 ? <NewsList items={items} limit={5} /> : null}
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
  const { resolvedScheme } = useThemeMode();
  const isLight = resolvedScheme === "light";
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
        <View style={styles.routineDoneRow}>
          <CheckCircle2 size={14} color={theme.tint} strokeWidth={2.1} />
          <ThemedText type="small" themeColor="tint">
            오늘 루틴을 모두 마쳤어요!
          </ThemedText>
        </View>
      ) : null}

      {ready && (now || next) ? (
        <View
          style={[
            styles.routineNowBox,
            { backgroundColor: now ? theme.tint : theme.tintSoft },
          ]}
        >
          {now ? (
            <ThemedText type="smallBold" themeColor="onTint">
              지금 · {routineTimeLabel(now)} {now.title}
            </ThemedText>
          ) : null}
          {next ? (
            <ThemedText
              type="small"
              themeColor={now ? undefined : "textSecondary"}
              style={
                now
                  ? isLight
                    ? styles.routineNowNextOnDark
                    : styles.routineNowNextOnLight
                  : undefined
              }
            >
              다음 · {routineTimeLabel(next)} {next.title} (
              {minutesUntilLabel(routineMinutes(next) - nowMinutes)})
            </ThemedText>
          ) : null}
        </View>
      ) : null}

      {ready && items.length > 0 ? (
        <View style={styles.routineList}>
          {items.map((routine, idx) => {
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
                  styles.routineRow,
                  idx > 0 && {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: theme.border,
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
                      {
                        backgroundColor:
                          badge === "지금" ? theme.tint : theme.tintSoft,
                      },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      themeColor={badge === "지금" ? "onTint" : "tint"}
                      style={styles.streakBadgeText}
                    >
                      {badge}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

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
  const { isGlass } = useThemeMode();
  const glassPill = isGlass ? getGlassSurfaceStyle(scheme, "pill") : null;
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
  const lightUnassigned = scheme === "light" && needsSubject;
  const subjectColor = activeSubject
    ? tagColorValue(activeSubject.color, scheme)
    : theme.tint;
  const studyStartBg = running
    ? theme.backgroundSelected
    : lightUnassigned
      ? "#F8F9FB"
      : subjectColor;
  const studyStartBorder = lightUnassigned ? "#E2E5EC" : subjectColor;
  const studyStartFg = running
    ? subjectColor
    : lightUnassigned
      ? "#9AA0AE"
      : theme.onTint;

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
                backgroundColor: studyStartBg,
                borderColor: studyStartBorder,
                opacity: lightUnassigned
                  ? 1
                  : busy || !timer.loaded || needsSubject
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
                color={studyStartFg}
                fill={studyStartFg}
                strokeWidth={2}
              />
            )}
            <ThemedText type="smallBold" style={{ color: studyStartFg }}>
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
              glassPill,
              {
                backgroundColor:
                  running && (running.mode ?? "normal") === "flight"
                    ? theme.tintSoft
                    : (glassPill?.backgroundColor ?? theme.backgroundSelected),
                borderColor:
                  running && (running.mode ?? "normal") === "flight"
                    ? theme.tint
                    : (glassPill?.borderColor ?? theme.border),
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
              glassPill,
              {
                backgroundColor:
                  running && (running.mode ?? "normal") === "space"
                    ? theme.tintSoft
                    : (glassPill?.backgroundColor ?? theme.backgroundSelected),
                borderColor:
                  running && (running.mode ?? "normal") === "space"
                    ? theme.tint
                    : (glassPill?.borderColor ?? theme.border),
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
                    glassPill,
                    {
                      borderColor: selected
                        ? color
                        : (glassPill?.borderColor ?? theme.border),
                      backgroundColor: selected
                        ? `${color}22`
                        : (glassPill?.backgroundColor ??
                          theme.backgroundSelected),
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
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === "web" && width >= 960;
  const { resolvedScheme, isGlass } = useThemeMode();
  const glassPill = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, "pill")
    : null;
  return (
    <StaggeredReveal index={index}>
      <Card
        highlight={highlight}
        style={[isWideWeb && styles.webCardFill, cardStyle]}
      >
        {backdrop ? (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.backdropClip,
              { borderRadius: isGlass ? 21 : 15 },
            ]}
          >
            {backdrop}
          </View>
        ) : null}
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
                    Platform.OS !== "web" && glassPill,
                    {
                      backgroundColor:
                        glassPill?.backgroundColor ?? theme.backgroundSelected,
                      borderColor: glassPill?.borderColor ?? theme.border,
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
                <ThemedText
                  type="smallBold"
                  themeColor="tint"
                  numberOfLines={1}
                >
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
  errorText,
  onRetry,
  variant = "list",
}: {
  loading: boolean;
  error: unknown;
  errorText?: string;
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
          {errorText ?? "불러오지 못했습니다."}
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

const styles = StyleSheet.create({
  backdropClip: {
    borderRadius: 15,
    overflow: "hidden",
  },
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
  eventDot: {
    width: 10,
    height: 10,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  routineList: {
    gap: 0,
  },
  routineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: 44,
    paddingVertical: Spacing.two,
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
  routineNowNextOnDark: {
    color: "rgba(255, 255, 255, 0.72)",
  },
  routineNowNextOnLight: {
    color: "rgba(17, 19, 24, 0.68)",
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
  weatherIconWrap: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  routineDoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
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
  weatherForecastClip: {
    overflow: "hidden",
  },
  weatherForecastMeasureAbs: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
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
  weatherHourlyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  weatherHourlyNav: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  weatherHourlyNavBtn: {
    width: 24,
    height: 24,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  weatherHourlyDragWrap: {
    cursor: "grab",
    userSelect: "none",
  } as unknown as ViewStyle,
  weatherHourlyDragging: {
    cursor: "grabbing",
  } as unknown as ViewStyle,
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
  weatherHourIconWrap: {
    height: 24,
    alignItems: "center",
    justifyContent: "center",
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
    gap: 6,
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
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  weatherModeSlidingPill: {
    position: "absolute",
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: Radius.small + 2,
    backgroundColor: "#FFFFFF",
  },
  weatherModeBtn: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radius.small + 2,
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
    paddingHorizontal: Spacing.two + 3,
    paddingVertical: Spacing.one + 1,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  quickPillText: {
    color: "#000000",
  },
  webCardFill: {
    flex: 1,
  },
  mobileStack: {
    gap: Spacing.three,
  },
  mobileEditControls: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.large,
    borderWidth: 1,
  },
  mobileControlGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  mobileSegTrack: {
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    borderRadius: Radius.medium,
    borderWidth: 1,
    gap: 2,
  },
  mobileSegBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.small + 2,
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
    borderRadius: Radius.small,
    alignItems: "center",
    justifyContent: "center",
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
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  studyToggleBtn: {
    minHeight: 38,
    paddingHorizontal: Spacing.three + 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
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
