import { router, usePathname } from "expo-router";
import { ChevronLeft, Settings } from "lucide-react-native";
import {
    useEffect,
    useRef,
    useState,
    type PropsWithChildren,
    type ReactNode,
    type Ref,
} from "react";
import {
    Animated,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    useWindowDimensions,
    View,
    type GestureResponderEvent,
    type LayoutChangeEvent,
    type NativeScrollEvent,
    type NativeSyntheticEvent,
    type ScrollViewInstance,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import {
    BottomTabInset,
    MaxContentWidth,
    Radius,
    Spacing,
} from "@/constants/theme";
import { useTheme, useThemeMode } from "@/hooks/use-theme";
import { setSwipeLocked } from "@/lib/swipe-navigation";
import { setTabBarVisible } from "@/lib/tab-bar-visibility";

import { Button } from "./button";
import {
    GlassBackdrop,
    GlassEffectLayer,
    getGlassSurfaceStyle,
    useHasSharedGlassBackdrop,
} from "./glass-surface";
import { SkeletonList } from "./loading-animation";

const TAB_BAR_HIDE_THRESHOLD = 12;
const TAB_BAR_SHOW_THRESHOLD = 8;
const TAB_BAR_TOP_SAFE_OFFSET = 16;
/** 데스크톱 웹 사이드바에서 직접 진입하는 최상위 화면 목록 */
const SIDEBAR_TOP_LEVEL_PATHS = new Set([
  "/",
  "/todos",
  "/calendar",
  "/study",
  "/notes",
  "/habits",
  "/routines",
  "/report",
  "/settings",
  "/account",
]);

type Props = PropsWithChildren<{
  title: string;
  /** 제목 오른쪽에 놓을 버튼 (예: "추가") */
  action?: ReactNode;
  /** 넘기면 제목 왼쪽에 "‹" 뒤로 가기 버튼이 생긴다. 탭이 아닌 화면에서 쓴다. */
  onBack?: () => void;
  /** true 면 헤더 오른쪽의 "설정" 버튼을 숨긴다(설정 화면 자체에서 사용). */
  hideSettings?: boolean;
  /** 화면 아래쪽에 떠 있는 작업 막대(예: 멀티 삭제 바) */
  overlay?: ReactNode;
  /** 아래로 당겨서 새로고침할 때 호출할 함수 */
  onRefresh?: () => Promise<unknown> | void;
  /** 웹 데스크톱 넓은 화면에서 최대 너비를 넓힐지 여부 */
  wide?: boolean;
  /** false 면 잠시 스크롤을 멈춘다. 상자를 끌어서 옮기는 동안 화면이 같이 움직이지 않게 할 때 쓴다. */
  scrollEnabled?: boolean;
  /** 스크롤 위치를 직접 옮겨야 할 때(상자를 끌다가 화면 끝에 닿으면 자동 스크롤) 쓰는 ref */
  scrollRef?: Ref<ScrollViewInstance>;
  /** 스크롤 위치·내용 크기·화면 크기를 알아야 할 때 넘긴다. */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange?: (width: number, height: number) => void;
  onScrollLayout?: (event: LayoutChangeEvent) => void;
}>;

/**
 * 탭 화면의 공통 틀: 위쪽 제목 줄 + 스크롤되는 내용.
 * 제목 줄 오른쪽에서 테마를 바꾸거나 "설정" 화면으로 갈 수 있다.
 */
export function Screen({
  title,
  action,
  onBack,
  hideSettings = false,
  overlay,
  onRefresh,
  wide = false,
  scrollEnabled = true,
  scrollRef,
  onScroll,
  onContentSizeChange,
  onScrollLayout,
  children,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const hasSharedGlassBackdrop = useHasSharedGlassBackdrop();
  const useTransparentGlassRoot = isGlass && hasSharedGlassBackdrop;
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bottomInset = onBack ? Spacing.four : BottomTabInset + Spacing.four;
  const pathname = usePathname();
  const isDesktopWeb = Platform.OS === "web" && width >= 960;
  const isSidebarTopLevel = isDesktopWeb && SIDEBAR_TOP_LEVEL_PATHS.has(pathname);
  const maxWidth = wide && isDesktopWeb ? 1160 : MaxContentWidth;
  const showBackButton = Boolean(onBack) && !isSidebarTopLevel;
  const showSettingsButton = !hideSettings && !isDesktopWeb;
  const isNative = Platform.OS !== "web";

  // 모바일 전용 커스텀 플로팅 스크롤바 상태
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [thumbTranslateY] = useState(() => new Animated.Value(0));
  const [scrollbarOpacity] = useState(() => new Animated.Value(0));
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastScrollYRef = useRef(0);
  const scrollDirectionDeltaRef = useRef(0);
  const managesTabBar = isNative && !onBack;

  const trackTop = insets.top + Spacing.two;
  const trackBottom = insets.bottom + bottomInset + (overlay ? 76 : 0);
  const trackHeight = Math.max(0, viewportHeight - trackTop - trackBottom);
  const scrollableDistance = Math.max(0, contentHeight - viewportHeight);
  const showCustomScrollbar =
    isNative && scrollableDistance > 24 && trackHeight > 48;
  const thumbHeight = showCustomScrollbar
    ? Math.max(
        32,
        Math.min(110, (viewportHeight / contentHeight) * trackHeight),
      )
    : 0;
  const maxThumbOffset = Math.max(0, trackHeight - thumbHeight);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  function revealScrollbar() {
    if (!showCustomScrollbar) return;
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    Animated.timing(scrollbarOpacity, {
      toValue: 1,
      duration: 120,
      useNativeDriver: true,
    }).start();
    hideTimerRef.current = setTimeout(() => {
      Animated.timing(scrollbarOpacity, {
        toValue: 0,
        duration: 380,
        useNativeDriver: true,
      }).start();
    }, 750);
  }

  function handleInternalScroll(
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) {
    onScroll?.(event);
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const y = contentOffset.y;

    if (managesTabBar && scrollEnabled) {
      const maxScrollY = Math.max(
        0,
        contentSize.height - layoutMeasurement.height,
      );
      if (maxScrollY <= 24 || y <= TAB_BAR_TOP_SAFE_OFFSET) {
        lastScrollYRef.current = Math.max(0, y);
        scrollDirectionDeltaRef.current = 0;
        setTabBarVisible(true);
      } else {
        const clampedY = Math.min(Math.max(y, 0), maxScrollY);
        const dy = clampedY - lastScrollYRef.current;
        lastScrollYRef.current = clampedY;

        if (dy > 0) {
          scrollDirectionDeltaRef.current =
            scrollDirectionDeltaRef.current > 0
              ? scrollDirectionDeltaRef.current + dy
              : dy;
          if (scrollDirectionDeltaRef.current >= TAB_BAR_HIDE_THRESHOLD) {
            setTabBarVisible(false);
          }
        } else if (dy < 0) {
          scrollDirectionDeltaRef.current =
            scrollDirectionDeltaRef.current < 0
              ? scrollDirectionDeltaRef.current + dy
              : dy;
          if (scrollDirectionDeltaRef.current <= -TAB_BAR_SHOW_THRESHOLD) {
            setTabBarVisible(true);
          }
        }
      }
    }

    if (!showCustomScrollbar) return;
    const ratio =
      scrollableDistance > 0
        ? Math.min(1, Math.max(0, y / scrollableDistance))
        : 0;
    thumbTranslateY.setValue(ratio * maxThumbOffset);
    revealScrollbar();
  }

  function handleInternalContentSizeChange(w: number, h: number) {
    onContentSizeChange?.(w, h);
    if (isNative) setContentHeight(h);
  }

  function handleInternalLayout(event: LayoutChangeEvent) {
    onScrollLayout?.(event);
    if (isNative) setViewportHeight(event.nativeEvent.layout.height);
  }

  useEffect(() => {
    if (scrollEnabled) return;
    setSwipeLocked(true);
    return () => setSwipeLocked(false);
  }, [scrollEnabled]);

  async function handleRefresh() {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: useTransparentGlassRoot
            ? "transparent"
            : theme.background,
        },
      ]}
    >
      {!useTransparentGlassRoot ? <GlassBackdrop /> : null}
      <ScrollView
        ref={scrollRef}
        scrollEnabled={scrollEnabled}
        showsVerticalScrollIndicator={!isNative}
        showsHorizontalScrollIndicator={false}
        onScroll={isNative || onScroll ? handleInternalScroll : undefined}
        scrollEventThrottle={isNative || onScroll ? 16 : undefined}
        onContentSizeChange={handleInternalContentSizeChange}
        onLayout={handleInternalLayout}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={theme.tint}
              colors={[theme.tint]}
            />
          ) : undefined
        }
        contentContainerStyle={[
          styles.content,
          {
            maxWidth,
            paddingHorizontal: isDesktopWeb ? Spacing.four : Spacing.three,
            paddingTop: insets.top + (isDesktopWeb ? Spacing.four : Spacing.three),
            paddingBottom: insets.bottom + bottomInset + (overlay ? 76 : 0),
          },
        ]}
      >
        <View style={styles.header}>
          {showBackButton && onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="뒤로"
              hitSlop={8}
              onPress={onBack}
              style={({ pressed }) => [
                styles.back,
                {
                  backgroundColor: theme.backgroundElement,
                  borderColor:
                    isGlass || resolvedScheme === "light"
                      ? theme.border
                      : "transparent",
                  borderWidth: isGlass || resolvedScheme === "light" ? 1 : 0,
                  opacity: pressed ? 0.7 : 1,
                },
                isGlass && getGlassSurfaceStyle(resolvedScheme, "pill"),
              ]}
            >
              <ChevronLeft size={18} color={theme.text} strokeWidth={2} />
            </Pressable>
          ) : null}
          <ThemedText accessibilityRole="header" style={styles.title}>
            {title}
          </ThemedText>
          {action}
          {showSettingsButton ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="설정"
              hitSlop={8}
              onPress={() => router.push("/settings")}
              style={({ pressed }) => [
                styles.account,
                isGlass && getGlassSurfaceStyle(resolvedScheme, "pill"),
                {
                  backgroundColor: isGlass
                    ? getGlassSurfaceStyle(resolvedScheme, "pill")
                        .backgroundColor
                    : theme.backgroundElement,
                  borderColor: isGlass
                    ? getGlassSurfaceStyle(resolvedScheme, "pill").borderColor
                    : theme.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Settings size={15} color={theme.textSecondary} strokeWidth={1.8} />
              <ThemedText type="small">설정</ThemedText>
            </Pressable>
          ) : null}
        </View>

        {children}
      </ScrollView>

      {showCustomScrollbar ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.scrollbarTrack,
            {
              top: trackTop,
              bottom: trackBottom,
              opacity: scrollbarOpacity,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.scrollbarThumb,
              {
                height: thumbHeight,
                backgroundColor: theme.tint,
                transform: [{ translateY: thumbTranslateY }],
              },
            ]}
          />
        </Animated.View>
      ) : null}

      {overlay ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.overlayContainer,
            {
              bottom:
                insets.bottom +
                (onBack ? Spacing.three : BottomTabInset + Spacing.two),
            },
          ]}
        >
          <View
            style={[
              styles.overlayInner,
              {
                maxWidth,
                paddingHorizontal: isDesktopWeb ? Spacing.four : Spacing.three,
              },
            ]}
          >
            {overlay}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** 목록 상태에 따라 "불러오는 중", "오류", "비어 있음" 중 알맞은 안내를 보여준다. */
