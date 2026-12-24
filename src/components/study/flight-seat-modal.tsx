import {
  Accessibility,
  Armchair,
  Baby,
  Users,
  Utensils,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import { seatClassLabel, seatPositionLabel } from './flight-boarding';

type CabinFilter = 'all' | 'F' | 'J' | 'W' | 'Y';

type EconomyRowSpec = {
  row: number;
  left: readonly (string | null)[];
  center: readonly (string | null)[];
  right: readonly (string | null)[];
};

// 에미레이트 항공 스타일 B777-300ER 4클래스 (328석)
// F 퍼스트 스위트(1-2-1, 8석) · J 비즈니스(1-2-1, 38석) · W 프리미엄 이코노미(2-4-2, 24석) · Y 이코노미(3-4-3, 258석)
const FIRST_ROWS = [1, 2] as const;

const BUSINESS_FRONT_ROWS = [6, 7, 8, 9] as const;
const BUSINESS_REAR_ROWS: readonly {
  row: number;
  left: string | null;
  center: readonly string[];
  right: string | null;
}[] = [
  { row: 10, left: 'A', center: ['E', 'F'], right: 'K' },
  { row: 11, left: 'A', center: ['E', 'F'], right: 'K' },
  { row: 12, left: 'A', center: ['E', 'F'], right: 'K' },
  { row: 13, left: 'A', center: ['E', 'F'], right: 'K' },
  { row: 14, left: 'A', center: ['E', 'F'], right: 'K' },
  { row: 15, left: null, center: ['E', 'F'], right: null },
];

const PREMIUM_ROWS = [17, 18, 19] as const;

const ECONOMY_ZONE1_ROWS: readonly EconomyRowSpec[] = [
  ...[24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34].map((row) => ({
    row,
    left: ['A', 'B', 'C'] as const,
    center: ['D', 'E', 'F', 'G'] as const,
    right: ['H', 'J', 'K'] as const,
  })),
  {
    row: 35,
    left: [null, null, null],
    center: ['D', 'E', 'F', 'G'],
    right: [null, null, null],
  },
];

const ECONOMY_ZONE2_ROWS: readonly EconomyRowSpec[] = [
  ...[37, 38, 39, 40, 41, 42, 43, 44, 45].map((row) => ({
    row,
    left: ['A', 'B', 'C'] as const,
    center: ['D', 'E', 'F', 'G'] as const,
    right: ['H', 'J', 'K'] as const,
  })),
  ...[46, 47, 48, 49].map((row) => ({
    row,
    left: ['A', 'B', null] as const,
    center: ['D', 'E', 'F', 'G'] as const,
    right: [null, 'J', 'K'] as const,
  })),
];

const CABIN_FILTERS: readonly { key: CabinFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'F', label: '퍼스트' },
  { key: 'J', label: '비즈니스' },
  { key: 'W', label: '프리미엄' },
  { key: 'Y', label: '이코노미' },
];

type Props = {
  visible: boolean;
  selectedSeat: string;
  onSelectSeat: (seat: string) => void;
  onClose: () => void;
};

/**
 * 에미레이트 항공 스타일 B777-300ER 4클래스
 * (퍼스트 스위트 F · 비즈니스 J · 프리미엄 이코노미 W · 이코노미 Y) 좌석 배치도 선택 팝업.
 */
