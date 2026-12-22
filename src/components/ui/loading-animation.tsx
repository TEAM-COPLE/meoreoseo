import { Image } from "expo-image";
import { useEffect, useState, type PropsWithChildren } from "react";
import {
    Animated,
    Easing,
    Platform,
    StyleSheet,
    View,
    type DimensionValue,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/themed-text";
import {
    GlassBackdrop,
    getGlassSurfaceStyle,
} from "@/components/ui/glass-surface";
import { MaxContentWidth, Radius, Spacing } from "@/constants/theme";
import { useResponsive } from "@/hooks/use-responsive";
import { useTheme, useThemeMode } from "@/hooks/use-theme";
import { useWeather, useWeatherCity } from "@/hooks/use-weather";

const USE_NATIVE_DRIVER = Platform.OS !== "web";
const STAGGER_MS = 95;
const ENTER_DURATION_MS = 440;
const SIDEBAR_STORAGE_KEY = "meoreoseo:web-sidebar-collapsed";
const WEB_SIDEBAR_NAV_WIDTHS: readonly DimensionValue[] = [
  "42%",
  "48%",
  "38%",
  "40%",
  "42%",
  "38%",
  "42%",
  "50%",
];

function readInitialWebSidebarCollapsed(): boolean {
  if (Platform.OS !== "web") return false;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

/**
 * 영상 속 카드들이 위에서 아래로 하나씩 부드럽게 나타나는 등장 애니메이션.
 * 웹과 앱(iOS·Android) 모두에서 동일하게 동작한다.
 */
export function StaggeredReveal({
  index = 0,
  style,
  children,
}: PropsWithChildren<{
  index?: number;
  style?: StyleProp<ViewStyle>;
}>) {
  const { isGlass } = useThemeMode();
  const skipWebGlassAnim = Platform.OS === "web" && isGlass;
  const [progress] = useState(
    () => new Animated.Value(skipWebGlassAnim ? 1 : 0),
  );
  const [done, setDone] = useState(skipWebGlassAnim);

  useEffect(() => {
    if (skipWebGlassAnim) return;
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: ENTER_DURATION_MS,
      delay: index * STAGGER_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start(({ finished }) => {
      if (finished) setDone(true);
    });
    return () => anim.stop();
  }, [index, progress, skipWebGlassAnim]);

  // 웹 글래스모피즘에서 transform/opacity 애니메이션 조상은 CSS Backdrop Root 를 만들어
  // 하위 카드의 backdrop-filter 가 이동 거리(22px)만큼 투톤으로 갈라지는 브라우저 버그를 유발한다.
  if (skipWebGlassAnim || done) {
    return style ? <View style={style}>{children}</View> : <>{children}</>;
  }

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [22, 0],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.97, 1],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const sharedShimmerPulse = new Animated.Value(0.38);
let shimmerSubscribers = 0;
let sharedShimmerLoop: Animated.CompositeAnimation | null = null;

function retainShimmerPulse(): () => void {
  shimmerSubscribers += 1;
  if (shimmerSubscribers === 1) {
    sharedShimmerPulse.setValue(0.38);
    sharedShimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sharedShimmerPulse, {
          toValue: 0.9,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(sharedShimmerPulse, {
          toValue: 0.38,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
    );
    sharedShimmerLoop.start();
  }
  return () => {
    shimmerSubscribers = Math.max(0, shimmerSubscribers - 1);
    if (shimmerSubscribers === 0 && sharedShimmerLoop) {
      sharedShimmerLoop.stop();
      sharedShimmerLoop = null;
    }
  };
}

/**
 * DB 데이터를 불러오는 동안 은은하게 맥박치듯 반짝이는 스켈레톤 블록.
 */
export function ShimmerBlock({
  width = "100%",
  height = 14,
  borderRadius = Radius.small,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();

  useEffect(() => retainShimmerPulse(), []);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.backgroundSelected,
          opacity: sharedShimmerPulse,
        },
        style,
      ]}
    />
  );
}

export type SectionSkeletonVariant = "weather" | "list" | "stats";

/**
 * 오늘 화면 각 카드 안에서 DB가 불러와지는 동안 보여줄 스켈레톤 레이아웃.
 */
export function SectionSkeleton({
  variant = "list",
}: {
  variant?: SectionSkeletonVariant;
}) {
  if (variant === "weather") {
    return (
      <View style={styles.sectionSkeleton}>
        <View style={styles.weatherRow}>
          <ShimmerBlock width={48} height={48} borderRadius={Radius.full} />
          <View style={styles.weatherMeta}>
            <ShimmerBlock width="45%" height={22} borderRadius={Radius.small} />
            <ShimmerBlock width="72%" height={13} borderRadius={Radius.small} />
          </View>
        </View>
        <ShimmerBlock width="58%" height={13} borderRadius={Radius.small} />
      </View>
    );
  }

  if (variant === "stats") {
    return (
      <View style={styles.statsRow}>
        {[0, 1, 2].map((col) => (
          <View key={col} style={styles.statCol}>
            <ShimmerBlock width="60%" height={12} />
            <ShimmerBlock width="82%" height={18} />
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.sectionSkeleton}>
      <View style={styles.listRow}>
        <ShimmerBlock width={20} height={20} borderRadius={6} />
        <ShimmerBlock width="68%" height={15} />
      </View>
      <View style={styles.listRow}>
        <ShimmerBlock width={20} height={20} borderRadius={6} />
        <ShimmerBlock width="48%" height={15} />
      </View>
    </View>
  );
}

/**
 * 목록 화면(할 일, 일정, 메모, 습관)에서 DB 로딩 중 보여주는 계단식 스켈레톤 카드 목록.
 */
export function SkeletonList({ count = 4 }: { count?: number }) {
  const theme = useTheme();
  const rows = Array.from({ length: count }, (_, i) => i);

  return (
    <View
      style={styles.listContainer}
      accessibilityLabel="데이터를 불러오는 중"
    >
      {rows.map((i) => (
        <StaggeredReveal key={i} index={i}>
          <View
            style={[
              styles.skeletonCard,
              {
                backgroundColor: theme.backgroundElement,
                borderColor: theme.border,
              },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <ShimmerBlock width={i % 2 === 0 ? "42%" : "34%"} height={16} />
              <ShimmerBlock width={52} height={13} />
            </View>
            <ShimmerBlock width={i % 2 === 0 ? "82%" : "68%"} height={14} />
            {i === 0 ? <ShimmerBlock width="54%" height={14} /> : null}
          </View>
        </StaggeredReveal>
      ))}
    </View>
  );
}

/**
 * 시간표 탭 로딩 중 보여주는 주간 그리드 스켈레톤 애니메이션.
 */
export function TimetableSkeleton() {
  const theme = useTheme();
  const cols = [
    [
      { top: 0, height: 68 },
      { top: 92, height: 52 },
    ],
    [
      { top: 28, height: 80 },
      { top: 140, height: 56 },
    ],
    [
      { top: 0, height: 56 },
      { top: 112, height: 74 },
    ],
    [
      { top: 44, height: 64 },
      { top: 132, height: 52 },
    ],
    [
      { top: 16, height: 76 },
    ],
  ] as const;

  return (
    <View
      style={styles.timetableWrap}
      accessibilityLabel="시간표를 불러오는 중"
    >
      {/* 상단 학기명 · 버튼 줄 */}
      <View style={styles.timetableHeaderRow}>
        <View style={styles.timetableTitleCol}>
          <ShimmerBlock width={128} height={18} borderRadius={6} />
          <ShimmerBlock width={86} height={12} borderRadius={5} />
        </View>
        <View style={styles.timetableActionRow}>
          <ShimmerBlock width={58} height={32} borderRadius={Radius.small + 2} />
          <ShimmerBlock width={32} height={32} borderRadius={Radius.small + 2} />
          <ShimmerBlock width={32} height={32} borderRadius={Radius.small + 2} />
        </View>
      </View>

      {/* 요일 헤더 */}
      <View
        style={[
          styles.timetableDayHeader,
          { borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.timetableTimeGutter} />
        {cols.map((_, idx) => (
          <View key={idx} style={styles.timetableDayCol}>
            <ShimmerBlock width={18} height={12} borderRadius={4} />
          </View>
        ))}
      </View>

      {/* 주간 시간표 그리드 스켈레톤 */}
      <View style={styles.timetableGrid}>
        <View style={styles.timetableTimeCol}>
          {[0, 1, 2, 3, 4].map((row) => (
            <ShimmerBlock key={row} width={16} height={10} borderRadius={3} />
          ))}
        </View>
        {cols.map((blocks, colIdx) => (
          <View
            key={colIdx}
            style={[
              styles.timetableGridCol,
              { borderLeftColor: theme.border },
            ]}
          >
            {blocks.map((block, bIdx) => (
              <StaggeredReveal
                key={bIdx}
                index={colIdx + bIdx}
                style={[styles.timetableBlockWrap, { top: block.top }]}
              >
                <ShimmerBlock
                  width="100%"
                  height={block.height}
                  borderRadius={Radius.small + 2}
                />
              </StaggeredReveal>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * 단일 메모 로딩 중 보여주는 스켈레톤 화면.
 */
export function NoteSkeleton() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.noteRoot,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + Spacing.three,
          paddingBottom: insets.bottom + Spacing.four,
        },
      ]}
      accessibilityLabel="메모를 불러오는 중"
    >
      <View style={styles.noteInner}>
        <StaggeredReveal index={0}>
          <ShimmerBlock width="55%" height={28} borderRadius={Radius.small} />
        </StaggeredReveal>
        <StaggeredReveal index={1}>
          <View style={styles.noteBody}>
            <ShimmerBlock width="92%" height={15} />
            <ShimmerBlock width="84%" height={15} />
            <ShimmerBlock width="76%" height={15} />
            <ShimmerBlock width="60%" height={15} />
          </View>
        </StaggeredReveal>
      </View>
    </View>
  );
}

/**
 * 앱/웹 초기 실행 시 로그인 세션 및 DB 연결을 기다리는 동안 보여주는 전체 로딩 화면.
 * - 데스크톱 웹(폭 960px 이상): 현재 웹 버전의 왼쪽 사이드바 + 6열 Bento 대시보드 그리드 레이아웃.
 * - 좁은 웹(폭 960px 미만): 현재 웹 버전의 상단 네비게이션 바 + 반응형 세로 카드 레이아웃.
 * - 모바일 앱(iOS·Android): 은은한 곡선 배경과 로고, 위에서 아래로 순차 등장하는 카드 애니메이션.
 */
export function AppLoadingScreen({ statusText }: { statusText?: string }) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const responsive = useResponsive();
  const insets = useSafeAreaInsets();
  const [sidebarCollapsed] = useState(readInitialWebSidebarCollapsed);
  const isDark = resolvedScheme === "dark";

  const logoSource = isDark
    ? require("@/assets/images/meoreoseo-white-logo.png")
    : require("@/assets/images/meoreoseo-black-logo.png");
  const arcColor = isDark
    ? "rgba(255, 255, 255, 0.08)"
    : "rgba(17, 17, 20, 0.07)";
  const cardBorder = theme.border;
  const glassCard = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, "card")
    : null;
  const cardSurfaceStyle: StyleProp<ViewStyle> = [
    styles.skeletonCard,
    {
      padding: responsive.cardPadding,
      gap: responsive.cardGap,
    },
    isGlass && styles.skeletonCardGlass,
    glassCard,
    {
      backgroundColor: glassCard?.backgroundColor ?? theme.backgroundElement,
      borderColor: glassCard?.borderColor ?? cardBorder,
    },
  ];

  if (Platform.OS === "web") {
    const headerGlass = isGlass
      ? getGlassSurfaceStyle(resolvedScheme, "header")
      : null;
    const shellSurfaceBg = headerGlass
      ? headerGlass.backgroundColor
      : isDark
        ? "#0A0A0C"
        : theme.backgroundElement;
    const activeBg = isGlass
      ? isDark
        ? "rgba(255, 255, 255, 0.16)"
        : "rgba(15, 23, 42, 0.09)"
      : isDark
        ? "#1E1E24"
        : "#EDEEF2";
    const activeBorder = isGlass
      ? isDark
        ? "rgba(255, 255, 255, 0.28)"
        : "rgba(15, 23, 42, 0.14)"
      : isDark
        ? "#2C2C34"
        : "#DCDDE5";
    const cmdSurfaceBg = isGlass
      ? theme.backgroundElement
      : isDark
        ? "#141418"
        : theme.backgroundSelected;

    if (responsive.isDesktopWeb) {
      const spanCell = (
        colSpan: number,
        rowSpan: number,
        stretch = false,
      ): ViewStyle =>
        ({
          gridColumn: `span ${colSpan} / span ${colSpan}`,
          gridRow: `span ${rowSpan} / span ${rowSpan}`,
          alignSelf: stretch ? "stretch" : "start",
        }) as unknown as ViewStyle;

      return (
        <View
          style={[
            styles.appRoot,
            styles.webDesktopRoot,
            { backgroundColor: theme.background },
          ]}
          accessibilityLabel={statusText ?? "앱을 불러오는 중"}
        >
          <GlassBackdrop />
          <View pointerEvents="none" style={styles.backdrop}>
            <View style={[styles.arcTop, { borderColor: arcColor }]} />
            <View style={[styles.arcBottom, { borderColor: arcColor }]} />
          </View>

          {/* 왼쪽 데스크톱 사이드바 스켈레톤 (WebShell 과 동일한 폭·여백) */}
          <View
            style={[
              styles.webSidebar,
              {
                width: sidebarCollapsed ? 68 : responsive.sidebarWidth,
                backgroundColor: shellSurfaceBg,
                borderRightColor: theme.border,
              },
              headerGlass,
            ]}
          >
            <View style={styles.webSidebarHeader}>
              <View style={styles.webLogoSlot}>
                <Image
                  source={logoSource}
                  style={styles.webLogo}
                  contentFit="contain"
                />
              </View>
              {!sidebarCollapsed ? (
                <ThemedText
                  type="default"
                  style={styles.webBrandTitle}
                  numberOfLines={1}
                >
                  멀어서
                </ThemedText>
              ) : null}
            </View>

            <View
              style={[
                styles.webSidebarCmd,
                isGlass && getGlassSurfaceStyle(resolvedScheme, "pill"),
                {
                  backgroundColor: cmdSurfaceBg,
                  borderColor: theme.border,
                },
              ]}
            >
              <View style={styles.webIconSlot}>
                <ShimmerBlock
                  width={15}
                  height={15}
                  borderRadius={Radius.full}
                />
              </View>
              {!sidebarCollapsed ? (
                <View style={styles.webCmdLabelRow}>
                  <ShimmerBlock width="58%" height={12} />
                  <ShimmerBlock width={24} height={14} borderRadius={4} />
                </View>
              ) : null}
            </View>

            <View style={styles.webSidebarNavList}>
              {WEB_SIDEBAR_NAV_WIDTHS.map((labelWidth, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.webSidebarItem,
                    idx === 0
                      ? {
                          backgroundColor: activeBg,
                          borderColor: activeBorder,
                          borderWidth: 1,
                        }
                      : {
                          borderColor: "transparent",
                          borderWidth: 1,
                        },
                  ]}
                >
                  <View style={styles.webIconSlot}>
                    <ShimmerBlock width={17} height={17} borderRadius={5} />
                  </View>
                  {!sidebarCollapsed ? (
                    <View style={styles.webSidebarLabelWrap}>
                      <ShimmerBlock width={labelWidth} height={13} />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>

            <View style={styles.webSidebarSpacer} />

            <View
              style={[
                styles.webSidebarFooter,
                { borderTopColor: theme.border },
              ]}
            >
              {[0, 1].map((idx) => (
                <View key={idx} style={styles.webSidebarItem}>
                  <View style={styles.webIconSlot}>
                    <ShimmerBlock width={16} height={16} borderRadius={5} />
                  </View>
                  {!sidebarCollapsed ? (
                    <View style={styles.webSidebarLabelWrap}>
                      <ShimmerBlock
                        width={idx === 0 ? "58%" : "34%"}
                        height={13}
                      />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </View>

          {/* 오른쪽 오늘 대시보드 6열 Bento 그리드 스켈레톤 */}
          <View style={styles.webMainSlot}>
            <View
              style={[
                styles.webMainContent,
                {
                  maxWidth: responsive.wideMaxWidth,
                  paddingHorizontal: responsive.pagePaddingH,
                  paddingTop: responsive.pagePaddingTop,
                  gap: responsive.sectionGap,
                },
              ]}
            >
              <StaggeredReveal index={0}>
                <View style={styles.webPageHeader}>
                  <ShimmerBlock
                    width={64}
                    height={responsive.titleLineHeight - 2}
                    borderRadius={Radius.small}
                  />
                  <ShimmerBlock
                    width={54}
                    height={32}
                    borderRadius={Radius.full}
                  />
                </View>
              </StaggeredReveal>

              {statusText ? (
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  style={styles.statusLabel}
                >
                  {statusText}
                </ThemedText>
              ) : (
                <StaggeredReveal index={0}>
                  <View style={styles.metaPlaceholderRow}>
                    <ShimmerBlock
                      width={168}
                      height={16}
                      borderRadius={Radius.small}
                    />
                    <View style={styles.tabPills}>
                      <ShimmerBlock
                        width={64}
                        height={28}
                        borderRadius={Radius.full}
                      />
                      <ShimmerBlock
                        width={58}
                        height={28}
                        borderRadius={Radius.full}
                      />
                    </View>
                  </View>
                </StaggeredReveal>
              )}

              {/* DEFAULT_WEB_GRID: 좌측(할 일·일정·하루 루틴 4×1) + 우측(날씨 2×3) · 하단(공부 3×1 + 습관 3×1) */}
              <View style={styles.webBentoGrid}>
                <StaggeredReveal index={1} style={spanCell(4, 1)}>
                  <View style={cardSurfaceStyle}>
                    <View style={styles.cardHeaderRow}>
                      <ShimmerBlock width="22%" height={16} />
                      <ShimmerBlock width={54} height={13} />
                    </View>
                    <SectionSkeleton variant="list" />
                  </View>
                </StaggeredReveal>

                <StaggeredReveal index={2} style={spanCell(2, 3, true)}>
                  <View style={[cardSurfaceStyle, styles.webTallCard]}>
                    <View style={styles.cardHeaderRow}>
                      <ShimmerBlock width="38%" height={16} />
                      <ShimmerBlock width={52} height={13} />
                    </View>
                    <SectionSkeleton variant="weather" />
                    <View style={styles.webWeatherExtra}>
                      <View
                        style={[
                          styles.webWeatherDivider,
                          { backgroundColor: theme.border },
                        ]}
                      />
                      <View style={styles.webWeatherRow}>
                        <ShimmerBlock width="36%" height={13} />
                        <ShimmerBlock width="28%" height={13} />
                      </View>
                      <View style={styles.webWeatherRow}>
                        <ShimmerBlock width="42%" height={13} />
                        <ShimmerBlock width="24%" height={13} />
                      </View>
                      <View style={styles.webWeatherPills}>
                        <ShimmerBlock
                          width="30%"
                          height={44}
                          borderRadius={Radius.medium}
                        />
                        <ShimmerBlock
                          width="30%"
                          height={44}
                          borderRadius={Radius.medium}
                        />
                        <ShimmerBlock
                          width="30%"
                          height={44}
                          borderRadius={Radius.medium}
                        />
                      </View>
                    </View>
                  </View>
                </StaggeredReveal>

                <StaggeredReveal index={3} style={spanCell(4, 1)}>
                  <View style={cardSurfaceStyle}>
                    <View style={styles.cardHeaderRow}>
                      <ShimmerBlock width="18%" height={16} />
                      <ShimmerBlock width={54} height={13} />
                    </View>
                    <SectionSkeleton variant="list" />
                  </View>
                </StaggeredReveal>

                <StaggeredReveal index={4} style={spanCell(4, 1)}>
                  <View style={cardSurfaceStyle}>
                    <View style={styles.cardHeaderRow}>
                      <ShimmerBlock width="24%" height={16} />
                      <ShimmerBlock width={54} height={13} />
                    </View>
                    <ShimmerBlock width="58%" height={14} />
                    <ShimmerBlock width="42%" height={13} />
                  </View>
                </StaggeredReveal>

                <StaggeredReveal index={5} style={spanCell(3, 1)}>
                  <View style={cardSurfaceStyle}>
                    <View style={styles.cardHeaderRow}>
                      <ShimmerBlock width="30%" height={16} />
                      <ShimmerBlock width={54} height={13} />
                    </View>
                    <SectionSkeleton variant="stats" />
                  </View>
                </StaggeredReveal>

                <StaggeredReveal index={6} style={spanCell(3, 1)}>
                  <View style={cardSurfaceStyle}>
                    <View style={styles.cardHeaderRow}>
                      <ShimmerBlock width="22%" height={16} />
                      <ShimmerBlock width={54} height={13} />
                    </View>
                    <SectionSkeleton variant="list" />
                  </View>
                </StaggeredReveal>
              </View>
            </View>
          </View>
        </View>
      );
    }

    // 좁은 웹(모바일·태블릿 브라우저): WebShell 상단 바 + 반응형 세로 카드
    return (
      <View
        style={[styles.appRoot, { backgroundColor: theme.background }]}
        accessibilityLabel={statusText ?? "앱을 불러오는 중"}
      >
        <GlassBackdrop />
        <View pointerEvents="none" style={styles.backdrop}>
          <View style={[styles.arcTop, { borderColor: arcColor }]} />
          <View style={[styles.arcBottom, { borderColor: arcColor }]} />
        </View>

        <View
          style={[
            styles.webTopBar,
            headerGlass,
            {
              backgroundColor: shellSurfaceBg,
              borderBottomColor: theme.border,
            },
          ]}
        >
          <View style={[styles.webTopBarInner, { maxWidth: MaxContentWidth }]}>
            <View style={styles.webTopBarBrand}>
              <Image
                source={logoSource}
                style={styles.webLogo}
                contentFit="contain"
              />
            </View>
            <ShimmerBlock width={92} height={34} borderRadius={Radius.full} />
            <View style={styles.tabPills}>
              <ShimmerBlock width={50} height={34} borderRadius={Radius.full} />
              <ShimmerBlock width={50} height={34} borderRadius={Radius.full} />
              <ShimmerBlock width={50} height={34} borderRadius={Radius.full} />
            </View>
          </View>
        </View>

        <View
          style={[
            styles.webMainContent,
            {
              maxWidth: responsive.maxWidth,
              paddingHorizontal: responsive.pagePaddingH,
              paddingTop: responsive.pagePaddingTop,
              gap: responsive.sectionGap,
            },
          ]}
        >
          <StaggeredReveal index={0}>
            <View style={styles.webPageHeader}>
              <ShimmerBlock
                width={64}
                height={responsive.titleLineHeight - 2}
                borderRadius={Radius.small}
              />
              <View style={styles.tabPills}>
                <ShimmerBlock
                  width={32}
                  height={32}
                  borderRadius={Radius.full}
                />
                <ShimmerBlock
                  width={32}
                  height={32}
                  borderRadius={Radius.full}
                />
                <ShimmerBlock
                  width={52}
                  height={32}
                  borderRadius={Radius.full}
                />
                <ShimmerBlock
                  width={58}
                  height={32}
                  borderRadius={Radius.full}
                />
              </View>
            </View>
          </StaggeredReveal>

          {statusText ? (
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.statusLabel}
            >
              {statusText}
            </ThemedText>
          ) : (
            <StaggeredReveal index={0}>
              <View style={styles.metaPlaceholderRow}>
                <ShimmerBlock
                  width="38%"
                  height={16}
                  borderRadius={Radius.small}
                />
                <View style={styles.tabPills}>
                  <ShimmerBlock
                    width={60}
                    height={26}
                    borderRadius={Radius.full}
                  />
                  <ShimmerBlock
                    width={56}
                    height={26}
                    borderRadius={Radius.full}
                  />
                </View>
              </View>
            </StaggeredReveal>
          )}

          <StaggeredReveal index={1}>
            <View style={cardSurfaceStyle}>
              <View style={styles.cardHeaderRow}>
                <ShimmerBlock width="34%" height={16} />
                <ShimmerBlock width={54} height={13} />
              </View>
              <SectionSkeleton variant="weather" />
            </View>
          </StaggeredReveal>

          <StaggeredReveal index={2}>
            <View style={cardSurfaceStyle}>
              <View style={styles.cardHeaderRow}>
                <ShimmerBlock width="22%" height={16} />
                <ShimmerBlock width={54} height={13} />
              </View>
              <SectionSkeleton variant="list" />
            </View>
          </StaggeredReveal>

          <StaggeredReveal index={3}>
            <View style={cardSurfaceStyle}>
              <View style={styles.cardHeaderRow}>
                <ShimmerBlock width="20%" height={16} />
                <ShimmerBlock width={54} height={13} />
              </View>
              <ShimmerBlock width="52%" height={14} />
            </View>
          </StaggeredReveal>

          <StaggeredReveal index={4}>
            <View style={cardSurfaceStyle}>
              <View style={styles.cardHeaderRow}>
                <ShimmerBlock width="28%" height={16} />
                <ShimmerBlock width={54} height={13} />
              </View>
              <SectionSkeleton variant="stats" />
            </View>
          </StaggeredReveal>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.appRoot, { backgroundColor: theme.background }]}
      accessibilityLabel={statusText ?? "앱을 불러오는 중"}
    >
      <GlassBackdrop />
      {/* 영상의 은은한 곡선 글래스 배경 */}
      <View pointerEvents="none" style={styles.backdrop}>
        <View style={[styles.arcTop, { borderColor: arcColor }]} />
        <View style={[styles.arcBottom, { borderColor: arcColor }]} />
      </View>

      <View
        style={[
          styles.appContent,
          {
            paddingTop: insets.top + Spacing.three,
            paddingBottom: insets.bottom + Spacing.four,
          },
        ]}
      >
        {/* 상단 브랜드 로고 + 탭 플레이스홀더 */}
        <StaggeredReveal index={0}>
          <View style={styles.brandBar}>
            <Image
              source={logoSource}
              style={styles.logo}
              contentFit="contain"
            />
            <View style={styles.tabPills}>
              <ShimmerBlock width={46} height={26} borderRadius={Radius.full} />
              <ShimmerBlock width={46} height={26} borderRadius={Radius.full} />
              <ShimmerBlock width={46} height={26} borderRadius={Radius.full} />
            </View>
          </View>
        </StaggeredReveal>

        {statusText ? (
          <ThemedText
            type="small"
            themeColor="textSecondary"
            style={styles.statusLabel}
          >
            {statusText}
          </ThemedText>
        ) : (
          <StaggeredReveal index={0}>
            <View style={styles.metaPlaceholderRow}>
              <ShimmerBlock
                width="38%"
                height={16}
                borderRadius={Radius.small}
              />
              <View style={styles.tabPills}>
                <ShimmerBlock
                  width={54}
                  height={24}
                  borderRadius={Radius.full}
                />
                <ShimmerBlock
                  width={50}
                  height={24}
                  borderRadius={Radius.full}
                />
              </View>
            </View>
          </StaggeredReveal>
        )}

        {/* 영상처럼 1번~5번 카드가 위에서 아래로 순차 등장 */}
        <StaggeredReveal index={1}>
          <View style={cardSurfaceStyle}>
            <View style={styles.cardHeaderRow}>
              <ShimmerBlock width="34%" height={16} />
              <ShimmerBlock width={54} height={13} />
            </View>
            <SectionSkeleton variant="weather" />
          </View>
        </StaggeredReveal>

        <StaggeredReveal index={2}>
          <View style={cardSurfaceStyle}>
            <View style={styles.cardHeaderRow}>
              <ShimmerBlock width="22%" height={16} />
              <ShimmerBlock width={54} height={13} />
            </View>
            <SectionSkeleton variant="list" />
          </View>
        </StaggeredReveal>

        <StaggeredReveal index={3}>
          <View style={cardSurfaceStyle}>
            <View style={styles.cardHeaderRow}>
              <ShimmerBlock width="20%" height={16} />
              <ShimmerBlock width={54} height={13} />
            </View>
            <ShimmerBlock width="52%" height={14} />
          </View>
        </StaggeredReveal>

        <StaggeredReveal index={4}>
          <View style={cardSurfaceStyle}>
            <View style={styles.cardHeaderRow}>
              <ShimmerBlock width="28%" height={16} />
              <ShimmerBlock width={54} height={13} />
            </View>
            <SectionSkeleton variant="stats" />
          </View>
        </StaggeredReveal>
      </View>
    </View>
  );
}

/**
 * 앱/웹 최초 실행 시 로그인 확인 및 기상청 날씨 불러오기가 끝날 때까지
 * AppLoadingScreen 을 오버레이로 유지한 뒤 부드럽게 페이드아웃한다.
 * (오프라인 상태이거나 응답이 지연되면 최대 8초 뒤 자동으로 해제된다.)
 */
export function InitialDbLoadingOverlay({
  authLoading,
  signedIn,
}: {
  authLoading: boolean;
  signedIn: boolean;
}) {
  const [unmounted, setUnmounted] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));

  const waitWeather = !authLoading && signedIn && !unmounted;
  const city = useWeatherCity(waitWeather);
  const weather = useWeather(city.data, waitWeather);
  const weatherDone = !signedIn || (!city.isPending && !weather.isPending);
  const readyToFade = !authLoading && (weatherDone || timedOut);

  useEffect(() => {
    if (!waitWeather || weatherDone) return;
    const timer = setTimeout(() => setTimedOut(true), 8_000);
    return () => clearTimeout(timer);
  }, [waitWeather, weatherDone]);

  useEffect(() => {
    if (!readyToFade) return;
    const anim = Animated.timing(fade, {
      toValue: 0,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    anim.start(({ finished }) => {
      if (finished) setUnmounted(true);
    });
    return () => anim.stop();
  }, [readyToFade, fade]);

  if (unmounted) return null;

  return (
    <Animated.View
      pointerEvents={readyToFade ? "none" : "auto"}
      style={[styles.overlayRoot, { opacity: fade }]}
    >
      <AppLoadingScreen />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sectionSkeleton: {
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  weatherRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  weatherMeta: {
    flex: 1,
    gap: Spacing.two,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    minHeight: 28,
  },
  statsRow: {
    flexDirection: "row",
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  statCol: {
    flex: 1,
    gap: Spacing.one + 2,
  },
  listContainer: {
    gap: Spacing.three,
  },
  skeletonCard: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  skeletonCardGlass: {
    borderRadius: 22,
    borderWidth: 1,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  noteRoot: {
    flex: 1,
  },
  noteInner: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    gap: Spacing.four,
  },
  noteBody: {
    gap: Spacing.two + 2,
  },
  appRoot: {
    flex: 1,
    overflow: "hidden",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
  arcTop: {
    position: "absolute",
    width: 520,
    height: 520,
    borderRadius: 999,
    borderWidth: 1.5,
    top: -120,
    right: -180,
  },
  arcBottom: {
    position: "absolute",
    width: 560,
    height: 560,
    borderRadius: 999,
    borderWidth: 1.5,
    bottom: -220,
    left: -160,
  },
  appContent: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
  },
  brandBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.one,
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: Radius.small,
  },
  tabPills: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  metaPlaceholderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  statusLabel: {
    textAlign: "center",
  },
  overlayRoot: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
  },
  // ── Web Desktop & Narrow Shell Skeleton ──
  webDesktopRoot: {
    flexDirection: "row",
  },
  webSidebar: {
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.three,
    paddingHorizontal: 12,
    gap: Spacing.three,
    overflow: "hidden",
    flexShrink: 0,
  },
  webSidebarHeader: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
  },
  webLogoSlot: {
    width: 44,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  webLogo: {
    width: 32,
    height: 32,
    borderRadius: Radius.small,
    flexShrink: 0,
  },
  webBrandTitle: {
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  webSidebarCmd: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    height: 38,
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: "hidden",
  },
  webIconSlot: {
    width: 42,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  webCmdLabelRow: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  webSidebarNavList: {
    width: "100%",
    gap: 3,
  },
  webSidebarItem: {
    width: "100%",
    minHeight: 38,
    borderRadius: Radius.medium,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  webSidebarLabelWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
  },
  webSidebarSpacer: {
    flex: 1,
  },
  webSidebarFooter: {
    width: "100%",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two + 2,
    gap: 3,
  },
  webMainSlot: {
    flex: 1,
    minWidth: 0,
  },
  webMainContent: {
    width: "100%",
    alignSelf: "center",
    paddingBottom: Spacing.four,
  },
  webPageHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  webBentoGrid: {
    ...(Platform.OS === "web"
      ? ({
          display: "grid",
          gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
          gridAutoRows: "auto",
          gridAutoFlow: "dense",
          alignItems: "start",
          gap: Spacing.three,
        } as unknown as ViewStyle)
      : { gap: Spacing.three }),
  },
  webTallCard: {
    flex: 1,
    height: "100%",
  },
  webWeatherExtra: {
    marginTop: Spacing.two,
    gap: Spacing.three,
  },
  webWeatherDivider: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.25,
  },
  webWeatherRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  webWeatherPills: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.two,
    marginTop: Spacing.one,
  },
  webTopBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
    alignItems: "center",
  },
  webTopBarInner: {
    width: "100%",
    paddingHorizontal: Spacing.three,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: Spacing.three,
    rowGap: Spacing.one,
  },
  webTopBarBrand: {
    marginRight: "auto",
  },
  timetableWrap: {
    gap: Spacing.three,
  },
  timetableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  timetableTitleCol: {
    gap: 6,
  },
  timetableActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timetableDayHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  timetableTimeGutter: {
    width: 26,
  },
  timetableDayCol: {
    flex: 1,
    alignItems: "center",
  },
  timetableGrid: {
    flexDirection: "row",
    height: 224,
  },
  timetableTimeCol: {
    width: 26,
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  timetableGridCol: {
    flex: 1,
    position: "relative",
    borderLeftWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 3,
  },
  timetableBlockWrap: {
    position: "absolute",
    left: 3,
    right: 3,
  },
});