export function ListStatus({
  loading,
  error,
  empty,
  emptyText,
  onRetry,
}: {
  loading: boolean;
  error: unknown;
  empty: boolean;
  emptyText: string;
  onRetry: () => void;
}) {
  if (loading) {
    return <SkeletonList />;
  }
  if (error) {
    return (
      <View style={styles.status}>
        <ThemedText type="small" themeColor="danger" style={styles.centered}>
          불러오지 못했습니다. 다시 시도해 주세요.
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
  if (empty) {
    return (
      <View style={styles.status}>
        <ThemedText
          type="small"
          themeColor="textSecondary"
          style={styles.centered}
        >
          {emptyText}
        </ThemedText>
      </View>
    );
  }
  return null;
}

/** 목록 항목이나 요약을 담는 둥근 상자. */
export function Card({
  children,
  onPress,
  onLongPress,
  selected = false,
  selecting = false,
  highlight = false,
  accessibilityLabel,
  accessibilityHint,
  style,
}: PropsWithChildren<{
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: () => void;
  selected?: boolean;
  selecting?: boolean;
  highlight?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}>) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const isLight = resolvedScheme === "light";
  const glassStyle = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, "card")
    : null;
  const cardRadius = isGlass ? 22 : 16;
  const baseStyle = [
    styles.card,
    isGlass && styles.cardGlass,
    glassStyle,
    {
      backgroundColor:
        selected || highlight
          ? theme.tintSoft
          : glassStyle?.backgroundColor ?? theme.backgroundElement,
      borderColor: selected
        ? theme.tint
        : highlight
          ? theme.tint
          : glassStyle?.borderColor ?? theme.border,
      borderWidth: selected ? (Platform.OS === "web" ? 1 : 1.5) : 1,
    },
    Platform.OS === "web" && ({ backgroundClip: "padding-box" } as ViewStyle),
    !isGlass && isLight && styles.cardShadowLight,
    selecting && Platform.OS === "web" && styles.noSelect,
    style,
  ];

  if (!onPress && !onLongPress) {
    return (
      <View style={baseStyle}>
        <GlassEffectLayer borderRadius={cardRadius} variant="card" />
        {children}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole={Platform.OS === "web" ? undefined : "button"}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected ? { selected: true } : undefined}
      delayLongPress={320}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        ...baseStyle,
        pressed && {
          backgroundColor: selected ? theme.tintSoft : theme.backgroundSelected,
          opacity: selected ? 0.9 : 1,
        },
      ]}
    >
      <GlassEffectLayer borderRadius={cardRadius} variant="card" />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollbarTrack: {
    position: "absolute",
    right: 4,
    width: 4,
    borderRadius: Radius.full,
  },
  scrollbarThumb: {
    width: 4,
    borderRadius: Radius.full,
    opacity: 0.55,
  },
  content: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  title: {
    flex: 1,
    fontSize: 25,
    lineHeight: 32,
    fontWeight: 700,
    letterSpacing: -0.5,
  },
  back: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  account: {
    minHeight: 34,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  status: {
    paddingVertical: Spacing.five,
    alignItems: "center",
    gap: Spacing.three,
  },
  centered: {
    textAlign: "center",
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  cardGlass: {
    borderRadius: 22,
  },
  cardShadowLight: {
    shadowColor: "#0F172A",
    shadowOpacity: 0.045,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  // userSelect 는 웹 전용이라 RN ViewStyle 타입에 없어 캐스팅한다.
  noSelect: {
    userSelect: "none",
  } as ViewStyle,
  overlayContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 20,
  },
  overlayInner: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
  },
});
