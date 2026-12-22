import { requireOptionalNativeModule } from "expo";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import {
    createContext,
    useContext,
    type ComponentRef,
    type PropsWithChildren,
    type Ref,
    type RefObject,
} from "react";
import {
    Platform,
    StyleSheet,
    useWindowDimensions,
    View,
    type ViewProps,
    type ViewStyle,
} from "react-native";

import { Colors } from "@/constants/theme";
import { useThemeMode, type ResolvedColorScheme } from "@/hooks/use-theme";

export type GlassVariant =
  | "card"
  | "elevated"
  | "dock"
  | "header"
  | "modal"
  | "pill"
  | "input";
export type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

type ExpoBlurModule = typeof import("expo-blur");

const NATIVE_BLUR: ExpoBlurModule | null =
  Platform.OS !== "web"
    ? (() => {
        try {
          if (!requireOptionalNativeModule("ExpoBlur")) return null;
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          return require("expo-blur") as ExpoBlurModule;
        } catch {
          return null;
        }
      })()
    : null;

const NATIVE_LIQUID_GLASS =
  Platform.OS === "ios" &&
  (() => {
    try {
      return isLiquidGlassAvailable();
    } catch {
      return false;
    }
  })();

const BlurTargetContext = createContext<BlurTargetRef | null>(null);
const SharedGlassBackdropContext = createContext(false);

/**
 * 상위 탭 컨테이너가 공용 GlassBackdrop 을 이미 깔아둔 경우,
 * 하위 Screen 이 배경을 중복 렌더링하지 않고 투명하게 얹혀 스와이프·탭 전환 시
 * 배경이 끊기지 않고 매끄럽게 이어지도록 알린다.
 */
export function SharedGlassBackdropProvider({ children }: PropsWithChildren) {
  return (
    <SharedGlassBackdropContext.Provider value={true}>
      {children}
    </SharedGlassBackdropContext.Provider>
  );
}

export function useHasSharedGlassBackdrop(): boolean {
  return useContext(SharedGlassBackdropContext);
}

/**
 * Android 의 BlurView 가 뒤쪽 콘텐츠를 실시간으로 블러 처리할 수 있도록
 * 가까운 BlurTargetView ref 를 하위 팝업·오버레이에 전달한다.
 */
export function BlurTargetProvider({
  targetRef,
  children,
}: PropsWithChildren<{ targetRef: BlurTargetRef }>) {
  return (
    <BlurTargetContext.Provider value={targetRef}>
      {children}
    </BlurTargetContext.Provider>
  );
}

export function useBlurTarget(): BlurTargetRef | null {
  return useContext(BlurTargetContext);
}

/**
 * 네이티브 바이너리에 ExpoBlur 가 포함된 Android 에서 BlurTargetView 를 렌더링하고,
 * 그 외(구버전 개발 빌드·iOS·웹)에서는 일반 View 로 안전하게 폴백해 크래시를 방지한다.
 */
export function SafeBlurTargetView({
  ref,
  ...props
}: ViewProps & { ref?: Ref<ComponentRef<typeof View>> }) {
  if (Platform.OS === "android" && NATIVE_BLUR) {
    const Target = NATIVE_BLUR.BlurTargetView;
    return <Target ref={ref} {...props} />;
  }
  return <View ref={ref} {...props} />;
}

const BACKDROP_GRADIENT: Record<ResolvedColorScheme, string> = {
  dark: "linear-gradient(150deg, #09090B 0%, #111114 48%, #09090B 100%)",
  light: "linear-gradient(150deg, #E4E4E7 0%, #F4F4F5 50%, #E4E4E7 100%)",
};

const ORB_GRADIENTS: Record<
  ResolvedColorScheme,
  { primary: string; secondary: string; tertiary: string; accent: string }
