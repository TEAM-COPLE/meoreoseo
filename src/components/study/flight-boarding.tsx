import { Image } from 'expo-image';
import { Armchair, Plane, Utensils } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { GlassModalBackdrop } from '@/components/ui/glass-surface';
import { Spacing } from '@/constants/theme';

import { formatFlightMinutes, type FlightRoute } from './flight-routes';

// 광동체(B777-300ER) 3클래스 좌석 배치: F(1-2-1), C(2-3-2), Y(3-3-3 → 꼬리 2-3-2)
const FIRST_ROWS = [1, 2] as const;
const BUSINESS_FRONT_ROWS = [7, 8] as const;
const BUSINESS_REAR_ROWS = [9, 10, 11, 12, 14, 15] as const;
const ECONOMY_FRONT_ROWS = [28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40] as const;
const ECONOMY_REAR_ROWS = [41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51] as const;
const ECONOMY_TAIL_ROWS = [52, 53] as const;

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

function ExitRow() {
  return (
    <View style={styles.exitRow}>
      <View style={styles.exitBadge}>
        <ThemedText style={styles.exitText}>EXIT</ThemedText>
      </View>
      <View style={styles.exitBadge}>
        <ThemedText style={styles.exitText}>EXIT</ThemedText>
      </View>
    </View>
  );
}

function FacilityPill({ label, isGalley = false }: { label?: string; isGalley?: boolean }) {
  return (
    <View style={styles.facilityBox}>
      {isGalley ? (
        <Utensils size={11} color="#94A3B8" strokeWidth={2} />
      ) : (
        <ThemedText style={styles.facilityText}>{label}</ThemedText>
      )}
    </View>
  );
}

/**
 * 블랙 테마의 샤프한 여객기(B777-300ER) 실루엣 + 3클래스(F · C · Y) 좌석 선택기.
 * 예약석 제한 없이 모든 좌석을 자유롭게 선택할 수 있다.
 */
