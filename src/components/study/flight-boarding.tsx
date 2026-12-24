import { Image } from 'expo-image';
import { Plane } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { GlassModalBackdrop } from '@/components/ui/glass-surface';
import { Spacing } from '@/constants/theme';

import { formatFlightMinutes, type FlightRoute } from './flight-routes';

const ECONOMY_TWO_SIDE_ROWS = new Set([46, 47, 48, 49]);

export function seatClassLabel(seat: string): string {
  const row = Number.parseInt(seat, 10);
  if (row <= 2) return '퍼스트';
  if (row <= 15) return '비즈니스';
  if (row <= 20) return '프리미엄 이코노미';
  return '이코노미';
}

export function seatClassCode(seat: string): string {
  const row = Number.parseInt(seat, 10);
  if (row <= 2) return 'FIRST';
  if (row <= 15) return 'BUSINESS';
  if (row <= 20) return 'PREMIUM';
  return 'ECONOMY';
}

export function seatPositionLabel(seat: string): string {
  const row = Number.parseInt(seat, 10);
  const col = seat.slice(-1).toUpperCase();
  if (row <= 2) {
    return col === 'A' || col === 'K' ? '창가 스위트' : '중앙 스위트';
  }
  if (row <= 15) {
    return col === 'A' || col === 'K' ? '창가석' : '중앙 복도석';
  }
  if (col === 'A' || col === 'K') return '창가석';
  if (row <= 20 || ECONOMY_TWO_SIDE_ROWS.has(row)) {
    if (col === 'E' || col === 'F') return '중앙석';
    return '복도석';
  }
  if (col === 'B' || col === 'E' || col === 'F' || col === 'J') return '중앙석';
  return '복도석';
}

const MEOREOSEO_WHITE_LOGO = require('@/assets/images/meoreoseo-white-logo.png');

const TICKET_MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  default: 'monospace',
});

const BOARDING_MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

function formatBoardingDateCompact(): string {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = BOARDING_MONTHS[now.getMonth()] ?? 'DEC';
  return `${day}${month}`;
}