> = {
  dark: {
    primary:
      "radial-gradient(circle, rgba(255, 255, 255, 0.16) 0%, rgba(212, 212, 222, 0.07) 44%, rgba(212, 212, 222, 0) 72%)",
    secondary:
      "radial-gradient(circle, rgba(180, 184, 198, 0.14) 0%, rgba(140, 144, 160, 0.05) 45%, rgba(140, 144, 160, 0) 72%)",
    tertiary:
      "radial-gradient(circle, rgba(228, 228, 236, 0.12) 0%, rgba(161, 161, 175, 0.04) 46%, rgba(161, 161, 175, 0) 72%)",
    accent:
      "radial-gradient(circle, rgba(255, 255, 255, 0.11) 0%, rgba(255, 255, 255, 0.03) 44%, rgba(255, 255, 255, 0) 70%)",
  },
  light: {
    primary:
      "radial-gradient(circle, rgba(255, 255, 255, 0.94) 0%, rgba(255, 255, 255, 0.42) 44%, rgba(255, 255, 255, 0) 72%)",
    secondary:
      "radial-gradient(circle, rgba(148, 163, 184, 0.34) 0%, rgba(176, 190, 210, 0.14) 45%, rgba(176, 190, 210, 0) 72%)",
    tertiary:
      "radial-gradient(circle, rgba(165, 178, 200, 0.32) 0%, rgba(190, 201, 218, 0.12) 46%, rgba(190, 201, 218, 0) 72%)",
    accent:
      "radial-gradient(circle, rgba(248, 250, 252, 0.84) 0%, rgba(241, 245, 249, 0.30) 46%, rgba(241, 245, 249, 0) 72%)",
  },
};

/**
 * 글래스모피즘 테마가 켜졌을 때 화면 가장 뒤에 깔리는 다크·라이트 모드 연동 블러 그라데이션 배경.
 * 반투명 프로스티드 카드와 플로팅 바가 유리처럼 돋보이도록 부드러운 빛 번짐을 만든다.
 */
export function GlassBackdrop({
  schemeOverride,
}: {
  schemeOverride?: ResolvedColorScheme;
}) {
  const { resolvedScheme, isGlass } = useThemeMode();
  const { width } = useWindowDimensions();
  const scheme = schemeOverride ?? resolvedScheme;
  if (!schemeOverride && !isGlass) return null;

  const orbs = ORB_GRADIENTS[scheme];
  const isWideWeb = Platform.OS === "web" && width >= 960;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.backdropRoot,
        { backgroundImage: BACKDROP_GRADIENT[scheme] },
      ]}
    >
      <View
        style={[
          styles.orb,
          isWideWeb ? styles.orbTopRightWeb : styles.orbTopRight,
          { backgroundImage: orbs.primary },
        ]}
      />
      <View
        style={[
          styles.orb,
          isWideWeb ? styles.orbTopLeftWeb : styles.orbTopLeft,
          { backgroundImage: orbs.accent },
        ]}
      />
      <View
        style={[
          styles.orb,
          isWideWeb ? styles.orbMidRightWeb : styles.orbMidRight,
          { backgroundImage: orbs.secondary },
        ]}
      />
      <View
        style={[
          styles.orb,
          isWideWeb ? styles.orbBottomLeftWeb : styles.orbBottomLeft,
          { backgroundImage: orbs.tertiary },
        ]}
      />
      {isWideWeb ? (
        <View
          style={[
            styles.orb,
            styles.orbCenterWeb,
            { backgroundImage: orbs.primary },
          ]}
        />
      ) : null}
    </View>
  );
}

/**
 * 글래스모피즘 테마에서 카드·독 뒤에 실제 블러/유리 재질을 깔아준다.
 * - iOS 26+ (Liquid Glass): 네이티브 GlassView
 * - iOS (< 26) 및 Android (blurTarget 전달 시): expo-blur BlurView 로 뒤쪽 콘텐츠를 실시간 블러 처리
 * - 웹: null 반환 (getGlassSurfaceStyle 의 CSS backdrop-filter 사용)
 */
