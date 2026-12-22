/**
 * 앱 전체에서 쓰는 색과 간격.
 * 밝은 화면(light)과 어두운 화면(dark) 색을 나란히 정의하고,
 * 화면에서는 useTheme() 으로 지금 모드에 맞는 색을 꺼내 쓴다.
 */

import "@/global.css";

import { Platform } from "react-native";

export type ThemePalette = {
  text: string;
  textSecondary: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  border: string;
  tint: string;
  tintSoft: string;
  onTint: string;
  accentWarm: string;
  danger: string;
  dangerSoft: string;
  dangerSolid: string;
  onDanger: string;
  success: string;
};

/**
 * 솔리드 테마 색상표 (웹·iOS·Android 공통: 모노크롬 블랙 · 스튜디오 화이트 & 차콜).
 */
export const Colors: Record<"light" | "dark", ThemePalette> = {
  light: {
    text: "#09090B",
    textSecondary: "#52525B",
    background: "#FAFAFA",
    backgroundElement: "#FFFFFF",
    backgroundSelected: "#F4F4F5",
    border: "#E4E4E7",
    tint: "#18181B",
    tintSoft: "#F4F4F5",
    onTint: "#FFFFFF",
    accentWarm: "#52525B",
    danger: "#DC2646",
    dangerSoft: "#FDECEF",
    dangerSolid: "#DC2646",
    onDanger: "#FFFFFF",
    success: "#059669",
  },
  dark: {
    text: "#F4F4F5",
    textSecondary: "#A1A1AA",
    background: "#0A0A0B",
    backgroundElement: "#121214",
    backgroundSelected: "#18181B",
    border: "#27272A",
    tint: "#F4F4F5",
    tintSoft: "#1C1C20",
    onTint: "#09090B",
    accentWarm: "#A1A1AA",
    danger: "#FF6B78",
    dangerSoft: "#261316",
    dangerSolid: "#E54858",
    onDanger: "#FFFFFF",
    success: "#4ADE80",
  },
};

/**
 * 글래스모피즘 테마 색상표 (웹·iOS·Android 공통: 스모크 유리 다크 · 프로스티드 화이트 라이트).
 */
export const GlassColors: Record<"light" | "dark", ThemePalette> = {
  light: {
    text: "#09090B",
    textSecondary: "#52525B",
    background: "#F4F4F5",
    backgroundElement: "rgba(255, 255, 255, 0.65)",
    backgroundSelected: "rgba(9, 9, 11, 0.05)",
    border: "rgba(9, 9, 11, 0.08)",
    tint: "#18181B",
    tintSoft: "rgba(9, 9, 11, 0.07)",
    onTint: "#FFFFFF",
    accentWarm: "#52525B",
    danger: "#DC2646",
    dangerSoft: "rgba(220, 38, 70, 0.11)",
    dangerSolid: "#DC2646",
    onDanger: "#FFFFFF",
    success: "#059669",
  },
  dark: {
    text: "#F4F4F5",
    textSecondary: "#A1A1AA",
    background: "#09090B",
    backgroundElement: "rgba(24, 24, 27, 0.55)",
    backgroundSelected: "rgba(255, 255, 255, 0.08)",
    border: "rgba(255, 255, 255, 0.14)",
    tint: "#F4F4F5",
    tintSoft: "rgba(255, 255, 255, 0.10)",
    onTint: "#09090B",
    accentWarm: "#A1A1AA",
    danger: "#FF6B78",
    dangerSoft: "rgba(255, 107, 120, 0.16)",
    dangerSolid: "#E54858",
    onDanger: "#FFFFFF",
    success: "#4ADE80",
  },
};

/** 하위 호환 별칭 (웹·앱 공통 팔레트로 통합) */
export const WebColors = Colors;
export const WebGlassColors = GlassColors;

export type ThemeColor = keyof ThemePalette;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
} as const;

export const Radius = {
  small: 8,
  medium: 12,
  large: 18,
  full: 999,
} as const;

/** 휴대폰 아래쪽 탭 막대가 내용을 가리지 않도록 남겨두는 여백. */
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 720;
