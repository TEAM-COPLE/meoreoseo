import { Platform, useWindowDimensions } from 'react-native';

/**
 * 화면 크기별 반응형 레이아웃 토큰.
 *
 * - mobile  : Android/iOS 앱 또는 폭 768px 미만 모바일 웹 (터치 친화적 여백)
 * - tablet  : 768px ~ 1023px 태블릿 웹
 * - laptop  : 1024px ~ 1559px 노트북 (1280×720, 1366×768, 1440×900, 1920px 125~150% 배율)
 *             → 콘텐츠가 과하게 커 보이지 않도록 컴팩트한 밀도와 적절한 최대 폭 적용
 * - desktop : 1560px 이상 일반 PC 모니터 (1920×1080 FHD, QHD, 4K)
 *             → 넓은 화면을 균형 있게 채우는 쾌적한 데스크톱 밀도 적용
 */

export type ViewportTier = 'mobile' | 'tablet' | 'laptop' | 'desktop';

export type ResponsiveLayout = {
  tier: ViewportTier;
  width: number;
  height: number;
  isWeb: boolean;
  isMobile: boolean;
  isDesktopWeb: boolean;
  isLaptop: boolean;
  isFullHd: boolean;
  /** 일반 화면(할 일·설정 등) 최대 너비 */
  maxWidth: number;
  /** 넓은 화면(오늘 대시보드·타이머·시간표·일정 등) 최대 너비 */
  wideMaxWidth: number;
  /** 좌우 화면 패딩 */
  pagePaddingH: number;
  /** 상단 화면 패딩 */
  pagePaddingTop: number;
  /** 화면 헤더 제목 글자 크기 */
  titleSize: number;
  titleLineHeight: number;
  /** 섹션(카드) 간 세로 간격 */
  sectionGap: number;
  /** 카드 내부 패딩 */
  cardPadding: number;
  /** 카드 내부 요소 간격 */
  cardGap: number;
  /** 데스크톱 사이드바 펼쳤을 때 너비 */
  sidebarWidth: number;
  /** 기본 버튼 높이 */
  buttonHeight: number;
  /** 시간표 1시간 행 높이 */
  timetableHourHeight: number;
};

export function useResponsive(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';

  let tier: ViewportTier = 'mobile';
  if (isWeb) {
    if (width >= 1560) tier = 'desktop';
    else if (width >= 1024) tier = 'laptop';
    else if (width >= 768) tier = 'tablet';
    else tier = 'mobile';
  }

  const isDesktopWeb = isWeb && width >= 960;

  if (tier === 'desktop') {
    // 1920×1080 FHD 이상 일반 PC
    return {
      tier,
      width,
      height,
      isWeb,
      isMobile: false,
      isDesktopWeb,
      isLaptop: false,
      isFullHd: true,
      maxWidth: 880,
      wideMaxWidth: 1320,
      pagePaddingH: 28,
      pagePaddingTop: 22,
      titleSize: 23,
      titleLineHeight: 30,
      sectionGap: 14,
      cardPadding: 15,
      cardGap: 10,
      sidebarWidth: 228,
      buttonHeight: 42,
      timetableHourHeight: 56,
    };
  }

  if (tier === 'laptop') {
    // 노트북 (1280×720, 1366×768, 1440×900 등) — 과하게 커 보이지 않는 컴팩트 밀도
    return {
      tier,
      width,
      height,
      isWeb,
      isMobile: false,
      isDesktopWeb,
      isLaptop: true,
      isFullHd: false,
      maxWidth: 760,
      wideMaxWidth: 1060,
      pagePaddingH: 20,
      pagePaddingTop: 16,
      titleSize: 21,
      titleLineHeight: 27,
      sectionGap: 11,
      cardPadding: 13,
      cardGap: 8,
      sidebarWidth: 204,
      buttonHeight: 40,
      timetableHourHeight: height < 760 ? 44 : 48,
    };
  }

  if (tier === 'tablet') {
    return {
      tier,
      width,
      height,
      isWeb,
      isMobile: false,
      isDesktopWeb,
      isLaptop: false,
      isFullHd: false,
      maxWidth: 720,
      wideMaxWidth: 900,
      pagePaddingH: 18,
      pagePaddingTop: 16,
      titleSize: 23,
      titleLineHeight: 30,
      sectionGap: 13,
      cardPadding: 14,
      cardGap: 9,
      sidebarWidth: 204,
      buttonHeight: 42,
      timetableHourHeight: 50,
    };
  }

  // 모바일 (Android/iOS 및 모바일 웹)
  return {
    tier: 'mobile',
    width,
    height,
    isWeb,
    isMobile: true,
    isDesktopWeb: false,
    isLaptop: false,
    isFullHd: false,
    maxWidth: 720,
    wideMaxWidth: 720,
    pagePaddingH: 16,
    pagePaddingTop: 16,
    titleSize: 25,
    titleLineHeight: 32,
    sectionGap: 16,
    cardPadding: 16,
    cardGap: 10,
    sidebarWidth: 228,
    buttonHeight: 46,
    timetableHourHeight: 54,
  };
}