export function GlassEffectLayer({
  borderRadius = 16,
  variant = "card",
  blurTarget,
}: {
  borderRadius?: number;
  variant?: GlassVariant;
  blurTarget?: BlurTargetRef;
}) {
  const { isGlass, resolvedScheme } = useThemeMode();
  if (!isGlass || Platform.OS === "web" || variant === "modal") return null;

  if (NATIVE_LIQUID_GLASS) {
    const isDock = variant === "dock";
    const tintColor =
      resolvedScheme === "dark"
        ? isDock
          ? "rgba(14, 14, 18, 0.82)"
          : "rgba(24, 24, 27, 0.36)"
        : isDock
          ? "rgba(252, 252, 254, 0.86)"
          : "rgba(255, 255, 255, 0.52)";

    return (
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius, overflow: "hidden" }]}
      >
        <GlassView
          pointerEvents="none"
          glassEffectStyle={
            variant === "pill" || variant === "input" ? "clear" : "regular"
          }
          colorScheme={resolvedScheme}
          tintColor={tintColor}
          style={[StyleSheet.absoluteFill, { borderRadius }]}
        />
        {isDock ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                backgroundColor:
                  resolvedScheme === "dark"
                    ? "rgba(14, 14, 18, 0.72)"
                    : "rgba(252, 252, 254, 0.78)",
              },
            ]}
          />
        ) : null}
      </View>
    );
  }

  // 네이티브 바이너리에 ExpoBlur 가 없으면(리빌드 전) 안전하게 반투명 베일만 사용한다.
  if (!NATIVE_BLUR) return null;

  // Android 는 명시적으로 형제 blurTarget 이 전달된 경우(예: 하단 독)에만 실시간 블러를 적용한다.
  // 컨텍스트(BlurTargetProvider)의 상위 타깃을 상속하면 자기 자신을 포함하는 조상을 블러해 무한 재귀 크래시가 난다.
  if (Platform.OS === "android" && !blurTarget) return null;

  const NativeBlurView = NATIVE_BLUR.BlurView;
  const isDock = variant === "dock";
  const isDockOrElevated = isDock || variant === "elevated";
  const veilColor =
    resolvedScheme === "dark"
      ? isDock
        ? "rgba(14, 14, 18, 0.84)"
        : isDockOrElevated
          ? "rgba(18, 18, 22, 0.72)"
          : "rgba(24, 24, 27, 0.44)"
      : isDock
        ? "rgba(252, 252, 254, 0.88)"
        : isDockOrElevated
          ? "rgba(255, 255, 255, 0.78)"
          : "rgba(255, 255, 255, 0.54)";

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { borderRadius, overflow: "hidden" }]}
    >
      <NativeBlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        blurReductionFactor={isDockOrElevated ? 2 : 3}
        intensity={
          Platform.OS === "ios"
            ? isDock
              ? 86
              : isDockOrElevated
                ? 76
                : 45
            : isDock
              ? 82
              : isDockOrElevated
                ? 70
                : 40
        }
        tint={
          Platform.OS === "ios"
            ? resolvedScheme === "dark"
              ? "systemChromeMaterialDark"
              : "systemChromeMaterialLight"
            : resolvedScheme === "dark"
              ? "dark"
              : "light"
        }
        style={StyleSheet.absoluteFill}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: veilColor }]} />
    </View>
  );
}

/**
 * 팝업·모달의 어두운 배경 위에 실시간 블러 효과를 입힌다.
 * - 웹: CSS backdrop-filter: blur(...)
 * - iOS: 네이티브 BlurView
 * - Android: BlurTargetContext(또는 blurTarget)와 연결된 실시간 BlurView
 */
export function GlassModalBackdrop({
  blurTarget,
  intensity,
}: {
  blurTarget?: BlurTargetRef;
  intensity?: number;
}) {
  const { resolvedScheme } = useThemeMode();
  const contextTarget = useBlurTarget();
  const resolvedTarget = blurTarget ?? contextTarget ?? undefined;

  if (Platform.OS === "web") {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor:
              resolvedScheme === "dark"
                ? "transparent"
                : "rgba(248, 250, 252, 0.16)",
            backdropFilter: "blur(26px) saturate(135%)",
            WebkitBackdropFilter: "blur(26px) saturate(135%)",
          } as ViewStyle,
        ]}
      />
    );
  }

  if (!NATIVE_BLUR || (Platform.OS === "android" && !resolvedTarget)) {
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor:
              resolvedScheme === "dark"
                ? "rgba(4, 4, 6, 0.72)"
                : "rgba(241, 245, 249, 0.52)",
          },
        ]}
      />
    );
  }

  const NativeBlurView = NATIVE_BLUR.BlurView;
  return (
    <NativeBlurView
      pointerEvents="none"
      blurTarget={resolvedTarget}
      blurMethod="dimezisBlurViewSdk31Plus"
      blurReductionFactor={2}
      intensity={intensity ?? (Platform.OS === "ios" ? 74 : 78)}
      tint={resolvedScheme === "dark" ? "dark" : "light"}
      style={StyleSheet.absoluteFill}
    />
  );
}