export function FlightSeatModal({ visible, selectedSeat, onSelectSeat, onClose }: Props) {
  const theme = useTheme();
  const { resolvedScheme } = useThemeMode();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const [filter, setFilter] = useState<CabinFilter>('all');

  const isDark = resolvedScheme === 'dark';
  const hullBg = isDark ? '#141923' : '#F2F5FA';
  const hullStroke = isDark ? '#2D374B' : '#CBD5E1';
  const wingFill = isDark ? '#192130' : '#E8EEF6';
  const cockpitGlass = isDark ? '#28344A' : '#CBD5E1';

  // 클래스별 에미레이트 시그니처 + 멀어서 블루 조화 톤
  const firstFill = isDark ? '#2E2718' : '#FBF4E2';
  const firstBorder = isDark ? '#B7923E' : '#C9A246';
  const firstAccent = isDark ? '#4B3E22' : '#EFE0B8';

  const bizFill = isDark ? '#192944' : '#DCEBFE';
  const bizBorder = isDark ? '#3B82F6' : '#3B82F6';
  const bizAccent = isDark ? '#233B63' : '#BFDBFE';

  const premFill = isDark ? '#263042' : '#E9EFF7';
  const premBorder = isDark ? '#64748B' : '#64748B';
  const premAccent = isDark ? '#334155' : '#CBD5E1';

  const ecoFill = isDark ? '#1F2C3F' : '#DCE7F2';
  const ecoBorder = isDark ? '#3B516E' : '#8BA4B8';
  const ecoAccent = isDark ? '#2B3E57' : '#BDD1E4';

  const seatSelectedBg = isDark ? '#3B82F6' : '#1D4ED8';
  const seatSelectedBorder = isDark ? '#93C5FD' : '#1E40AF';

  const facilityBg = isDark ? '#334155' : '#64748B';
  const facilityIconColor = '#FFFFFF';
  const bassinetColor = isDark ? '#7DD3FC' : '#2563EB';
  const colLabelColor = isDark ? '#94A3B8' : '#475569';
  const rowNumColor = isDark ? '#94A3B8' : '#475569';
  const exitBg = '#E05219';

  const scrollMaxHeight = Math.max(300, Math.min(540, windowHeight - 295));
  const showWideWings = windowWidth >= 480;
  const wingW = showWideWings ? 72 : 20;
  const fuselageW = 282;
  const assemblyW = fuselageW + wingW * 2;

  function renderFirstSuite(seatId: string) {
    const selected = selectedSeat === seatId;
    return (
      <Pressable
        key={seatId}
        accessibilityRole="radio"
        accessibilityLabel={`${seatId} 퍼스트 클래스 ${seatPositionLabel(seatId)}`}
        accessibilityState={{ selected }}
        onPress={() => onSelectSeat(seatId)}
        style={({ pressed }) => [
          styles.firstSuite,
          {
            backgroundColor: selected ? seatSelectedBg : firstFill,
            borderColor: selected ? seatSelectedBorder : firstBorder,
            opacity: pressed ? 0.74 : 1,
          },
        ]}>
        <View
          style={[
            styles.firstSuiteConsole,
            { backgroundColor: selected ? 'rgba(255,255,255,0.34)' : firstAccent },
          ]}
        />
        <View style={styles.firstSuiteBody}>
          <View
            style={[
              styles.suiteWall,
              { backgroundColor: selected ? 'rgba(255,255,255,0.42)' : firstAccent },
            ]}
          />
          <ThemedText
            style={[
              styles.seatTextLarge,
              { color: selected ? '#FFFFFF' : isDark ? '#F5DFA4' : '#6B4E16' },
            ]}>
            {seatId}
          </ThemedText>
          <View
            style={[
              styles.suiteWall,
              { backgroundColor: selected ? 'rgba(255,255,255,0.42)' : firstAccent },
            ]}
          />
        </View>
      </Pressable>
    );
  }

  function renderBusinessPod(seatId: string | null, spacerKey: string) {
    if (!seatId) {
      return <View key={spacerKey} style={styles.bizPodSpacer} />;
    }
    const selected = selectedSeat === seatId;
    return (
      <Pressable
        key={seatId}
        accessibilityRole="radio"
        accessibilityLabel={`${seatId} 비즈니스 클래스 ${seatPositionLabel(seatId)}`}
        accessibilityState={{ selected }}
        onPress={() => onSelectSeat(seatId)}
        style={({ pressed }) => [
          styles.bizPod,
          {
            backgroundColor: selected ? seatSelectedBg : bizFill,
            borderColor: selected ? seatSelectedBorder : bizBorder,
            opacity: pressed ? 0.74 : 1,
          },
        ]}>
        <View
          style={[
            styles.bizFootwell,
            { backgroundColor: selected ? 'rgba(255,255,255,0.34)' : bizAccent },
          ]}
        />
        <ThemedText
          style={[
            styles.seatTextMid,
            { color: selected ? '#FFFFFF' : isDark ? '#DBEAFE' : '#1E3A8A' },
          ]}>
          {seatId}
        </ThemedText>
      </Pressable>
    );
  }

  function renderPremiumSeat(seatId: string) {
    const selected = selectedSeat === seatId;
    return (
      <Pressable
        key={seatId}
        accessibilityRole="radio"
        accessibilityLabel={`${seatId} 프리미엄 이코노미 ${seatPositionLabel(seatId)}`}
        accessibilityState={{ selected }}
        onPress={() => onSelectSeat(seatId)}
        style={({ pressed }) => [
          styles.premSeat,
          {
            backgroundColor: selected ? seatSelectedBg : premFill,
            borderColor: selected ? seatSelectedBorder : premBorder,
            opacity: pressed ? 0.74 : 1,
          },
        ]}>
        <View
          style={[
            styles.premHeadrest,
            { backgroundColor: selected ? 'rgba(255,255,255,0.34)' : premAccent },
          ]}
        />
        <ThemedText
          style={[
            styles.seatTextPrem,
            { color: selected ? '#FFFFFF' : isDark ? '#E2E8F0' : '#1E293B' },
          ]}>
          {seatId.slice(-1)}
        </ThemedText>
      </Pressable>
    );
  }

  function renderEconomySeat(row: number, col: string | null, idx: number) {
    if (!col) {
      return <View key={`empty-${row}-${idx}`} style={styles.ecoSeatSpacer} />;
    }
    const seatId = `${row}${col}`;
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
            backgroundColor: selected ? seatSelectedBg : ecoFill,
            borderColor: selected ? seatSelectedBorder : ecoBorder,
            opacity: pressed ? 0.74 : 1,
          },
        ]}>
        <View
          style={[
            styles.ecoBackBar,
            { backgroundColor: selected ? 'rgba(255,255,255,0.36)' : ecoAccent },
          ]}
        />
        <ThemedText
          style={[
            styles.seatTextSmall,
            { color: selected ? '#FFFFFF' : isDark ? '#CBD5E1' : '#334155' },
          ]}>
          {col}
        </ThemedText>
      </Pressable>
    );
  }

  function renderExitRow() {
    return (
      <View style={styles.exitRow}>
        <View style={[styles.exitPill, { backgroundColor: exitBg }]}>
          <ThemedText style={styles.exitText}>EXIT</ThemedText>
        </View>
        <View style={[styles.exitPill, { backgroundColor: exitBg }]}>
          <ThemedText style={styles.exitText}>EXIT</ThemedText>
        </View>
      </View>
    );
  }

  function renderFacilityBox(kind: 'wc' | 'galley' | 'accessible', wide = false) {
    return (
      <View
        style={[
          styles.facilityTile,
          wide && styles.facilityTileWide,
          { backgroundColor: facilityBg },
        ]}>
        {kind === 'wc' ? (
          <Users size={11} color={facilityIconColor} strokeWidth={2.2} />
        ) : kind === 'galley' ? (
          <Utensils size={11} color={facilityIconColor} strokeWidth={2.2} />
        ) : (
          <Accessibility size={11} color={facilityIconColor} strokeWidth={2.2} />
        )}
      </View>
    );
  }

  function renderBassinetRow(count: 2 | 3) {
    const items = count === 3 ? [0, 1, 2] : [0, 1];
    return (
      <View style={styles.bassinetRow}>
        {items.map((i) => (
          <Baby key={i} size={11} color={bassinetColor} strokeWidth={2.1} />
        ))}
      </View>
    );
  }

  function renderSectionHeader(code: string, title: string, spec: string, badgeColor?: string) {
    return (
      <View
        style={[
          styles.sectionBanner,
          {
            backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.045)',
            borderColor: hullStroke,
          },
        ]}>
        <View style={styles.sectionTitleRow}>
          {badgeColor ? (
            <View style={[styles.sectionDot, { backgroundColor: badgeColor }]} />
          ) : null}
          <ThemedText type="smallBold" style={{ fontSize: 11, color: theme.text }}>
            {code} · {title}
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 10 }}>
          {spec}
        </ThemedText>
      </View>
    );
  }

  const showF = filter === 'all' || filter === 'F';
  const showJ = filter === 'all' || filter === 'J';
  const showW = filter === 'all' || filter === 'W';
  const showY = filter === 'all' || filter === 'Y';

  return (
    <ThemedModal visible={visible} onClose={onClose} dismissOnBackdrop maxWidth={540}>
      <ModalHeader
        title="기내 좌석 선택 · B777-300ER"
        icon={<Armchair size={18} color={theme.tint} strokeWidth={2} />}
        onClose={onClose}
      />

      {/* 에미레이트 4클래스 필터 탭 */}
      <View style={styles.filterRow}>
        {CABIN_FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setFilter(item.key)}
              style={({ pressed }) => [
                styles.filterChip,
                {
                  backgroundColor: active ? theme.tint : theme.backgroundSelected,
                  borderColor: active ? theme.tint : theme.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              <ThemedText
                type="smallBold"
                numberOfLines={1}
                style={{
                  fontSize: 10.5,
                  color: active ? theme.onTint : theme.textSecondary,
                }}>
                {item.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {/* 클래스·시설 범례 */}
      <View
        style={[
          styles.legendBox,
          { backgroundColor: theme.backgroundSelected, borderColor: theme.border },
        ]}>
        <View style={styles.legendChip}>
          <View
            style={[styles.legendSwatch, { backgroundColor: firstFill, borderColor: firstBorder }]}
          />
          <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
            퍼스트
          </ThemedText>
        </View>
        <View style={styles.legendChip}>
          <View
            style={[styles.legendSwatch, { backgroundColor: bizFill, borderColor: bizBorder }]}
          />
          <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
            비즈니스
          </ThemedText>
        </View>
        <View style={styles.legendChip}>
          <View
            style={[styles.legendSwatch, { backgroundColor: premFill, borderColor: premBorder }]}
          />
          <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
            프리미엄
          </ThemedText>
        </View>
        <View style={styles.legendChip}>
          <View
            style={[styles.legendSwatch, { backgroundColor: ecoFill, borderColor: ecoBorder }]}
          />
          <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
            이코노미
          </ThemedText>
        </View>
        <View style={styles.legendChip}>
          <View style={[styles.legendIconBox, { backgroundColor: facilityBg }]}>
            <Users size={9} color="#FFFFFF" strokeWidth={2.2} />
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
            화장실
          </ThemedText>
        </View>
        <View style={styles.legendChip}>
          <View style={[styles.legendExitDot, { backgroundColor: exitBg }]}>
            <ThemedText style={styles.legendExitText}>EXIT</ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.legendText}>
            비상구
          </ThemedText>
        </View>
      </View>

      {/* 스크롤 가능한 B777-300ER 4클래스 동체 좌석 배치도 */}
      <ScrollView
        style={{ maxHeight: scrollMaxHeight }}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.planeWrap, { width: assemblyW }]}>
          {/* 1. 기수 (Nose Cone + 조종석 유리창) */}
          {showF ? (
            <View style={styles.noseWrap}>
              <Svg width={fuselageW} height={116} viewBox="0 0 282 116">
                <Path
                  d="M 1 116 C 5 68, 49 28, 121 7 Q 141 1 161 7 C 233 28, 277 68, 281 116 Z"
                  fill={hullBg}
                  stroke={hullStroke}
                  strokeWidth={1.5}
                />
                <Path d="M 94 52 L 116 38 L 120 48 L 101 59 Z" fill={cockpitGlass} />
                <Path d="M 120 37 L 139 32 L 139 44 L 123 47 Z" fill={cockpitGlass} />
                <Path d="M 143 32 L 162 37 L 159 47 L 143 44 Z" fill={cockpitGlass} />
                <Path d="M 166 38 L 188 52 L 181 59 L 162 48 Z" fill={cockpitGlass} />
              </Svg>
            </View>
          ) : null}

          {/* 2. 동체 + 날개 실루엣 */}
          <View style={[styles.fuselageOuter, { width: assemblyW }]}>
            {showY && wingW > 14 ? (
              <>
                <View pointerEvents="none" style={styles.wingLeft}>
                  <Svg width={wingW} height={340} viewBox={`0 0 ${wingW} 340`}>
                    <Path
                      d={`M ${wingW} 14 L 0 198 L 0 284 L ${wingW} 214 Z`}
                      fill={wingFill}
                    />
                  </Svg>
                </View>
                <View pointerEvents="none" style={styles.wingRight}>
                  <Svg width={wingW} height={340} viewBox={`0 0 ${wingW} 340`}>
                    <Path
                      d={`M 0 14 L ${wingW} 198 L ${wingW} 284 L 0 214 Z`}
                      fill={wingFill}
                    />
                  </Svg>
                </View>
              </>
            ) : null}

            <View
              style={[
                styles.fuselageBody,
                {
                  width: fuselageW,
                  backgroundColor: hullBg,
                  borderColor: hullStroke,
                  borderTopWidth: showF ? 0 : 1.5,
                  borderBottomWidth: showY ? 0 : 1.5,
                  borderTopLeftRadius: showF ? 0 : 16,
                  borderTopRightRadius: showF ? 0 : 16,
                  borderBottomLeftRadius: showY ? 0 : 16,
                  borderBottomRightRadius: showY ? 0 : 16,
                },
              ]}>
              {/* ── F: 퍼스트 클래스 프라이빗 스위트 (1~2열 · 1-2-1 · 8석) ── */}
              {showF ? (
                <View style={styles.cabinSection}>
                  <View style={styles.frontFacilities}>
                    {renderFacilityBox('wc')}
                    {renderFacilityBox('galley', true)}
                    {renderFacilityBox('wc')}
                  </View>
                  {renderExitRow()}
                  {renderSectionHeader(
                    'F',
                    '퍼스트 클래스 스위트 (1~2열)',
                    '198cm (78") Private Suite · 8 Suites',
                    firstBorder,
                  )}
                  <View style={styles.wideColHead}>
                    <ThemedText style={[styles.colLabelWide, { color: colLabelColor }]}>A</ThemedText>
                    <View style={styles.wideCenterPair}>
                      <ThemedText style={[styles.colLabelWide, { color: colLabelColor }]}>E</ThemedText>
                      <ThemedText style={[styles.colLabelWide, { color: colLabelColor }]}>F</ThemedText>
                    </View>
                    <ThemedText style={[styles.colLabelWide, { color: colLabelColor }]}>K</ThemedText>
                  </View>
                  {FIRST_ROWS.map((row) => (
                    <View key={`f-${row}`} style={styles.seatRow}>
                      <ThemedText style={[styles.rowNum, { color: rowNumColor }]}>{row}</ThemedText>
                      <View style={styles.wideSeatGroup}>
                        {renderFirstSuite(`${row}A`)}
                        <View style={styles.wideCenterPair}>
                          {renderFirstSuite(`${row}E`)}
                          {renderFirstSuite(`${row}F`)}
                        </View>
                        {renderFirstSuite(`${row}K`)}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* ── J: 비즈니스 클래스 (6~9열 + 10~15열 · 1-2-1 · 38석) ── */}
              {showJ ? (
                <View style={styles.cabinSection}>
                  {renderExitRow()}
                  <View style={styles.midFacilities}>
                    {renderFacilityBox('wc')}
                    {renderFacilityBox('galley', true)}
                    {renderFacilityBox('accessible')}
                  </View>
                  {renderSectionHeader(
                    'J',
                    '비즈니스 클래스 (6~15열)',
                    '198cm (78") Lie-Flat · 1-2-1 · 38 Seats',
                    bizBorder,
                  )}
                  <View style={styles.wideColHead}>
                    <ThemedText style={[styles.colLabelBiz, { color: colLabelColor }]}>A</ThemedText>
                    <View style={styles.bizCenterPair}>
                      <ThemedText style={[styles.colLabelBiz, { color: colLabelColor }]}>E</ThemedText>
                      <ThemedText style={[styles.colLabelBiz, { color: colLabelColor }]}>F</ThemedText>
                    </View>
                    <ThemedText style={[styles.colLabelBiz, { color: colLabelColor }]}>K</ThemedText>
                  </View>

                  {BUSINESS_FRONT_ROWS.map((row) => (
                    <View key={`j-${row}`} style={styles.seatRow}>
                      <ThemedText style={[styles.rowNum, { color: rowNumColor }]}>{row}</ThemedText>
                      <View style={styles.wideSeatGroup}>
                        {renderBusinessPod(`${row}A`, `j-${row}-l`)}
                        <View style={styles.bizCenterPair}>
                          {renderBusinessPod(`${row}E`, `j-${row}-e`)}
                          {renderBusinessPod(`${row}F`, `j-${row}-f`)}
                        </View>
                        {renderBusinessPod(`${row}K`, `j-${row}-r`)}
                      </View>
                    </View>
                  ))}

                  {renderExitRow()}
                  <View style={styles.midFacilities}>
                    {renderFacilityBox('wc')}
                    {renderFacilityBox('galley', true)}
                    {renderFacilityBox('wc')}
                  </View>
                  {renderBassinetRow(2)}

                  {BUSINESS_REAR_ROWS.map((spec) => (
                    <View key={`j-${spec.row}`} style={styles.seatRow}>
                      <ThemedText style={[styles.rowNum, { color: rowNumColor }]}>
                        {spec.row}
                      </ThemedText>
                      <View style={styles.wideSeatGroup}>
                        {renderBusinessPod(
                          spec.left ? `${spec.row}${spec.left}` : null,
                          `j-${spec.row}-l`,
                        )}
                        <View style={styles.bizCenterPair}>
                          {spec.center.map((c) =>
                            renderBusinessPod(`${spec.row}${c}`, `j-${spec.row}-${c}`),
                          )}
                        </View>
                        {renderBusinessPod(
                          spec.right ? `${spec.row}${spec.right}` : null,
                          `j-${spec.row}-r`,
                        )}
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* ── W: 프리미엄 이코노미 (17~19열 · 2-4-2 · 24석) ── */}
              {showW ? (
                <View style={styles.cabinSection}>
                  {renderExitRow()}
                  <View style={styles.midFacilities}>
                    {renderFacilityBox('wc')}
                    {renderFacilityBox('galley', true)}
                    {renderFacilityBox('wc')}
                  </View>
                  {renderBassinetRow(3)}
                  {renderSectionHeader(
                    'W',
                    '프리미엄 이코노미 (17~19열)',
                    '102cm (40") Pitch · 2-4-2 · 24 Seats',
                    premBorder,
                  )}
                  <View style={styles.premColHead}>
                    <View style={styles.premPair}>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>A</ThemedText>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>B</ThemedText>
                    </View>
                    <View style={styles.premQuad}>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>D</ThemedText>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>E</ThemedText>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>F</ThemedText>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>G</ThemedText>
                    </View>
                    <View style={styles.premPair}>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>J</ThemedText>
                      <ThemedText style={[styles.colLabelPrem, { color: colLabelColor }]}>K</ThemedText>
                    </View>
                  </View>
                  {PREMIUM_ROWS.map((row) => (
                    <View key={`w-${row}`} style={styles.seatRow}>
                      <ThemedText style={[styles.rowNum, { color: rowNumColor }]}>{row}</ThemedText>
                      <View style={styles.premSeatGroup}>
                        <View style={styles.premPair}>
                          {renderPremiumSeat(`${row}A`)}
                          {renderPremiumSeat(`${row}B`)}
                        </View>
                        <View style={styles.premQuad}>
                          {renderPremiumSeat(`${row}D`)}
                          {renderPremiumSeat(`${row}E`)}
                          {renderPremiumSeat(`${row}F`)}
                          {renderPremiumSeat(`${row}G`)}
                        </View>
                        <View style={styles.premPair}>
                          {renderPremiumSeat(`${row}J`)}
                          {renderPremiumSeat(`${row}K`)}
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* ── Y: 이코노미 클래스 (24~35열 · 37~49열 · 3-4-3 / 후미 2-4-2 · 258석) ── */}
              {showY ? (
                <View style={styles.cabinSection}>
                  {renderSectionHeader(
                    'Y',
                    '이코노미 앞 구역 (24~35열)',
                    '81~86cm (32~34") · 3-4-3 · Wing Cabin',
                    ecoBorder,
                  )}
                  <View style={styles.ecoColHead}>
                    <View style={styles.ecoTri}>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>A</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>B</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>C</ThemedText>
                    </View>
                    <View style={styles.ecoQuad}>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>D</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>E</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>F</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>G</ThemedText>
                    </View>
                    <View style={styles.ecoTri}>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>H</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>J</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>K</ThemedText>
                    </View>
                  </View>

                  {ECONOMY_ZONE1_ROWS.map((spec) => (
                    <View key={`y1-${spec.row}`} style={styles.seatRow}>
                      <ThemedText style={[styles.rowNum, { color: rowNumColor }]}>
                        {spec.row}
                      </ThemedText>
                      <View style={styles.ecoSeatGroup}>
                        <View style={styles.ecoTri}>
                          {spec.left.map((c, idx) => renderEconomySeat(spec.row, c, idx))}
                        </View>
                        <View style={styles.ecoQuad}>
                          {spec.center.map((c, idx) => renderEconomySeat(spec.row, c, idx))}
                        </View>
                        <View style={styles.ecoTri}>
                          {spec.right.map((c, idx) => renderEconomySeat(spec.row, c, idx))}
                        </View>
                      </View>
                    </View>
                  ))}

                  {renderExitRow()}
                  <View style={styles.wcQuadRow}>
                    {renderFacilityBox('wc')}
                    {renderFacilityBox('accessible')}
                    {renderFacilityBox('wc')}
                    {renderFacilityBox('wc')}
                  </View>
                  {renderBassinetRow(2)}

                  {renderSectionHeader(
                    'Y',
                    '이코노미 뒤 구역 (37~49열)',
                    '3-4-3 · 후미 46~49열 2-4-2 · Economy 258 Seats',
                    ecoBorder,
                  )}
                  <View style={styles.ecoColHead}>
                    <View style={styles.ecoTri}>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>A</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>B</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>C</ThemedText>
                    </View>
                    <View style={styles.ecoQuad}>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>D</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>E</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>F</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>G</ThemedText>
                    </View>
                    <View style={styles.ecoTri}>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>H</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>J</ThemedText>
                      <ThemedText style={[styles.colLabelTiny, { color: colLabelColor }]}>K</ThemedText>
                    </View>
                  </View>

                  {ECONOMY_ZONE2_ROWS.map((spec) => (
                    <View key={`y2-${spec.row}`} style={styles.seatRow}>
                      <ThemedText style={[styles.rowNum, { color: rowNumColor }]}>
                        {spec.row}
                      </ThemedText>
                      <View style={styles.ecoSeatGroup}>
                        <View style={styles.ecoTri}>
                          {spec.left.map((c, idx) => renderEconomySeat(spec.row, c, idx))}
                        </View>
                        <View style={styles.ecoQuad}>
                          {spec.center.map((c, idx) => renderEconomySeat(spec.row, c, idx))}
                        </View>
                        <View style={styles.ecoTri}>
                          {spec.right.map((c, idx) => renderEconomySeat(spec.row, c, idx))}
                        </View>
                      </View>
                    </View>
                  ))}

                  {/* 후미 화장실 · 비상구 · 후미 갤리 */}
                  <View style={styles.rearFacilities}>
                    {renderFacilityBox('wc')}
                    <View style={styles.rearCenterWc}>
                      {renderFacilityBox('wc')}
                      {renderFacilityBox('wc')}
                    </View>
                    {renderFacilityBox('wc')}
                  </View>
                  {renderExitRow()}
                  <View style={styles.rearGalleys}>
                    {renderFacilityBox('galley')}
                    {renderFacilityBox('galley', true)}
                    {renderFacilityBox('galley')}
                  </View>
                </View>
              ) : null}
            </View>
          </View>

          {/* 3. 꼬리 동체 + 수평 꼬리날개 실루엣 */}
          {showY ? (
            <View style={styles.tailWrap}>
              <Svg width={assemblyW} height={106} viewBox={`0 0 ${assemblyW} 106`}>
                <Path
                  d={`M ${assemblyW / 2 - 44} 38 L ${wingW * 0.25} 84 L ${wingW * 0.25} 96 L ${assemblyW / 2 - 18} 78 Z`}
                  fill={wingFill}
                />
                <Path
                  d={`M ${assemblyW / 2 + 44} 38 L ${assemblyW - wingW * 0.25} 84 L ${assemblyW - wingW * 0.25} 96 L ${assemblyW / 2 + 18} 78 Z`}
                  fill={wingFill}
                />
                <Path
                  d={`M ${assemblyW / 2 - fuselageW / 2 + 1} 0 C ${assemblyW / 2 - fuselageW / 2 + 10} 44, ${assemblyW / 2 - 66} 84, ${assemblyW / 2 - 4} 102 Q ${assemblyW / 2} 104 ${assemblyW / 2 + 4} 102 C ${assemblyW / 2 + 66} 84, ${assemblyW / 2 + fuselageW / 2 - 10} 44, ${assemblyW / 2 + fuselageW / 2 - 1} 0 Z`}
                  fill={hullBg}
                  stroke={hullStroke}
                  strokeWidth={1.5}
                />
              </Svg>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* 하단 선택 좌석 요약 + 확인 버튼 */}
      <View style={[styles.footer, { borderTopColor: theme.border }]}>
        <View style={styles.selectedInfo}>
          <ThemedText type="default" style={styles.selectedSeatCode}>
            {selectedSeat}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {seatClassLabel(selectedSeat)} · {seatPositionLabel(selectedSeat)}
          </ThemedText>
        </View>
        <Button label="선택 완료" size="small" onPress={onClose} />
      </View>
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    gap: 5,
  },
  filterChip: {
    flex: 1,
    height: 30,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  legendBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: 3,
    borderWidth: 1,
  },
  legendIconBox: {
    width: 15,
    height: 15,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendText: {
    fontSize: 10,
  },
  legendExitDot: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  legendExitText: {
    color: '#FFFFFF',
    fontSize: 7,
    lineHeight: 9,
    fontWeight: '800',
  },
  scrollContent: {
    alignItems: 'center',
    paddingVertical: Spacing.one,
  },
  planeWrap: {
    alignItems: 'center',
  },
  noseWrap: {
    marginBottom: -1,
    alignItems: 'center',
  },
  fuselageOuter: {
    position: 'relative',
    alignItems: 'center',
  },
  wingLeft: {
    position: 'absolute',
    left: 0,
    top: 640,
    zIndex: 0,
  },
  wingRight: {
    position: 'absolute',
    right: 0,
    top: 640,
    zIndex: 0,
  },
  fuselageBody: {
    zIndex: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    paddingHorizontal: 8,
    paddingVertical: 10,
    gap: 10,
  },
  tailWrap: {
    marginTop: -1,
    alignItems: 'center',
  },
  cabinSection: {
    gap: 6,
  },
  sectionBanner: {
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: 'center',
    gap: 1,
    marginVertical: 2,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  frontFacilities: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  midFacilities: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginVertical: 2,
  },
  wcQuadRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginVertical: 2,
  },
  rearFacilities: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginTop: 4,
  },
  rearCenterWc: {
    flexDirection: 'row',
    gap: 5,
  },
  rearGalleys: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 10,
    marginTop: 2,
  },
  facilityTile: {
    width: 30,
    height: 22,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  facilityTileWide: {
    width: 46,
  },
  exitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginVertical: 2,
  },
  exitPill: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 3,
  },
  exitText: {
    color: '#FFFFFF',
    fontSize: 8,
    lineHeight: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  bassinetRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 2,
  },
  seatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowNum: {
    width: 17,
    fontSize: 9,
    lineHeight: 12,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
  // ── 퍼스트 스위트 & 비즈니스 1-2-1 ──
  wideColHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 21,
  },
  wideSeatGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  wideCenterPair: {
    flexDirection: 'row',
    gap: 5,
  },
  bizCenterPair: {
    flexDirection: 'row',
    gap: 5,
  },
  colLabelWide: {
    width: 48,
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
  },
  colLabelBiz: {
    width: 44,
    textAlign: 'center',
    fontSize: 9.5,
    fontWeight: '700',
  },
  firstSuite: {
    width: 48,
    height: 38,
    borderRadius: 8,
    borderWidth: 1.2,
    paddingTop: 3,
    paddingHorizontal: 3,
    justifyContent: 'space-between',
    paddingBottom: 3,
  },
  firstSuiteConsole: {
    height: 6,
    borderRadius: 3,
    width: '100%',
  },
  firstSuiteBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  suiteWall: {
    width: 4,
    height: 18,
    borderRadius: 2,
  },
  bizPod: {
    width: 44,
    height: 29,
    borderRadius: 7,
    borderWidth: 1,
    paddingTop: 3,
    paddingBottom: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bizPodSpacer: {
    width: 44,
    height: 29,
  },
  bizFootwell: {
    width: '74%',
    height: 4,
    borderRadius: 2,
  },
  // ── 프리미엄 이코노미 2-4-2 ──
  premColHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 21,
  },
  premSeatGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  premPair: {
    flexDirection: 'row',
    gap: 3,
  },
  premQuad: {
    flexDirection: 'row',
    gap: 3,
  },
  colLabelPrem: {
    width: 24,
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
  },
  premSeat: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 2,
    overflow: 'hidden',
  },
  premHeadrest: {
    position: 'absolute',
    top: 0,
    left: 2,
    right: 2,
    height: 5,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  // ── 이코노미 3-4-3 ──
  ecoColHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 21,
  },
  ecoSeatGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ecoTri: {
    flexDirection: 'row',
    gap: 2,
  },
  ecoQuad: {
    flexDirection: 'row',
    gap: 2,
  },
  colLabelTiny: {
    width: 20,
    textAlign: 'center',
    fontSize: 8.5,
    fontWeight: '700',
  },
  ecoSeat: {
    width: 20,
    height: 20,
    borderRadius: 4.5,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 1.5,
    overflow: 'hidden',
  },
  ecoSeatSpacer: {
    width: 20,
    height: 20,
  },
  ecoBackBar: {
    position: 'absolute',
    top: 0,
    left: 2,
    right: 2,
    height: 3.5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  seatTextLarge: {
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  seatTextMid: {
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  seatTextPrem: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
  },
  seatTextSmall: {
    fontSize: 8.5,
    lineHeight: 10,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingTop: Spacing.two + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  selectedInfo: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  selectedSeatCode: {
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