function formatHHMM(offsetMinutes: number): string {
  const d = new Date(Date.now() + offsetMinutes * 60_000);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}${mm}`;
}

function formatPaddedSeat(seat: string): string {
  const match = seat.trim().match(/^(\d+)([A-Za-z]+)$/);
  if (!match) return seat.toUpperCase();
  return `${match[1].padStart(2, '0')}${match[2].toUpperCase()}`;
}

function deriveGate(route: FlightRoute): string {
  const seed =
    route.codeTo.charCodeAt(0) * 13 +
    route.codeTo.charCodeAt(1) * 7 +
    route.codeTo.charCodeAt(2) * 3;
  const terminal = ['A', 'B', 'C', 'D'][seed % 4] ?? 'B';
  const gateNo = String((seed % 28) + 1).padStart(2, '0');
  return `${terminal}${gateNo}`;
}

function deriveSeqNo(route: FlightRoute, seat: string): string {
  const row = Number.parseInt(seat, 10) || 1;
  const code = (route.codeTo.charCodeAt(0) + row * 7) % 180;
  return String(code + 1).padStart(3, '0');
}

function getEmiratesBlueMeta(seat: string) {
  const code = seatClassCode(seat);
  if (code === 'FIRST') {
    return {
      cabinTitle: 'FIRST',
      tierLabel: 'PLATINUM',
      zone: 'A',
      loungeLabel: 'Meoreoseo First Class Lounge',
    };
  }
  if (code === 'BUSINESS') {
    return {
      cabinTitle: 'BUSINESS',
      tierLabel: 'GOLD',
      zone: 'B',
      loungeLabel: 'Meoreoseo Business Class Lounge',
    };
  }
  if (code === 'PREMIUM') {
    return {
      cabinTitle: 'PREMIUM',
      tierLabel: 'SILVER',
      zone: 'C',
      loungeLabel: 'Meoreoseo Priority Boarding',
    };
  }
  return {
    cabinTitle: 'ECONOMY',
    tierLabel: 'BLUE',
    zone: 'D',
    loungeLabel: 'Meoreoseo Air Cabin',
  };
}

/** Paper.mp3 길이(862ms)에 맞춰 절취선 찢김(520ms) + 스텁 분리(340ms) = 860ms로 동기화한다. */
const TICKET_ENTRANCE_MS = 280;
const TICKET_HOLD_MS = 320;
const TEAR_RIP_MS = 520;
const TEAR_DETACH_MS = 340;
const TICKET_EXIT_MS = 220;

const VPERF_TOOTH_W = 3;
const VPERF_STRIP_W = 6;

/**
 * 에미레이트 스타일 가로형 탑승권의 좌측 본권과 우측 스텁이 맞물리는 수직 SVG 절취선 경로를 생성한다.
 */
function buildVerticalPerforatedEdgePaths(height: number): {
  leftEdgePath: string;
  rightEdgePath: string;
} {
  const h = Math.max(140, Math.round(height));
  const toothCount = Math.max(14, Math.round(h / 9));
  const step = h / (toothCount * 2);

  let leftTeeth = '';
  let rightTeeth = '';
  for (let i = 0; i < toothCount; i++) {
    const yIn = (i * 2 + 1) * step;
    const yOut = (i * 2 + 2) * step;
    const isLast = i === toothCount - 1;
    leftTeeth += ` L ${VPERF_STRIP_W - VPERF_TOOTH_W} ${yIn.toFixed(2)}`;
    leftTeeth += isLast ? ` L ${VPERF_STRIP_W - 1.5} ${h}` : ` L ${VPERF_STRIP_W} ${yOut.toFixed(2)}`;
    rightTeeth += ` L 0 ${yIn.toFixed(2)}`;
    rightTeeth += isLast ? ` L 1.5 ${h}` : ` L ${VPERF_TOOTH_W} ${yOut.toFixed(2)}`;
  }

  const leftEdgePath = `M 0 0 L ${VPERF_STRIP_W - 1.5} 0${leftTeeth} L 0 ${h} Z`;
  const rightEdgePath = `M ${VPERF_STRIP_W} 0 L 1.5 0${rightTeeth} L ${VPERF_STRIP_W} ${h} Z`;
  return { leftEdgePath, rightEdgePath };
}

/**
 * 비행 시작 시 에미레이트 보딩 패스 레이아웃 기반(멀어서 로고 + 기존 블루 컬러) 탑승권이
 * 수직 절취선을 따라 우측 스텁이 찢어지며 비행이 시작되는 오버레이 애니메이션.
 */
export function BoardingPassTearOverlay({
  visible,
  route,
  seat,
  subjectName,
  totalMinutes,
  modeLabel,
  onTearStart,
  onComplete,
}: {
  visible: boolean;
  route: FlightRoute;
  seat: string;
  subjectName: string | null;
  totalMinutes: number;
  modeLabel: string;
  onTearStart?: () => void;
  onComplete: () => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 460;
  const [ticketHeight, setTicketHeight] = useState(212);
  const [overlayOpacity] = useState(() => new Animated.Value(0));
  const [cardScale] = useState(() => new Animated.Value(0.92));
  const [cardEnterY] = useState(() => new Animated.Value(18));
  const [perforationOpacity] = useState(() => new Animated.Value(1));
  const [mainShiftX] = useState(() => new Animated.Value(0));
  const [mainRotate] = useState(() => new Animated.Value(0));
  const [stubShiftX] = useState(() => new Animated.Value(0));
  const [stubDropY] = useState(() => new Animated.Value(0));
  const [stubRotate] = useState(() => new Animated.Value(0));
  const [stubOpacity] = useState(() => new Animated.Value(1));

  const onTearStartRef = useRef(onTearStart);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onTearStartRef.current = onTearStart;
    onCompleteRef.current = onComplete;
  }, [onTearStart, onComplete]);

  useEffect(() => {
    if (!visible) {
      overlayOpacity.setValue(0);
      cardScale.setValue(0.92);
      cardEnterY.setValue(18);
      perforationOpacity.setValue(1);
      mainShiftX.setValue(0);
      mainRotate.setValue(0);
      stubShiftX.setValue(0);
      stubDropY.setValue(0);
      stubRotate.setValue(0);
      stubOpacity.setValue(1);
      return;
    }

    let cancelled = false;
    let activeAnim: Animated.CompositeAnimation | null = null;

    // 1단계: 탑승권 등장 + 잠시 확인
    const introAnim = Animated.sequence([
      Animated.parallel([
        Animated.timing(overlayOpacity, {
          toValue: 1,
          duration: TICKET_ENTRANCE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(cardScale, {
          toValue: 1,
          damping: 17,
          stiffness: 190,
          useNativeDriver: true,
        }),
        Animated.timing(cardEnterY, {
          toValue: 0,
          duration: TICKET_ENTRANCE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(TICKET_HOLD_MS),
    ]);

    // 2단계: Paper.mp3(862ms)와 동기화된 수직 절취(520ms) + 우측 스텁 분리(340ms) + 페이드아웃(220ms)
    const tearAndExitAnim = Animated.sequence([
      Animated.parallel([
        Animated.timing(perforationOpacity, {
          toValue: 0,
          duration: 300,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(mainShiftX, {
          toValue: -5,
          duration: TEAR_RIP_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(mainRotate, {
          toValue: 1,
          duration: TEAR_RIP_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(stubShiftX, {
          toValue: 12,
          duration: TEAR_RIP_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(stubDropY, {
          toValue: 14,
          duration: TEAR_RIP_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(stubRotate, {
          toValue: 0.42,
          duration: TEAR_RIP_MS,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(mainShiftX, {
          toValue: -9,
          duration: TEAR_DETACH_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stubShiftX, {
          toValue: 44,
          duration: TEAR_DETACH_MS,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stubDropY, {
          toValue: 86,
          duration: TEAR_DETACH_MS,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stubRotate, {
          toValue: 1,
          duration: TEAR_DETACH_MS,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(stubOpacity, {
          toValue: 0,
          duration: TEAR_DETACH_MS - 20,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: TICKET_EXIT_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    activeAnim = introAnim;
    introAnim.start(({ finished }) => {
      if (!finished || cancelled) return;
      onTearStartRef.current?.();
      activeAnim = tearAndExitAnim;
      tearAndExitAnim.start(({ finished: tearFinished }) => {
        if (tearFinished && !cancelled) {
          onCompleteRef.current();
        }
      });
    });

    return () => {
      cancelled = true;
      activeAnim?.stop();
    };
  }, [
    visible,
    overlayOpacity,
    cardScale,
    cardEnterY,
    perforationOpacity,
    mainShiftX,
    mainRotate,
    stubShiftX,
    stubDropY,
    stubRotate,
    stubOpacity,
  ]);

  if (!visible) return null;

  const meta = getEmiratesBlueMeta(seat);
  const boardingDate = formatBoardingDateCompact();
  const gateCode = deriveGate(route);
  const flightCode = route.flightNo.replace(/\s+/g, '');
  const paddedSeat = formatPaddedSeat(seat);
  const boardingTime = formatHHMM(0);
  const gateCloseTime = formatHHMM(15);
  const departureTime = formatHHMM(25);
  const seqNo = deriveSeqNo(route, seat);
  const passengerText = subjectName?.trim()
    ? subjectName.trim().toUpperCase()
    : 'MEOREOSEO/PASSENGER';

  const { leftEdgePath, rightEdgePath } = buildVerticalPerforatedEdgePaths(ticketHeight);
  const mainRotateDeg = mainRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-1.3deg'],
  });
  const stubRotateDeg = stubRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '14deg'],
  });

  // 기존 파란색 컬러 팔레트 유지 (에미레이트 보딩 패스 톤 + 멀어서 블루)
  const paperMainBg = '#E6F1FD';
  const paperStubBg = '#DCEBFC';
  const brandBlue = '#1D4ED8';
  const inkDark = '#0D1B36';

  return (
    <Animated.View
      style={[
        styles.overlay,
        { opacity: overlayOpacity, paddingHorizontal: isCompact ? 10 : Spacing.four },
      ]}>
      <GlassModalBackdrop />
      <Animated.View
        style={[
          styles.ekTicketWrap,
          {
            transform: [{ translateY: cardEnterY }, { scale: cardScale }],
          },
        ]}>
        {/* ── 좌측 본권 (Main Boarding Pass) ── */}
        <Animated.View
          onLayout={(e) => {
            const h = Math.round(e.nativeEvent.layout.height);
            if (h > 120 && Math.abs(h - ticketHeight) > 1) {
              setTicketHeight(h);
            }
          }}
          style={[
            styles.ekMainOuter,
            {
              transform: [{ translateX: mainShiftX }, { rotate: mainRotateDeg }],
            },
          ]}>
          <View
            style={[
              styles.ekMainCard,
              {
                backgroundColor: paperMainBg,
                paddingLeft: isCompact ? 10 : 16,
                paddingRight: isCompact ? 10 : 16,
                paddingBottom: isCompact ? 10 : 13,
              },
            ]}>
            {/* 상단: 멀어서 블루 리본 탭 + 대형 클래스명 */}
            <View style={styles.ekTopHeaderRow}>
              <View
                style={[
                  styles.ekLogoTab,
                  {
                    backgroundColor: brandBlue,
                    width: isCompact ? 30 : 38,
                    height: isCompact ? 38 : 48,
                  },
                ]}>
                <Image
                  source={MEOREOSEO_WHITE_LOGO}
                  contentFit="contain"
                  style={{
                    width: isCompact ? 17 : 22,
                    height: isCompact ? 17 : 22,
                  }}
                />
                <ThemedText
                  numberOfLines={1}
                  style={[styles.ekLogoTabLabel, { fontSize: isCompact ? 5.5 : 6.5 }]}>
                  Meoreoseo
                </ThemedText>
              </View>

              <ThemedText
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
                style={[
                  styles.ekClassTitle,
                  {
                    color: inkDark,
                    fontSize: isCompact ? 18 : 25,
                    lineHeight: isCompact ? 22 : 29,
                    letterSpacing: isCompact ? 0.5 : 0.9,
                  },
                ]}>
                {meta.cabinTitle}
              </ThemedText>
            </View>

            {/* 승객(과목)명 + 등급 */}
            <View style={[styles.ekPassengerRow, { marginTop: isCompact ? 8 : 11 }]}>
              <View style={styles.ekPassengerLeft}>
                <ThemedText
                  numberOfLines={1}
                  style={[
                    styles.ekMonoStrong,
                    { fontSize: isCompact ? 10.5 : 13, color: inkDark },
                  ]}>
                  {passengerText}
                </ThemedText>
                <View style={styles.ekAirlineMiniRow}>
                  <ThemedText
                    style={[styles.ekMonoSub, { fontSize: isCompact ? 8 : 9.5 }]}>
                    MR
                  </ThemedText>
                  <Plane size={isCompact ? 8 : 10} color="#334E73" strokeWidth={2.2} />
                </View>
              </View>
              <ThemedText
                style={[
                  styles.ekMonoStrong,
                  { fontSize: isCompact ? 9.5 : 11.5, color: brandBlue },
                ]}>
                {meta.tierLabel}
              </ThemedText>
            </View>

            {/* 상단 구분선 */}
            <View style={[styles.ekRule, { backgroundColor: inkDark }]} />

            {/* 목적지 · 편명 · 날짜 */}
            <View style={styles.ekDestFlightRow}>
              <View style={styles.ekDestUnderlineWrap}>
                <ThemedText
                  numberOfLines={1}
                  style={[
                    styles.ekMonoStrong,
                    { fontSize: isCompact ? 10.5 : 13, color: inkDark },
                  ]}>
                  {route.cityToEn.toUpperCase()}
                </ThemedText>
                <View style={[styles.ekBlueUnderline, { backgroundColor: brandBlue }]} />
              </View>
              <ThemedText
                style={[
                  styles.ekMonoStrong,
                  { fontSize: isCompact ? 10 : 12, color: inkDark },
                ]}>
                {flightCode}
              </ThemedText>
              <ThemedText
                style={[
                  styles.ekMonoStrong,
                  { fontSize: isCompact ? 10 : 12, color: inkDark },
                ]}>
                {boardingDate}
              </ThemedText>
            </View>

            {/* 5열 탑승 정보 (Gate · Boarding at · Gate closes at · Seat · Zone) */}
            <View style={styles.ekGridRow}>
              <View style={styles.ekGridCol}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 7 : 8.5 }]}>
                  Gate
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 13 : 17, color: brandBlue },
                  ]}>
                  {gateCode}
                </ThemedText>
              </View>

              <View style={styles.ekGridCol}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 7 : 8.5 }]}>
                  Boarding at
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 13 : 17, color: inkDark },
                  ]}>
                  {boardingTime}
                </ThemedText>
              </View>

              <View style={styles.ekGridCol}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 7 : 8.5 }]}>
                  Closes at
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 13 : 17, color: inkDark },
                  ]}>
                  {gateCloseTime}
                </ThemedText>
              </View>

              <View style={styles.ekGridCol}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 7 : 8.5 }]}>
                  Seat
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 13 : 17, color: inkDark },
                  ]}>
                  {paddedSeat}
                </ThemedText>
              </View>

              <View style={[styles.ekGridCol, styles.ekGridColEnd]}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 7 : 8.5 }]}>
                  Zone
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 13 : 17, color: inkDark },
                  ]}>
                  {meta.zone}
                </ThemedText>
              </View>
            </View>

            {/* 하단 구분선 */}
            <View style={[styles.ekRule, { backgroundColor: inkDark }]} />

            {/* 라운지 / 비행 모드 안내 */}
            <ThemedText
              numberOfLines={1}
              style={[
                styles.ekLoungeText,
                { fontSize: isCompact ? 8.5 : 10.5, color: inkDark },
              ]}>
              {meta.loungeLabel} · {formatFlightMinutes(totalMinutes)} ({modeLabel})
            </ThemedText>

            {/* 하단 BOARDING PASS 풋터 */}
            <ThemedText
              style={[
                styles.ekFooterLabel,
                { fontSize: isCompact ? 9 : 11, color: inkDark },
              ]}>
              BOARDING PASS
            </ThemedText>
          </View>

          {/* 본권 우측 수직 절취 톱니 SVG + 점선 */}
          <View style={styles.ekVertEdgeWrap}>
            <Svg
              width={VPERF_STRIP_W}
              height={ticketHeight}
              viewBox={`0 0 ${VPERF_STRIP_W} ${ticketHeight}`}>
              <Path d={leftEdgePath} fill={paperMainBg} />
            </Svg>
            <Animated.View
              pointerEvents="none"
              style={[styles.ekVertDashOverlay, { opacity: perforationOpacity }]}>
              <Svg
                width={4}
                height={ticketHeight}
                viewBox={`0 0 4 ${ticketHeight}`}>
                <Line
                  x1={2}
                  y1={4}
                  x2={2}
                  y2={ticketHeight - 4}
                  stroke="#7BA0C7"
                  strokeWidth={1.2}
                  strokeDasharray="4 3"
                />
              </Svg>
            </Animated.View>
          </View>
        </Animated.View>

        {/* ── 우측 절취 스텁 (Tear-Off Stub) ── */}
        <Animated.View
          style={[
            styles.ekStubOuter,
            {
              opacity: stubOpacity,
              transform: [
                { translateX: stubShiftX },
                { translateY: stubDropY },
                { rotate: stubRotateDeg },
              ],
            },
          ]}>
          <View style={styles.ekVertEdgeWrap}>
            <Svg
              width={VPERF_STRIP_W}
              height={ticketHeight}
              viewBox={`0 0 ${VPERF_STRIP_W} ${ticketHeight}`}>
              <Path d={rightEdgePath} fill={paperStubBg} />
            </Svg>
          </View>

          <View
            style={[
              styles.ekStubCard,
              {
                backgroundColor: paperStubBg,
                paddingLeft: isCompact ? 6 : 10,
                paddingRight: isCompact ? 8 : 13,
                paddingBottom: isCompact ? 10 : 13,
              },
            ]}>
            {/* 상단: 스텁용 멀어서 블루 리본 탭 + 클래스명 */}
            <View style={styles.ekTopHeaderRow}>
              <View
                style={[
                  styles.ekLogoTab,
                  {
                    backgroundColor: brandBlue,
                    width: isCompact ? 26 : 34,
                    height: isCompact ? 38 : 48,
                  },
                ]}>
                <Image
                  source={MEOREOSEO_WHITE_LOGO}
                  contentFit="contain"
                  style={{
                    width: isCompact ? 15 : 20,
                    height: isCompact ? 15 : 20,
                  }}
                />
                <ThemedText
                  numberOfLines={1}
                  style={[styles.ekLogoTabLabel, { fontSize: isCompact ? 5 : 6 }]}>
                  Meoreoseo
                </ThemedText>
              </View>

              <ThemedText
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
                style={[
                  styles.ekClassTitle,
                  {
                    color: inkDark,
                    fontSize: isCompact ? 13 : 19,
                    lineHeight: isCompact ? 17 : 23,
                    letterSpacing: isCompact ? 0.2 : 0.6,
                  },
                ]}>
                {meta.cabinTitle}
              </ThemedText>
            </View>

            {/* 스텁 승객 · 등급 · 편명/날짜 */}
            <View style={[styles.ekStubInfoBlock, { marginTop: isCompact ? 8 : 11 }]}>
              <ThemedText
                numberOfLines={1}
                style={[
                  styles.ekMonoStrong,
                  { fontSize: isCompact ? 9 : 11, color: inkDark },
                ]}>
                {passengerText}
              </ThemedText>
              <ThemedText
                style={[
                  styles.ekMonoStrong,
                  { fontSize: isCompact ? 8.5 : 10, color: brandBlue },
                ]}>
                {meta.tierLabel}
              </ThemedText>
              <ThemedText
                numberOfLines={1}
                style={[
                  styles.ekMonoStrong,
                  { fontSize: isCompact ? 8.5 : 10.5, color: inkDark },
                ]}>
                {flightCode}  {boardingDate}
              </ThemedText>
            </View>

            {/* 출발 - 도착 공항 코드 (예: ICN - CJU) */}
            <ThemedText
              style={[
                styles.ekMonoStrong,
                {
                  fontSize: isCompact ? 10 : 12,
                  color: inkDark,
                  marginTop: isCompact ? 6 : 8,
                },
              ]}>
              {route.codeFrom} - {route.codeTo}
            </ThemedText>

            {/* 스텁 3열 (Departure · Seat · Zone) */}
            <View style={[styles.ekGridRow, { marginTop: isCompact ? 6 : 8 }]}>
              <View style={styles.ekGridCol}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 6.5 : 8 }]}>
                  Departure
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 11.5 : 15, color: inkDark },
                  ]}>
                  {departureTime}
                </ThemedText>
              </View>

              <View style={styles.ekGridCol}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 6.5 : 8 }]}>
                  Seat
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 11.5 : 15, color: brandBlue },
                  ]}>
                  {paddedSeat}
                </ThemedText>
              </View>

              <View style={[styles.ekGridCol, styles.ekGridColEnd]}>
                <ThemedText style={[styles.ekColLabel, { fontSize: isCompact ? 6.5 : 8 }]}>
                  Zone
                </ThemedText>
                <ThemedText
                  style={[
                    styles.ekBigVal,
                    { fontSize: isCompact ? 11.5 : 15, color: inkDark },
                  ]}>
                  {meta.zone}
                </ThemedText>
              </View>
            </View>

            {/* 하단 Seq 풋터 */}
            <View style={styles.ekStubFooter}>
              <ThemedText
                style={[styles.ekMonoSub, { fontSize: isCompact ? 8 : 9.5 }]}>
                Seq  {seqNo}
              </ThemedText>
            </View>
          </View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Emirates-style horizontal boarding pass tear overlay (Meoreoseo Blue)
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 60,
    backgroundColor: 'rgba(5, 8, 16, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ekTicketWrap: {
    width: '100%',
    maxWidth: 680,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  ekMainOuter: {
    flex: 64,
    flexDirection: 'row',
    alignItems: 'stretch',
    zIndex: 2,
    shadowColor: '#000000',
    shadowOpacity: 0.36,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
  },
  ekMainCard: {
    flex: 1,
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
    overflow: 'hidden',
  },
  ekVertEdgeWrap: {
    width: VPERF_STRIP_W,
    position: 'relative',
  },
  ekVertDashOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: -1,
    width: 4,
  },
  ekStubOuter: {
    flex: 36,
    flexDirection: 'row',
    alignItems: 'stretch',
    marginLeft: -VPERF_TOOTH_W,
    zIndex: 1,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 16,
    shadowOffset: { width: 4, height: 10 },
  },
  ekStubCard: {
    flex: 1,
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
    overflow: 'hidden',
  },
  ekTopHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 7,
  },
  ekLogoTab: {
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
    gap: 2,
    flexShrink: 0,
  },
  ekLogoTabLabel: {
    color: '#FFFFFF',
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 8,
  },
  ekClassTitle: {
    flexShrink: 1,
    fontWeight: '800',
    letterSpacing: 0.8,
    paddingBottom: 1,
  },
  ekPassengerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  ekPassengerLeft: {
    flex: 1,
    gap: 1,
  },
  ekAirlineMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ekMonoStrong: {
    fontFamily: TICKET_MONO_FONT,
    fontWeight: '700',
    letterSpacing: 0.3,
    fontVariant: ['tabular-nums'],
  },
  ekMonoSub: {
    fontFamily: TICKET_MONO_FONT,
    fontWeight: '600',
    color: '#334E73',
    letterSpacing: 0.3,
    fontVariant: ['tabular-nums'],
  },
  ekRule: {
    height: 1.5,
    width: '100%',
    marginVertical: 6,
    opacity: 0.88,
  },
  ekDestFlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 6,
  },
  ekDestUnderlineWrap: {
    flexShrink: 1,
    alignSelf: 'flex-start',
  },
  ekBlueUnderline: {
    height: 1.5,
    width: '100%',
    marginTop: 1,
    opacity: 0.72,
  },
  ekGridRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 4,
  },
  ekGridCol: {
    gap: 1,
  },
  ekGridColEnd: {
    alignItems: 'flex-end',
  },
  ekColLabel: {
    color: '#334E73',
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  ekBigVal: {
    fontFamily: TICKET_MONO_FONT,
    fontWeight: '800',
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  ekLoungeText: {
    fontFamily: TICKET_MONO_FONT,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  ekFooterLabel: {
    fontFamily: TICKET_MONO_FONT,
    fontWeight: '700',
    letterSpacing: 0.7,
    marginTop: 7,
  },
  ekStubInfoBlock: {
    gap: 1,
  },
  ekStubFooter: {
    marginTop: 'auto',
    paddingTop: 7,
  },
});