export function FlightSeatSelector({
  selectedSeat,
  onSelectSeat,
}: {
  selectedSeat: string;
  onSelectSeat: (seat: string) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const [scrollAreaWidth, setScrollAreaWidth] = useState(0);

  const hullFill = '#111622';
  const hullStroke = '#2D384E';
  const wingFill = '#151C2B';
  const engineFill = '#1D273B';
  const cockpitGlass = '#05070C';
  const cockpitFrame = '#3B4A68';

  // 데스크톱(넓은 화면)에서는 동체 양옆 여백을 활용해 날개 끝단(윙팁)까지 전체 주날개를 표시한다.
  const effectiveWidth =
    scrollAreaWidth > 0 ? scrollAreaWidth : Platform.OS === 'web' ? Math.min(windowWidth - 80, 640) : 312;
  const showFullWings = effectiveWidth >= 420;
  const fullWingWidth = showFullWings
    ? Math.max(100, Math.min(250, Math.floor((effectiveWidth - 248) / 2) - 4))
    : 44;
  const assemblyWidth = showFullWings ? 248 + fullWingWidth * 2 : 312;
  const tailWidth = showFullWings
    ? Math.min(assemblyWidth, 248 + Math.round(fullWingWidth * 0.96))
    : 312;
  const tailCx = tailWidth / 2;
  const tailWingOut = showFullWings ? Math.min(tailCx - 8, 124 + Math.round(fullWingWidth * 0.44)) : 134;

  function renderFirstSeat(seatId: string) {
    const selected = selectedSeat === seatId;
    return (
      <Pressable
        key={seatId}
        accessibilityRole="radio"
        accessibilityLabel={`${seatId} 퍼스트 클래스 ${seatPositionLabel(seatId)}`}
        accessibilityState={{ selected }}
        onPress={() => onSelectSeat(seatId)}
        style={({ pressed }) => [
          styles.firstSuiteFrame,
          {
            borderColor: selected ? '#F59E0B' : '#334155',
            backgroundColor: selected ? 'rgba(245, 158, 11, 0.14)' : '#0B0F18',
            opacity: pressed ? 0.72 : 1,
          },
        ]}>
        <View
          style={[
            styles.firstHeadrest,
            { backgroundColor: selected ? '#F59E0B' : '#475569' },
          ]}
        />
        <View
          style={[
            styles.firstSeatBody,
            { backgroundColor: selected ? '#D97706' : '#1E293B' },
          ]}>
          <ThemedText style={styles.seatCodeWhite}>{seatId}</ThemedText>
        </View>
      </Pressable>
    );
  }

  function renderBusinessSeat(seatId: string) {
    const selected = selectedSeat === seatId;
    return (
      <Pressable
        key={seatId}
        accessibilityRole="radio"
        accessibilityLabel={`${seatId} 비즈니스 클래스 ${seatPositionLabel(seatId)}`}
        accessibilityState={{ selected }}
        onPress={() => onSelectSeat(seatId)}
        style={({ pressed }) => [
          styles.bizSeat,
          {
            backgroundColor: selected ? '#2563EB' : '#172554',
            borderColor: selected ? '#60A5FA' : '#2E4583',
            opacity: pressed ? 0.72 : 1,
          },
        ]}>
        <ThemedText style={styles.bizSeatText}>{seatId}</ThemedText>
      </Pressable>
    );
  }

  function renderEconomySeat(seatId: string, preferred = false) {
    const selected = selectedSeat === seatId;
    return (
      <Pressable
        key={seatId}
        accessibilityRole="radio"
        accessibilityLabel={`${seatId} 이코노미 클래스 ${seatPositionLabel(seatId)}`}
        accessibilityState={{ selected }}
        onPress={() => onSelectSeat(seatId)}
        style={({ pressed }) => [
          styles.ecoSeat,
          {
            backgroundColor: selected
              ? '#0EA5E9'
              : preferred
                ? '#132238'
                : '#0C111C',
            borderColor: selected
              ? '#7DD3FC'
              : preferred
                ? '#38BDF8'
                : '#334155',
            opacity: pressed ? 0.72 : 1,
          },
        ]}>
        <ThemedText
          style={[
            styles.ecoSeatText,
            { color: selected ? '#FFFFFF' : preferred ? '#7DD3FC' : '#CBD5E1' },
          ]}>
          {seatId.slice(-1)}
        </ThemedText>
      </Pressable>
    );
  }

  return (
    <View style={styles.cabinCard}>
      {/* 상단 제목 + 클래스 범례 */}
      <View style={styles.cabinHeader}>
        <View style={styles.cabinTitleRow}>
          <Armchair size={15} color="#94A3B8" strokeWidth={2} />
          <ThemedText type="smallBold" style={{ color: '#F8FAFC' }}>
            기내 좌석 배치도
          </ThemedText>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#D97706' }]} />
            <ThemedText type="small" style={styles.legendText}>
              F 퍼스트
            </ThemedText>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#2563EB' }]} />
            <ThemedText type="small" style={styles.legendText}>
              C 비즈니스
            </ThemedText>
          </View>
          <View style={styles.legendItem}>
            <View
              style={[
                styles.legendDot,
                { backgroundColor: '#0C111C', borderWidth: 1, borderColor: '#38BDF8' },
              ]}
            />
            <ThemedText type="small" style={styles.legendText}>
              Y 이코노미
            </ThemedText>
          </View>
        </View>
      </View>

      <ThemedText type="small" style={styles.selectedSummary}>
        선택 좌석: {selectedSeat} · {seatClassLabel(selectedSeat)} · {seatPositionLabel(selectedSeat)}
      </ThemedText>

      {/* 스크롤 가능한 블랙 테마 샤프 여객기 좌석 맵 */}
      <ScrollView
        nestedScrollEnabled
        onLayout={(e) => {
          const w = Math.floor(e.nativeEvent.layout.width);
          if (w > 0 && Math.abs(w - scrollAreaWidth) > 2) {
            setScrollAreaWidth(w);
          }
        }}
        style={[styles.planeScroll, showFullWings && styles.planeScrollDesktop]}
        contentContainerStyle={styles.planeScrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.planeAssembly, { width: assemblyWidth }]}>
          {/* 1. 샤프한 유선형 기수 (Pointed Ogive Nose + 4분할 조종석 창) */}
          <View style={styles.noseSvgWrap}>
            <Svg width={250} height={148} viewBox="0 0 250 148">
              <Path
                d="M 1 148 C 3 92, 42 42, 108 10 Q 125 1 142 10 C 208 42, 247 92, 249 148 Z"
                fill={hullFill}
                stroke={hullStroke}
                strokeWidth={1.5}
              />
              {/* 기수 레이돔 미세 라인 */}
              <Path
                d="M 96 24 Q 125 18 154 24"
                fill="none"
                stroke="#253046"
                strokeWidth={1}
              />
              {/* 4분할 샤프 조종석 유리창 */}
              <Path
                d="M 74 72 L 101 52 L 106 63 L 83 80 Z"
                fill={cockpitGlass}
                stroke={cockpitFrame}
                strokeWidth={1}
              />
              <Path
                d="M 105 50 L 123 43 L 123 58 L 109 62 Z"
                fill={cockpitGlass}
                stroke={cockpitFrame}
                strokeWidth={1}
              />
              <Path
                d="M 127 43 L 145 50 L 141 62 L 127 58 Z"
                fill={cockpitGlass}
                stroke={cockpitFrame}
                strokeWidth={1}
              />
              <Path
                d="M 149 52 L 176 72 L 167 80 L 144 63 Z"
                fill={cockpitGlass}
                stroke={cockpitFrame}
                strokeWidth={1}
              />
            </Svg>
          </View>

          {/* 2. 동체 + 후퇴익 주날개 & 엔진 나셀 */}
          <View style={[styles.fuselageOuter, { width: assemblyWidth }]}>
            {showFullWings ? (
              <>
                {/* 데스크톱 전체 주날개 (왼쪽 후퇴익 + 레이크드 윙팁 + GE90 엔진 + 항법등) */}
                <View pointerEvents="none" style={[styles.wingLeftFull, { left: 1 }]}>
                  <Svg width={fullWingWidth} height={340} viewBox={`0 0 ${fullWingWidth} 340`}>
                    {/* 주날개 몸체 (후퇴익 + 레이크드 윙팁 + 인보드 예후디) */}
                    <Path
                      d={`M ${fullWingWidth} 0 L ${Math.round(fullWingWidth * 0.1)} 172 L 2 214 L 8 228 L ${Math.round(fullWingWidth * 0.56)} 214 L ${fullWingWidth} 244 Z`}
                      fill={wingFill}
                      stroke={hullStroke}
                      strokeWidth={1.3}
                    />
                    {/* 앞전 슬랫 라인 */}
                    <Line
                      x1={fullWingWidth - 4}
                      y1={16}
                      x2={Math.round(fullWingWidth * 0.14)}
                      y2={178}
                      stroke="#232E45"
                      strokeWidth={1}
                    />
                    {/* 뒷전 플랩 / 에일러론 분할선 */}
                    <Path
                      d={`M ${Math.round(fullWingWidth * 0.12)} 208 L ${Math.round(fullWingWidth * 0.56)} 196 L ${fullWingWidth - 4} 222`}
                      fill="none"
                      stroke="#232E45"
                      strokeWidth={1}
                    />
                    {/* 플랩 트랙 페어링 (3개) */}
                    {[0.32, 0.52, 0.72].map((ratio) => {
                      const fx = Math.round(fullWingWidth * ratio);
                      const fy = ratio < 0.56 ? Math.round(218 - ratio * 16) : Math.round(210 + (ratio - 0.56) * 58);
                      return (
                        <Rect
                          key={`fl-${ratio}`}
                          x={fx - 2}
                          y={fy}
                          width={4}
                          height={16}
                          rx={2}
                          fill="#1E293B"
                          stroke={hullStroke}
                          strokeWidth={0.8}
                        />
                      );
                    })}
                    {/* 엔진 파일론 */}
                    <Rect
                      x={Math.round(fullWingWidth * 0.66) - 4}
                      y={66}
                      width={8}
                      height={54}
                      rx={2}
                      fill="#192336"
                      stroke={hullStroke}
                      strokeWidth={0.9}
                    />
                    {/* 왼쪽 대형 터보팬 제트 엔진 나셀 */}
                    <Rect
                      x={Math.round(fullWingWidth * 0.66) - 12}
                      y={38}
                      width={24}
                      height={56}
                      rx={10}
                      fill={engineFill}
                      stroke={hullStroke}
                      strokeWidth={1.2}
                    />
                    {/* 엔진 흡기구 링 */}
                    <Rect
                      x={Math.round(fullWingWidth * 0.66) - 9}
                      y={40}
                      width={18}
                      height={6}
                      rx={3}
                      fill="#0B0F18"
                      stroke="#475569"
                      strokeWidth={0.8}
                    />
                    {/* 엔진 배기 노즐 */}
                    <Path
                      d={`M ${Math.round(fullWingWidth * 0.66) - 7} 94 L ${Math.round(fullWingWidth * 0.66) + 7} 94 L ${Math.round(fullWingWidth * 0.66) + 4} 106 L ${Math.round(fullWingWidth * 0.66) - 4} 106 Z`}
                      fill="#0F172A"
                      stroke={hullStroke}
                      strokeWidth={0.9}
                    />
                    {/* 좌현 적색 항법등 */}
                    <Circle cx={5} cy={216} r={2.5} fill="#EF4444" />
                  </Svg>
                </View>

                {/* 데스크톱 전체 주날개 (오른쪽 후퇴익 + 레이크드 윙팁 + GE90 엔진 + 항법등) */}
                <View pointerEvents="none" style={[styles.wingRightFull, { right: 1 }]}>
                  <Svg width={fullWingWidth} height={340} viewBox={`0 0 ${fullWingWidth} 340`}>
                    {/* 주날개 몸체 */}
                    <Path
                      d={`M 0 0 L ${Math.round(fullWingWidth * 0.9)} 172 L ${fullWingWidth - 2} 214 L ${fullWingWidth - 8} 228 L ${Math.round(fullWingWidth * 0.44)} 214 L 0 244 Z`}
                      fill={wingFill}
                      stroke={hullStroke}
                      strokeWidth={1.3}
                    />
                    {/* 앞전 슬랫 라인 */}
                    <Line
                      x1={4}
                      y1={16}
                      x2={Math.round(fullWingWidth * 0.86)}
                      y2={178}
                      stroke="#232E45"
                      strokeWidth={1}
                    />
                    {/* 뒷전 플랩 / 에일러론 분할선 */}
                    <Path
                      d={`M ${Math.round(fullWingWidth * 0.88)} 208 L ${Math.round(fullWingWidth * 0.44)} 196 L 4 222`}
                      fill="none"
                      stroke="#232E45"
                      strokeWidth={1}
                    />
                    {/* 플랩 트랙 페어링 (3개) */}
                    {[0.32, 0.52, 0.72].map((ratio) => {
                      const fx = fullWingWidth - Math.round(fullWingWidth * ratio);
                      const fy = ratio < 0.56 ? Math.round(218 - ratio * 16) : Math.round(210 + (ratio - 0.56) * 58);
                      return (
                        <Rect
                          key={`fr-${ratio}`}
                          x={fx - 2}
                          y={fy}
                          width={4}
                          height={16}
                          rx={2}
                          fill="#1E293B"
                          stroke={hullStroke}
                          strokeWidth={0.8}
                        />
                      );
                    })}
                    {/* 엔진 파일론 */}
                    <Rect
                      x={fullWingWidth - Math.round(fullWingWidth * 0.66) - 4}
                      y={66}
                      width={8}
                      height={54}
                      rx={2}
                      fill="#192336"
                      stroke={hullStroke}
                      strokeWidth={0.9}
                    />
                    {/* 오른쪽 대형 터보팬 제트 엔진 나셀 */}
                    <Rect
                      x={fullWingWidth - Math.round(fullWingWidth * 0.66) - 12}
                      y={38}
                      width={24}
                      height={56}
                      rx={10}
                      fill={engineFill}
                      stroke={hullStroke}
                      strokeWidth={1.2}
                    />
                    {/* 엔진 흡기구 링 */}
                    <Rect
                      x={fullWingWidth - Math.round(fullWingWidth * 0.66) - 9}
                      y={40}
                      width={18}
                      height={6}
                      rx={3}
                      fill="#0B0F18"
                      stroke="#475569"
                      strokeWidth={0.8}
                    />
                    {/* 엔진 배기 노즐 */}
                    <Path
                      d={`M ${fullWingWidth - Math.round(fullWingWidth * 0.66) - 7} 94 L ${fullWingWidth - Math.round(fullWingWidth * 0.66) + 7} 94 L ${fullWingWidth - Math.round(fullWingWidth * 0.66) + 4} 106 L ${fullWingWidth - Math.round(fullWingWidth * 0.66) - 4} 106 Z`}
                      fill="#0F172A"
                      stroke={hullStroke}
                      strokeWidth={0.9}
                    />
                    {/* 우현 녹색 항법등 */}
                    <Circle cx={fullWingWidth - 5} cy={216} r={2.5} fill="#22C55E" />
                  </Svg>
                </View>
              </>
            ) : (
              <>
                {/* 모바일 컴팩트 주날개 + 제트 엔진 */}
                <View pointerEvents="none" style={styles.wingLeft}>
                  <Svg width={44} height={300} viewBox="0 0 44 300">
                    <Path
                      d="M 44 0 L 2 108 L 2 132 L 44 270 Z"
                      fill={wingFill}
                      stroke={hullStroke}
                      strokeWidth={1.2}
                    />
                    <Line x1={12} y1={134} x2={42} y2={236} stroke="#232E45" strokeWidth={1} />
                    <Rect
                      x={14}
                      y={52}
                      width={15}
                      height={38}
                      rx={6}
                      fill={engineFill}
                      stroke={hullStroke}
                      strokeWidth={1.1}
                    />
                  </Svg>
                </View>
                <View pointerEvents="none" style={styles.wingRight}>
                  <Svg width={44} height={300} viewBox="0 0 44 300">
                    <Path
                      d="M 0 0 L 42 108 L 42 132 L 0 270 Z"
                      fill={wingFill}
                      stroke={hullStroke}
                      strokeWidth={1.2}
                    />
                    <Line x1={32} y1={134} x2={2} y2={236} stroke="#232E45" strokeWidth={1} />
                    <Rect
                      x={15}
                      y={52}
                      width={15}
                      height={38}
                      rx={6}
                      fill={engineFill}
                      stroke={hullStroke}
                      strokeWidth={1.1}
                    />
                  </Svg>
                </View>
              </>
            )}

            {/* 동체 내부 객실 (블랙 테마) */}
            <View
              style={[
                styles.fuselageBody,
                { backgroundColor: hullFill, borderColor: hullStroke },
              ]}>
              <View style={styles.facilityCenterRow}>
                <FacilityPill isGalley />
                <FacilityPill label="WC" />
              </View>
              <ExitRow />

              {/* ── F: 퍼스트 클래스 (1–2열, 1-2-1) ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.classBadgeRow}>
                  <View style={styles.classLine} />
                  <ThemedText style={[styles.classTagText, { color: '#F59E0B' }]}>
                    F · FIRST
                  </ThemedText>
                  <View style={styles.classLine} />
                </View>

                <View style={styles.firstHeaderRow}>
                  <ThemedText style={styles.colHeadLabel}>A</ThemedText>
                  <View style={styles.firstCenterCols}>
                    <ThemedText style={styles.colHeadLabel}>D</ThemedText>
                    <ThemedText style={styles.colHeadLabel}>E</ThemedText>
                  </View>
                  <ThemedText style={styles.colHeadLabel}>J</ThemedText>
                </View>

                {FIRST_ROWS.map((row) => (
                  <View key={`f-${row}`} style={styles.rowWrap}>
                    <ThemedText style={styles.rowNumLeft}>{row}</ThemedText>
                    <View style={styles.firstRowInner}>
                      {renderFirstSeat(`${row}A`)}
                      <View style={styles.firstCenterCols}>
                        {renderFirstSeat(`${row}D`)}
                        {renderFirstSeat(`${row}E`)}
                      </View>
                      {renderFirstSeat(`${row}J`)}
                    </View>
                  </View>
                ))}
              </View>

              {/* ── C: 비즈니스 클래스 앞 구역 (7–8열, 2-3-2) ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.classBadgeRow}>
                  <View style={styles.classLine} />
                  <ThemedText style={[styles.classTagText, { color: '#60A5FA' }]}>
                    C · BUSINESS
                  </ThemedText>
                  <View style={styles.classLine} />
                </View>

                <View style={styles.bizHeaderRow}>
                  <View style={styles.bizSidePair}>
                    <ThemedText style={styles.colHeadSmall}>A</ThemedText>
                    <ThemedText style={styles.colHeadSmall}>B</ThemedText>
                  </View>
                  <View style={styles.bizCenterTri}>
                    <ThemedText style={styles.colHeadSmall}>D</ThemedText>
                    <ThemedText style={styles.colHeadSmall}>E</ThemedText>
                    <ThemedText style={styles.colHeadSmall}>F</ThemedText>
                  </View>
                  <View style={styles.bizSidePair}>
                    <ThemedText style={styles.colHeadSmall}>H</ThemedText>
                    <ThemedText style={styles.colHeadSmall}>J</ThemedText>
                  </View>
                </View>

                {BUSINESS_FRONT_ROWS.map((row) => (
                  <View key={`bf-${row}`} style={styles.rowWrap}>
                    <ThemedText style={styles.rowNumLeft}>{row}</ThemedText>
                    <View style={styles.bizRowInner}>
                      <View style={styles.bizSidePair}>
                        {renderBusinessSeat(`${row}A`)}
                        {renderBusinessSeat(`${row}B`)}
                      </View>
                      <View style={[styles.bizCenterTri, styles.bizCenterStagger]}>
                        {renderBusinessSeat(`${row}D`)}
                        {renderBusinessSeat(`${row}E`)}
                        {renderBusinessSeat(`${row}F`)}
                      </View>
                      <View style={styles.bizSidePair}>
                        {renderBusinessSeat(`${row}H`)}
                        {renderBusinessSeat(`${row}J`)}
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              <ExitRow />
              <View style={styles.facilitySpreadRow}>
                <FacilityPill label="WC" />
                <FacilityPill isGalley />
                <FacilityPill label="WC" />
              </View>

              {/* ── C: 비즈니스 클래스 뒤 구역 (9–15열, 2-3-2) ── */}
              <View style={styles.sectionBlock}>
                {BUSINESS_REAR_ROWS.map((row) => (
                  <View key={`br-${row}`} style={styles.rowWrap}>
                    <ThemedText style={styles.rowNumLeft}>{row}</ThemedText>
                    <View style={styles.bizRowInner}>
                      <View style={styles.bizSidePair}>
                        {renderBusinessSeat(`${row}A`)}
                        {renderBusinessSeat(`${row}B`)}
                      </View>
                      <View style={[styles.bizCenterTri, styles.bizCenterStagger]}>
                        {renderBusinessSeat(`${row}D`)}
                        {renderBusinessSeat(`${row}E`)}
                        {renderBusinessSeat(`${row}F`)}
                      </View>
                      <View style={styles.bizSidePair}>
                        {renderBusinessSeat(`${row}H`)}
                        {renderBusinessSeat(`${row}J`)}
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              <ExitRow />

              {/* ── Y: 이코노미 클래스 앞 구역 (28–40열, 3-3-3) ── */}
              <View style={styles.sectionBlock}>
                <View style={styles.classBadgeRow}>
                  <View style={styles.classLine} />
                  <ThemedText style={[styles.classTagText, { color: '#38BDF8' }]}>
                    Y · ECONOMY
                  </ThemedText>
                  <View style={styles.classLine} />
                </View>

                <View style={styles.ecoHeaderRow}>
                  <View style={styles.ecoGroup}>
                    <ThemedText style={styles.colHeadTiny}>A</ThemedText>
                    <ThemedText style={styles.colHeadTiny}>B</ThemedText>
                    <ThemedText style={styles.colHeadTiny}>C</ThemedText>
                  </View>
                  <View style={styles.ecoGroup}>
                    <ThemedText style={styles.colHeadTiny}>D</ThemedText>
                    <ThemedText style={styles.colHeadTiny}>E</ThemedText>
                    <ThemedText style={styles.colHeadTiny}>F</ThemedText>
                  </View>
                  <View style={styles.ecoGroup}>
                    <ThemedText style={styles.colHeadTiny}>G</ThemedText>
                    <ThemedText style={styles.colHeadTiny}>H</ThemedText>
                    <ThemedText style={styles.colHeadTiny}>J</ThemedText>
                  </View>
                </View>

                {ECONOMY_FRONT_ROWS.map((row) => {
                  const preferred = row <= 31;
                  return (
                    <View key={`ef-${row}`} style={styles.rowWrap}>
                      <ThemedText style={styles.rowNumLeft}>{row}</ThemedText>
                      <View style={styles.ecoRowInner}>
                        <View style={styles.ecoGroup}>
                          {renderEconomySeat(`${row}A`, preferred)}
                          {renderEconomySeat(`${row}B`, preferred)}
                          {renderEconomySeat(`${row}C`, preferred)}
                        </View>
                        <View style={styles.ecoGroup}>
                          {renderEconomySeat(`${row}D`, preferred)}
                          {renderEconomySeat(`${row}E`, preferred)}
                          {renderEconomySeat(`${row}F`, preferred)}
                        </View>
                        <View style={styles.ecoGroup}>
                          {renderEconomySeat(`${row}G`, preferred)}
                          {renderEconomySeat(`${row}H`, preferred)}
                          {renderEconomySeat(`${row}J`, preferred)}
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>

              <View style={styles.facilitySpreadRow}>
                <FacilityPill label="WC" />
                <FacilityPill isGalley />
                <FacilityPill label="WC" />
              </View>
              <ExitRow />

              {/* ── Y: 이코노미 클래스 뒤 구역 (41–51열 3-3-3, 52–53열 2-3-2) ── */}
              <View style={styles.sectionBlock}>
                {ECONOMY_REAR_ROWS.map((row) => (
                  <View key={`er-${row}`} style={styles.rowWrap}>
                    <ThemedText style={styles.rowNumLeft}>{row}</ThemedText>
                    <View style={styles.ecoRowInner}>
                      <View style={styles.ecoGroup}>
                        {renderEconomySeat(`${row}A`)}
                        {renderEconomySeat(`${row}B`)}
                        {renderEconomySeat(`${row}C`)}
                      </View>
                      <View style={styles.ecoGroup}>
                        {renderEconomySeat(`${row}D`)}
                        {renderEconomySeat(`${row}E`)}
                        {renderEconomySeat(`${row}F`)}
                      </View>
                      <View style={styles.ecoGroup}>
                        {renderEconomySeat(`${row}G`)}
                        {renderEconomySeat(`${row}H`)}
                        {renderEconomySeat(`${row}J`)}
                      </View>
                    </View>
                  </View>
                ))}

                {ECONOMY_TAIL_ROWS.map((row) => (
                  <View key={`et-${row}`} style={styles.rowWrap}>
                    <ThemedText style={styles.rowNumLeft}>{row}</ThemedText>
                    <View style={styles.ecoRowInner}>
                      <View style={styles.ecoTailSide}>
                        {renderEconomySeat(`${row}A`)}
                        {renderEconomySeat(`${row}B`)}
                      </View>
                      <View style={styles.ecoGroup}>
                        {renderEconomySeat(`${row}D`)}
                        {renderEconomySeat(`${row}E`)}
                        {renderEconomySeat(`${row}F`)}
                      </View>
                      <View style={styles.ecoTailSide}>
                        {renderEconomySeat(`${row}H`)}
                        {renderEconomySeat(`${row}J`)}
                      </View>
                    </View>
                  </View>
                ))}
              </View>

              <ExitRow />
              <View style={styles.facilitySpreadRow}>
                <FacilityPill label="WC" />
                <FacilityPill isGalley />
                <FacilityPill label="WC" />
              </View>
            </View>
          </View>

          {/* 3. 샤프한 테이퍼드 꼬리 + 후퇴 수평 꼬리 날개 + 수직 꼬리 날개 */}
          <View style={styles.tailSvgWrap}>
            <Svg width={tailWidth} height={116} viewBox={`0 0 ${tailWidth} 116`}>
              {/* 왼쪽 수평 꼬리 날개 */}
              <Path
                d={`M ${tailCx - 34} 44 L ${tailCx - tailWingOut} 90 L ${tailCx - tailWingOut} 104 L ${tailCx - 18} 86 Z`}
                fill={wingFill}
                stroke={hullStroke}
                strokeWidth={1.2}
              />
              {/* 오른쪽 수평 꼬리 날개 */}
              <Path
                d={`M ${tailCx + 34} 44 L ${tailCx + tailWingOut} 90 L ${tailCx + tailWingOut} 104 L ${tailCx + 18} 86 Z`}
                fill={wingFill}
                stroke={hullStroke}
                strokeWidth={1.2}
              />
              {/* 뾰족하게 좁아지는 테이퍼드 꼬리 동체 */}
              <Path
                d={`M ${tailCx - 124} 0 C ${tailCx - 116} 42, ${tailCx - 68} 86, ${tailCx - 4} 112 Q ${tailCx} 114 ${tailCx + 4} 112 C ${tailCx + 68} 86, ${tailCx + 116} 42, ${tailCx + 124} 0 Z`}
                fill={hullFill}
                stroke={hullStroke}
                strokeWidth={1.5}
              />
              {/* 중앙 수직 꼬리 날개 능선 */}
              <Path
                d={`M ${tailCx} 36 L ${tailCx - 4} 108 L ${tailCx} 112 L ${tailCx + 4} 108 Z`}
                fill="#1E293B"
                stroke={hullStroke}
                strokeWidth={1}
              />
            </Svg>
          </View>
        </View>
      </ScrollView>
    </View>
  );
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
  cabinCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1E2638',
    backgroundColor: '#07090F',
    padding: Spacing.three,
    gap: Spacing.two,
  },
  cabinHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  cabinTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 3,
  },
  legendText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  selectedSummary: {
    fontSize: 12,
    color: '#94A3B8',
  },
  planeScroll: {
    maxHeight: 430,
  },
  planeScrollDesktop: {
    maxHeight: 540,
  },
  planeScrollContent: {
    alignItems: 'center',
    paddingVertical: Spacing.one,
  },
  planeAssembly: {
    alignItems: 'center',
    width: 312,
  },
  noseSvgWrap: {
    marginBottom: -1,
    alignItems: 'center',
  },
  fuselageOuter: {
    position: 'relative',
    width: 312,
    alignItems: 'center',
  },
  wingLeft: {
    position: 'absolute',
    left: -12,
    top: 350,
    zIndex: 1,
  },
  wingRight: {
    position: 'absolute',
    right: -12,
    top: 350,
    zIndex: 1,
  },
  wingLeftFull: {
    position: 'absolute',
    top: 340,
    zIndex: 1,
  },
  wingRightFull: {
    position: 'absolute',
    top: 340,
    zIndex: 1,
  },
  fuselageBody: {
    width: 248,
    zIndex: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 8,
  },
  tailSvgWrap: {
    marginTop: -1,
    alignItems: 'center',
  },
  exitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginVertical: 2,
  },
  exitBadge: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 3,
  },
  exitText: {
    color: '#FFFFFF',
    fontSize: 8,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  facilityCenterRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  facilitySpreadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginVertical: 2,
  },
  facilityBox: {
    minWidth: 32,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 5,
    backgroundColor: '#1A2233',
    borderWidth: 1,
    borderColor: '#283349',
    alignItems: 'center',
    justifyContent: 'center',
  },
  facilityText: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '800',
  },
  sectionBlock: {
    gap: 5,
  },
  classBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 2,
  },
  classLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#253046',
  },
  classTagText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowNumLeft: {
    width: 16,
    fontSize: 9,
    lineHeight: 12,
    color: '#64748B',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  // First Class (1-2-1)
  firstHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 24,
    paddingRight: 4,
  },
  firstRowInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 2,
  },
  firstCenterCols: {
    flexDirection: 'row',
    gap: 6,
  },
  firstSuiteFrame: {
    width: 34,
    padding: 3,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
  },
  firstHeadrest: {
    width: 22,
    height: 4,
    borderRadius: 2,
  },
  firstSeatBody: {
    width: 26,
    height: 24,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatCodeWhite: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  colHeadLabel: {
    width: 34,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    color: '#94A3B8',
  },
  // Business Class (2-3-2)
  bizHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 2,
  },
  bizRowInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 2,
  },
  bizSidePair: {
    flexDirection: 'row',
    gap: 3,
  },
  bizCenterTri: {
    flexDirection: 'row',
    gap: 3,
  },
  bizCenterStagger: {
    marginTop: 4,
  },
  bizSeat: {
    width: 24,
    height: 22,
    borderRadius: 5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bizSeatText: {
    color: '#FFFFFF',
    fontSize: 8,
    lineHeight: 10,
    fontWeight: '800',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  colHeadSmall: {
    width: 24,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
    color: '#94A3B8',
  },
  // Economy Class (3-3-3)
  ecoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 2,
  },
  ecoRowInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 2,
  },
  ecoGroup: {
    flexDirection: 'row',
    gap: 2.5,
  },
  ecoTailSide: {
    width: 60,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 3,
  },
  ecoSeat: {
    width: 18.5,
    height: 18,
    borderRadius: 3.5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ecoSeatText: {
    fontSize: 8,
    lineHeight: 10,
    fontWeight: '700',
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  colHeadTiny: {
    width: 18.5,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
    color: '#94A3B8',
  },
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