/**
 * 팝업/모달 뒤 배경(scrim) 색상.
 * 다크 모드는 기존 깊이를 유지하고, 라이트 모드에서는 답답한 검정 대신 산뜻한 반투명 딤을 쓴다.
 */
export function getModalBackdropColor(
  scheme: ResolvedColorScheme,
  _isGlass: boolean,
  darkAlpha = 0.62,
): string {
  if (scheme === "dark") {
    return `rgba(0, 0, 0, ${darkAlpha})`;
  }
  return "rgba(15, 23, 42, 0.20)";
}

/**
 * 글래스모피즘 테마 활성화 시 카드·모달·독·헤더·칩에 공통 적용하는 유리 표면 스타일.
 * 웹에서는 CSS backdrop-filter 와 상단 하이라이트를, 네이티브에서는 반투명 색·테두리·그림자를 쓴다.
 */
export function getGlassSurfaceStyle(
  scheme: ResolvedColorScheme,
  variant: GlassVariant = "card",
): ViewStyle {
  const isDark = scheme === "dark";

  // 팝업/모달 본체는 글래스모피즘 모드에서도 기본 모드와 동일한 단색으로 유지해 가독성을 확보한다.
  if (variant === "modal") {
    const solid = Colors[scheme];
    return {
      backgroundColor: solid.backgroundElement,
      borderColor: solid.border,
      shadowColor: isDark ? "#000000" : "#09090B",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.34 : 0.12,
      shadowRadius: 24,
      elevation: 12,
    };
  }

  const surfaceByVariant: Record<
    GlassVariant,
    { bg: string; border: string; blur: number; saturate: number }
  > = {
    card: isDark
      ? {
          bg: "rgba(24, 24, 27, 0.55)",
          border: "rgba(255, 255, 255, 0.14)",
          blur: 16,
          saturate: 130,
        }
      : {
          bg: "rgba(255, 255, 255, 0.65)",
          border: "rgba(9, 9, 11, 0.08)",
          blur: 16,
          saturate: 140,
        },
    elevated: isDark
      ? {
          bg: "rgba(24, 24, 27, 0.72)",
          border: "rgba(255, 255, 255, 0.16)",
          blur: 20,
          saturate: 135,
        }
      : {
          bg: "rgba(255, 255, 255, 0.78)",
          border: "rgba(9, 9, 11, 0.10)",
          blur: 20,
          saturate: 145,
        },
    dock: isDark
      ? {
          bg:
            Platform.OS === "web"
              ? "rgba(18, 18, 22, 0.78)"
              : "rgba(14, 14, 18, 0.90)",
          border: "rgba(255, 255, 255, 0.16)",
          blur: 20,
          saturate: 135,
        }
      : {
          bg:
            Platform.OS === "web"
              ? "rgba(255, 255, 255, 0.82)"
              : "rgba(252, 252, 254, 0.93)",
          border: "rgba(9, 9, 11, 0.10)",
          blur: 20,
          saturate: 145,
        },
    header: isDark
      ? {
          bg: "rgba(15, 15, 18, 0.62)",
          border: "rgba(255, 255, 255, 0.12)",
          blur: 16,
          saturate: 130,
        }
      : {
          bg: "rgba(244, 244, 245, 0.72)",
          border: "rgba(9, 9, 11, 0.08)",
          blur: 16,
          saturate: 140,
        },
    modal: isDark
      ? {
          bg: "rgba(18, 18, 20, 0.94)",
          border: "rgba(255, 255, 255, 0.14)",
          blur: 24,
          saturate: 135,
        }
      : {
          bg: "rgba(255, 255, 255, 0.96)",
          border: "rgba(9, 9, 11, 0.08)",
          blur: 24,
          saturate: 140,
        },
    pill: isDark
      ? {
          bg: "rgba(24, 24, 27, 0.55)",
          border: "rgba(255, 255, 255, 0.14)",
          blur: 16,
          saturate: 130,
        }
      : {
          bg: "rgba(255, 255, 255, 0.65)",
          border: "rgba(9, 9, 11, 0.08)",
          blur: 16,
          saturate: 140,
        },
    input: isDark
      ? {
          bg: "rgba(24, 24, 27, 0.50)",
          border: "rgba(255, 255, 255, 0.14)",
          blur: 16,
          saturate: 130,
        }
      : {
          bg: "rgba(255, 255, 255, 0.72)",
          border: "rgba(9, 9, 11, 0.10)",
          blur: 16,
          saturate: 140,
        },
  };

  const token = surfaceByVariant[variant];
  const base: ViewStyle = {
    backgroundColor: NATIVE_LIQUID_GLASS ? "transparent" : token.bg,
    borderColor: token.border,
  };

  if (Platform.OS === "web") {
    const innerGlow = isDark
      ? "inset 0 1px 0 rgba(255, 255, 255, 0.14), inset 0 -1px 0 rgba(255, 255, 255, 0.04)"
      : "inset 0 1px 0 rgba(255, 255, 255, 0.92), inset 0 -1px 0 rgba(9, 9, 11, 0.05)";
    const outerShadow =
      variant === "dock" || variant === "elevated"
        ? isDark
          ? "0 18px 42px rgba(0, 0, 0, 0.56)"
          : "0 16px 36px rgba(15, 23, 42, 0.12)"
        : variant === "header"
          ? isDark
            ? "0 4px 18px rgba(0, 0, 0, 0.30)"
            : "0 4px 14px rgba(15, 23, 42, 0.06)"
          : variant === "pill" || variant === "input"
            ? isDark
              ? "0 2px 8px rgba(0, 0, 0, 0.16)"
              : "0 2px 6px rgba(15, 23, 42, 0.045)"
            : isDark
              ? "0 10px 26px rgba(0, 0, 0, 0.38)"
              : "0 8px 22px rgba(15, 23, 42, 0.08)";
    return {
      ...base,
      backdropFilter: `blur(${token.blur}px) saturate(${token.saturate}%)`,
      WebkitBackdropFilter: `blur(${token.blur}px) saturate(${token.saturate}%)`,
      boxShadow: `${innerGlow}, ${outerShadow}`,
      isolation: "isolate",
    } as ViewStyle;
  }

  return {
    ...base,
    shadowColor: isDark ? "#000000" : "#0F172A",
    shadowOffset: {
      width: 0,
      height: variant === "dock" ? 10 : 6,
    },
    shadowOpacity: isDark ? 0.30 : 0.09,
    shadowRadius: variant === "dock" ? 24 : 18,
  };
}

