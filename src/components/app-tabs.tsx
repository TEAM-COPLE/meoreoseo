import { usePathname } from "expo-router";
import {
    Calendar,
    CheckSquare,
    Dumbbell,
    StickyNote,
    Sun,
    Timer,
    type LucideIcon,
} from "lucide-react-native";
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentRef,
    type ComponentType,
} from "react";
import {
    Platform,
    Pressable,
    StyleSheet,
    useWindowDimensions,
    View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
    Easing,
    Extrapolation,
    interpolate,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
    type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import CalendarScreen from "@/app/(tabs)/calendar";
import TodayScreen from "@/app/(tabs)/index";
import NotesScreen from "@/app/(tabs)/notes";
import StudyScreen from "@/app/(tabs)/study";
import TodosScreen from "@/app/(tabs)/todos";
import { WorkoutsView } from "@/app/workouts";
import { SafeBoundary } from "@/components/safe-boundary";
import { ThemedText } from "@/components/themed-text";
import {
    getGlassSurfaceStyle,
    GlassBackdrop,
    GlassEffectLayer,
    SafeBlurTargetView,
    SharedGlassBackdropProvider,
} from "@/components/ui/glass-surface";
import { Radius, Spacing } from "@/constants/theme";
import { useTheme, useThemeMode } from "@/hooks/use-theme";
import { useIsSwipeLocked } from "@/lib/swipe-navigation";
import {
    getTabBarVisible,
    setTabBarVisible,
    subscribeTabBarVisibility,
} from "@/lib/tab-bar-visibility";
import { subscribeAppTabRequest } from "@/lib/tab-navigation";
import { useTabPreferences } from "@/lib/tab-preferences";

type TabDefinition = {
  path: "/" | "/todos" | "/calendar" | "/study" | "/notes" | "/workouts";
  label: string;
  Icon: LucideIcon;
  Component: ComponentType;
};

const TABS: readonly TabDefinition[] = [
  {
    path: "/",
    label: "오늘",
    Icon: Sun,
    Component: TodayScreen,
  },
  {
    path: "/todos",
    label: "할 일",
    Icon: CheckSquare,
    Component: TodosScreen,
  },
  {
    path: "/calendar",
    label: "일정",
    Icon: Calendar,
    Component: CalendarScreen,
  },
  {
    path: "/study",
    label: "공부",
    Icon: Timer,
    Component: StudyScreen,
  },
  {
    path: "/notes",
    label: "메모",
    Icon: StickyNote,
    Component: NotesScreen,
  },
  {
    path: "/workouts",
    label: "운동",
    Icon: Dumbbell,
    Component: WorkoutsView,
  },
];

/**
 * 지금 주소에 해당하는 탭 번호. 없으면 -1.
 * /workouts 주소는 탭 위에 따로 열리는 화면이라 뺀다.
 * 넣으면 그 화면을 닫았을 때 원래 보던 탭이 아니라 오늘 탭으로 돌아간다.
 */
function findRouteTab(tabs: readonly TabDefinition[], pathname: string) {
  return tabs.findIndex(
    (t) => t.path === pathname && t.path !== "/workouts",
  );
}

const DOCK_HEIGHT = 62;
const DOCK_PADDING = 6;

/**
 * 휴대폰용 순환 가로 스와이프 페이저 + 플로팅 독 하단 탭 바.
 * 오늘 ↔ 할 일 ↔ 일정 ↔ 공부 ↔ 메모 ↔ 운동 ↔ 오늘 순서로 양쪽 화면의 실제 블럭이 함께 미끄러지며 전환된다.
 */
export default function AppTabs() {
  const pathname = usePathname();
  const colors = useTheme();
  const { resolvedScheme: scheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const swipeLocked = useIsSwipeLocked();
  const { hiddenTabs } = useTabPreferences();

  const visibleTabs = useMemo(
    () => TABS.filter((t) => t.path === "/" || !hiddenTabs.has(t.path)),
    [hiddenTabs],
  );
  const tabCount = visibleTabs.length;

  const initialRouteIndex = Math.max(
    0,
    findRouteTab(visibleTabs, pathname),
  );
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [lastTabPath, setLastTabPath] = useState<string | null>(() =>
    findRouteTab(visibleTabs, pathname) !== -1 ? pathname : null,
  );
  const [activeIndex, setActiveIndex] = useState(initialRouteIndex);
  const [mountedIndices, setMountedIndices] = useState<ReadonlySet<number>>(
    () =>
      new Set([
        initialRouteIndex,
        (initialRouteIndex - 1 + tabCount) % tabCount,
        (initialRouteIndex + 1) % tabCount,
      ]),
  );
  const [dockWidth, setDockWidth] = useState(0);
  const [dockVisible, setDockVisible] = useState(() => getTabBarVisible());
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const activeIdxSV = useSharedValue(initialRouteIndex);
  const dragX = useSharedValue(0);
  const isAnimating = useSharedValue(false);
  const dockVisibilitySV = useSharedValue(getTabBarVisible() ? 1 : 0);

  useEffect(() => {
    const unsubscribe = subscribeTabBarVisibility((visible) => {
      setDockVisible(visible);
      dockVisibilitySV.set(
        withTiming(visible ? 1 : 0, {
          duration: visible ? 220 : 200,
          easing: Easing.out(Easing.cubic),
        }),
      );
    });
    setTabBarVisible(true);
    return unsubscribe;
  }, [dockVisibilitySV]);

  // 탭 숨김 변경으로 현재 인덱스가 범위를 벗어나면 오늘(0) 탭으로 안전하게 보정한다.
  const safeActiveIndex = activeIndex >= tabCount ? 0 : activeIndex;

  useEffect(() => {
    if (activeIndex >= tabCount) {
      activeIdxSV.set(0);
      dragX.set(0);
      isAnimating.set(false);
    }
  }, [activeIndex, activeIdxSV, dragX, isAnimating, tabCount]);

  // 현재 탭과 양옆 인접 탭만 미리 마운트해 첫 구동 시 불필요한 탭 렌더링·쿼리를 줄이고, 한 번 연 탭은 유지한다.
  function activateTab(nextIdx: number) {
    const safeIdx = Math.max(0, Math.min(tabCount - 1, nextIdx));
    setActiveIndex(safeIdx);
    setTabBarVisible(true);
    const prevIdx = (safeIdx - 1 + tabCount) % tabCount;
    const adjIdx = (safeIdx + 1) % tabCount;
    setMountedIndices((prev) => {
      if (prev.has(safeIdx) && prev.has(prevIdx) && prev.has(adjIdx)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(safeIdx);
      next.add(prevIdx);
      next.add(adjIdx);
      return next;
    });
  }

  const [routeSnap, setRouteSnap] = useState<{
    idx: number;
    seq: number;
  } | null>(null);

  if (pathname !== prevPathname) {
    const prevWasTab = findRouteTab(visibleTabs, prevPathname) !== -1;
    setPrevPathname(pathname);
    const routeIdx = findRouteTab(visibleTabs, pathname);
    if (routeIdx !== -1) {
      // 스택 화면(/note/[id], /settings 등)에서 뒤로가기로 돌아왔을 때
      // 기존에 머물던 탭을 유지한다(기저 pathname 인 '/' 로 강제 초기화하지 않음).
      const returningToSameTabHost = !prevWasTab && pathname === lastTabPath;
      if (!returningToSameTabHost) {
        setLastTabPath(pathname);
        activateTab(routeIdx);
        setRouteSnap((prev) => ({ idx: routeIdx, seq: (prev?.seq ?? 0) + 1 }));
      }
    }
  }

  // 외부 화면(예: 메모장 "목록" 버튼)에서 특정 탭 전환을 요청했을 때 즉시 해당 탭으로 맞춘다.
  useEffect(() => {
    return subscribeAppTabRequest((targetPath) => {
      const idx = visibleTabs.findIndex((t) => t.path === targetPath);
      if (idx === -1) return;
      setActiveIndex(idx);
      setTabBarVisible(true);
      const prevIdx = (idx - 1 + tabCount) % tabCount;
      const adjIdx = (idx + 1) % tabCount;
      setMountedIndices((prev) => {
        if (prev.has(idx) && prev.has(prevIdx) && prev.has(adjIdx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        next.add(prevIdx);
        next.add(adjIdx);
        return next;
      });
      activeIdxSV.set(idx);
      dragX.set(0);
      isAnimating.set(false);
    });
  }, [activeIdxSV, dragX, isAnimating, tabCount, visibleTabs]);

  // 위젯 딥링크 등 외부 경로 이동으로 탭이 바뀐 경우에만 shared value 를 즉시 맞춘다.
  useEffect(() => {
    if (!routeSnap) return;
    activeIdxSV.set(routeSnap.idx);
    dragX.set(0);
    isAnimating.set(false);
  }, [activeIdxSV, dragX, isAnimating, routeSnap]);

  function handleTabPress(targetIndex: number) {
    if (targetIndex === safeActiveIndex) return;
    let step = targetIndex - safeActiveIndex;
    const half = Math.floor(tabCount / 2);
    if (step > half) step -= tabCount;
    if (step < -half) step += tabCount;

    // 탭을 누르는 즉시 하단바 활성 상태를 먼저 바꿔 딜레이를 없앤다.
    const fromIndex = safeActiveIndex;
    activateTab(targetIndex);
    activeIdxSV.set(fromIndex);
    dragX.set(0);
    isAnimating.set(true);
    dragX.set(
      withTiming(
        -step * width,
        {
          duration: Math.abs(step) > 1 ? 260 : 210,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        },
        (finished) => {
          "worklet";
          if (finished) {
            activeIdxSV.set(targetIndex);
            dragX.set(0);
          }
          isAnimating.set(false);
        },
      ),
    );
  }

  const panGesture = Gesture.Pan()
    .enabled(!swipeLocked)
    .activeOffsetX([-16, 16])
    .failOffsetY([-14, 14])
    .onUpdate((event) => {
      if (isAnimating.get()) return;
      dragX.set(event.translationX);
    })
    .onEnd((event) => {
      if (isAnimating.get()) return;
      const projected = event.translationX + event.velocityX * 0.16;
      const threshold = width * 0.2;
      if (
        Math.abs(projected) > threshold &&
        Math.abs(event.translationX) > 16
      ) {
        const step = projected < 0 ? 1 : -1;
        const nextIdx = (activeIdxSV.get() + step + tabCount) % tabCount;
        // 손을 떼는 즉시 하단바 아이콘/라벨을 전환해 딜레이 없이 반응하게 한다.
        runOnJS(activateTab)(nextIdx);
        isAnimating.set(true);
        dragX.set(
          withTiming(
            -step * width,
            { duration: 190, easing: Easing.bezier(0.22, 1, 0.36, 1) },
            (finished) => {
              "worklet";
              if (finished) {
                activeIdxSV.set(nextIdx);
                dragX.set(0);
              }
              isAnimating.set(false);
            },
          ),
        );
      } else {
        dragX.set(
          withSpring(0, {
            damping: 28,
            stiffness: 380,
            mass: 0.75,
          }),
        );
      }
    })
    .onTouchesCancelled(() => {
      if (isAnimating.get()) return;
      dragX.set(
        withSpring(0, {
          damping: 28,
          stiffness: 380,
          mass: 0.75,
        }),
      );
    });

  const slotWidth =
    dockWidth > DOCK_PADDING * 2
      ? (dockWidth - DOCK_PADDING * 2) / tabCount
      : 0;

  const indicatorAnimatedStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0 || dockWidth <= 0) return { opacity: 0 };
    const rawProgress = activeIdxSV.get() - dragX.get() / Math.max(width, 1);
    const normalized = ((rawProgress % tabCount) + tabCount) % tabCount;

    // 마지막 탭(tabCount - 1) ↔ 오늘(0) 경계 구간:
    // 한 바퀴를 넘어 2칸 이상 이동(예: 메모→할 일, 오늘→공부)해도
    // 경계 구간만 전체 하단바로 넓어졌다가 남은 칸은 그대로 부드럽게 미끄러진다.
    if (normalized > tabCount - 1) {
      const t = normalized - (tabCount - 1);
      const fullFactor = t <= 0.5 ? t * 2 : (1 - t) * 2;
      const inset = interpolate(
        fullFactor,
        [0, 1],
        [DOCK_PADDING, 0],
        Extrapolation.CLAMP,
      );
      const pillLeft =
        t <= 0.5
          ? interpolate(
              t,
              [0, 0.5],
              [DOCK_PADDING + (tabCount - 1) * slotWidth, 0],
              Extrapolation.CLAMP,
            )
          : interpolate(t, [0.5, 1], [0, DOCK_PADDING], Extrapolation.CLAMP);
      const pillWidth =
        t <= 0.5
          ? interpolate(
              t,
              [0, 0.5],
              [slotWidth, dockWidth],
              Extrapolation.CLAMP,
            )
          : interpolate(
              t,
              [0.5, 1],
              [dockWidth, slotWidth],
              Extrapolation.CLAMP,
            );

      return {
        opacity: 1,
        top: inset,
        bottom: inset,
        left: pillLeft,
        width: pillWidth,
      };
    }

    return {
      opacity: 1,
      top: DOCK_PADDING,
      bottom: DOCK_PADDING,
      left: DOCK_PADDING + normalized * slotWidth,
      width: slotWidth,
    };
  });

  const dockBottom =
    Math.max(insets.bottom, Spacing.two) + (Platform.OS === "ios" ? 2 : 6);
  const dockHideOffset = DOCK_HEIGHT + dockBottom + 16;

  const dockAnimatedStyle = useAnimatedStyle(() => {
    const progress = dockVisibilitySV.get();
    return {
      opacity: progress,
      transform: [
        {
          translateY: interpolate(
            progress,
            [0, 1],
            [dockHideOffset, 0],
            Extrapolation.CLAMP,
          ),
        },
      ],
    };
  });

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <GestureDetector gesture={panGesture}>
        <SafeBlurTargetView ref={blurTargetRef} style={styles.pager}>
          <GlassBackdrop />
          <SharedGlassBackdropProvider>
            {visibleTabs.map((tab, index) => {
              const ScreenComponent = tab.Component;
              const prevIdx = (safeActiveIndex - 1 + tabCount) % tabCount;
              const nextIdx = (safeActiveIndex + 1) % tabCount;
              const shouldMount =
                mountedIndices.has(index) ||
                index === safeActiveIndex ||
                index === prevIdx ||
                index === nextIdx;
              return (
                <PagerPage
                  key={tab.path}
                  index={index}
                  tabCount={tabCount}
                  activeIdxSV={activeIdxSV}
                  dragX={dragX}
                  width={width}
                >
                  {shouldMount ? (
                    <SafeBoundary name={`tab:${tab.path}`}>
                      <ScreenComponent />
                    </SafeBoundary>
                  ) : null}
                </PagerPage>
              );
            })}
          </SharedGlassBackdropProvider>
        </SafeBlurTargetView>
      </GestureDetector>

      <Animated.View
        pointerEvents={dockVisible ? "box-none" : "none"}
        style={[styles.dockWrapper, { bottom: dockBottom }, dockAnimatedStyle]}
      >
        <View
          onLayout={(e) => setDockWidth(e.nativeEvent.layout.width)}
          style={[
            styles.dock,
            isGlass
              ? [
                  getGlassSurfaceStyle(scheme, "dock"),
                  Platform.OS !== "web" && {
                    backgroundColor:
                      scheme === "dark"
                        ? "rgba(14, 14, 18, 0.86)"
                        : "rgba(252, 252, 254, 0.90)",
                  },
                ]
              : {
                  backgroundColor: colors.backgroundElement,
                  borderColor: colors.border,
                  shadowColor: scheme === "dark" ? "#000000" : "#09090B",
                  shadowOpacity: scheme === "dark" ? 0.32 : 0.1,
                },
          ]}
        >
          <GlassEffectLayer
            borderRadius={Radius.large}
            variant="dock"
            blurTarget={blurTargetRef}
          />
          <View pointerEvents="none" style={styles.pillClip}>
            <Animated.View
              style={[
                styles.activePill,
                {
                  backgroundColor: isGlass
                    ? scheme === "dark"
                      ? "rgba(255, 255, 255, 0.13)"
                      : "rgba(9, 9, 11, 0.08)"
                    : colors.backgroundSelected,
                  borderColor: isGlass
                    ? scheme === "dark"
                      ? "rgba(255, 255, 255, 0.18)"
                      : "rgba(9, 9, 11, 0.10)"
                    : colors.border,
                  borderWidth: 1,
                },
                indicatorAnimatedStyle,
              ]}
            />
          </View>

          {visibleTabs.map((tab, index) => {
            const selected = index === safeActiveIndex;
            const activeColor = scheme === "dark" ? colors.text : colors.tint;
            return (
              <DockTabButton
                key={tab.path}
                tab={tab}
                selected={selected}
                activeColor={activeColor}
                inactiveColor={colors.textSecondary}
                dotColor={colors.tint}
                onPress={() => handleTabPress(index)}
              />
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}

function DockTabButton({
  tab,
  selected,
  activeColor,
  inactiveColor,
  dotColor,
  onPress,
}: {
  tab: TabDefinition;
  selected: boolean;
  activeColor: string;
  inactiveColor: string;
  dotColor: string;
  onPress: () => void;
}) {
  const TabIcon = tab.Icon;
  const iconScale = useSharedValue(1);

  useEffect(() => {
    if (!selected) return;
    iconScale.set(
      withSequence(
        withTiming(0.88, { duration: 70 }),
        withSpring(1, { damping: 14, stiffness: 360, mass: 0.7 }),
      ),
    );
  }, [selected, iconScale]);

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.get() }],
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={tab.label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tabItem,
        pressed && styles.tabPressed,
      ]}
    >
      <Animated.View style={iconAnimatedStyle}>
        <TabIcon
          size={19}
          color={selected ? activeColor : inactiveColor}
          strokeWidth={selected ? 2.1 : 1.75}
        />
      </Animated.View>
      <ThemedText
        type="small"
        style={[
          styles.tabLabel,
          { color: selected ? activeColor : inactiveColor },
          selected && styles.tabLabelSelected,
        ]}
      >
        {tab.label}
      </ThemedText>
      {selected ? (
        <View style={[styles.activeDot, { backgroundColor: dotColor }]} />
      ) : null}
    </Pressable>
  );
}

function PagerPage({
  index,
  tabCount,
  activeIdxSV,
  dragX,
  width,
  children,
}: {
  index: number;
  tabCount: number;
  activeIdxSV: SharedValue<number>;
  dragX: SharedValue<number>;
  width: number;
  children: React.ReactNode;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const active = activeIdxSV.get();
    let delta = index - active;
    const half = Math.floor(tabCount / 2);
    if (delta > half) delta -= tabCount;
    if (delta < -half) delta += tabCount;
    const safeWidth = Math.max(width, 1);
    const offset = delta + dragX.get() / safeWidth;
    const absOffset = Math.abs(offset);
    const scale = interpolate(
      absOffset,
      [0, 1],
      [1, 0.968],
      Extrapolation.CLAMP,
    );
    const opacity = interpolate(
      absOffset,
      [0, 0.85, 1.2],
      [1, 0.86, 0.7],
      Extrapolation.CLAMP,
    );
    return {
      opacity,
      transform: [{ translateX: delta * width + dragX.get() }, { scale }],
    };
  });

  return (
    <Animated.View style={[styles.page, animatedStyle]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pager: {
    flex: 1,
    overflow: "hidden",
  },
  page: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  dockWrapper: {
    position: "absolute",
    left: Spacing.three,
    right: Spacing.three,
    alignItems: "center",
  },
  dock: {
    width: "100%",
    maxWidth: 460,
    height: DOCK_HEIGHT,
    padding: DOCK_PADDING,
    borderRadius: Radius.large,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 20,
    elevation: 10,
  },
  pillClip: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.large,
    overflow: "hidden",
  },
  activePill: {
    position: "absolute",
    borderRadius: Radius.medium,
  },
  tabItem: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabPressed: {
    opacity: 0.7,
  },
  tabLabel: {
    fontSize: 11,
    lineHeight: 13,
  },
  tabLabelSelected: {
    fontWeight: "700",
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 999,
    marginTop: 1,
  },
});
