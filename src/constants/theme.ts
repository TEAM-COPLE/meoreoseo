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

export const Colors: Record<"light" | "dark", ThemePalette> = {
  light: {
    text: "#0D0E12",
    textSecondary: "#666876",
    background: "#EFEFF2",
    backgroundElement: "#FFFFFF",
    backgroundSelected: "#F2F2F5",
    border: "#E2E2E8",
    tint: "#111318",
    tintSoft: "#E8E9EE",
    onTint: "#FFFFFF",
    accentWarm: "#4C4F5C",
    danger: "#DC2646",
    dangerSoft: "#FDECEF",
    dangerSolid: "#DC2646",
    onDanger: "#FFFFFF",
    success: "#059669",
  },
  dark: {
    text: "#FFFFFF",
    textSecondary: "#8A8A94",
    background: "#000000",
    backgroundElement: "#111113",
    backgroundSelected: "#1C1C20",
    border: "#24242A",
    tint: "#FFFFFF",
    tintSoft: "#1D1D22",
    onTint: "#000000",
    accentWarm: "#A8A8B3",
    danger: "#FF6B78",
    dangerSoft: "#261316",
    dangerSolid: "#E54858",
    onDanger: "#FFFFFF",
    success: "#4ADE80",
  },
};

/**
 * 글래스모피즘 테마 전용 반투명 색상표.
 * 사용자의 다크·라이트 모드 배경 위에서 프로스티드 유리 질감과
 * 고대비 솔리드 포인트가 자연스럽게 어우러지도록 설계했다.
 */
export const GlassColors: Record<"light" | "dark", ThemePalette> = {
  light: {
    text: "#0D1117",
    textSecondary: "#555E6F",
    background: "#DFE4ED",
    backgroundElement: "rgba(255, 255, 255, 0.56)",
    backgroundSelected: "rgba(15, 23, 42, 0.075)",
    border: "rgba(15, 23, 42, 0.10)",
    tint: "#111318",
    tintSoft: "rgba(15, 23, 42, 0.09)",
    onTint: "#FFFFFF",
    accentWarm: "#4B5565",
    danger: "#DC2646",
    dangerSoft: "rgba(220, 38, 70, 0.11)",
    dangerSolid: "#DC2646",
    onDanger: "#FFFFFF",
    success: "#059669",
  },
  dark: {
    text: "#FFFFFF",
    textSecondary: "rgba(255, 255, 255, 0.64)",
    background: "#07070A",
    backgroundElement: "rgba(255, 255, 255, 0.095)",
    backgroundSelected: "rgba(255, 255, 255, 0.16)",
    border: "rgba(255, 255, 255, 0.18)",
    tint: "#FFFFFF",
    tintSoft: "rgba(255, 255, 255, 0.14)",
    onTint: "#111318",
    accentWarm: "#D4D4DC",
    danger: "#FF6B78",
    dangerSoft: "rgba(255, 107, 120, 0.16)",
    dangerSolid: "#E54858",
    onDanger: "#FFFFFF",
    success: "#4ADE80",
  },
};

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