const styles = StyleSheet.create({
  backdropRoot: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
  },
  orb: {
    position: "absolute",
    borderRadius: 9999,
  },
  orbTopRight: {
    top: -110,
    right: -90,
    width: 420,
    height: 420,
  },
  orbTopLeft: {
    top: -130,
    left: -120,
    width: 360,
    height: 360,
  },
  orbMidRight: {
    top: "30%",
    right: -140,
    width: 440,
    height: 440,
  },
  orbBottomLeft: {
    bottom: -140,
    left: -60,
    width: 420,
    height: 420,
  },
  // 넓은 데스크톱 웹 화면에서도 모바일과 같은 입체적인 유리 배경이 고르게 퍼지도록 오브를 확장한다.
  orbTopRightWeb: {
    top: -180,
    right: -100,
    width: 760,
    height: 760,
  },
  orbTopLeftWeb: {
    top: -160,
    left: 60,
    width: 680,
    height: 680,
  },
  orbMidRightWeb: {
    top: "26%",
    right: -180,
    width: 780,
    height: 780,
  },
  orbBottomLeftWeb: {
    bottom: -220,
    left: 120,
    width: 740,
    height: 740,
  },
  orbCenterWeb: {
    top: "14%",
    left: "36%",
    width: 660,
    height: 660,
    opacity: 0.72,
  },
});
