import { Award, Plane, X } from 'lucide-react-native';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import type { FlightPassportData } from '@/lib/flight-passport';
import { formatDuration } from '@/lib/study';

type Props = {
  visible: boolean;
  passport: FlightPassportData;
  onClose: () => void;
};

/**
 * 비행 공부 완주 노선을 여권 도장과 누적 마일리지로 모아보는 팝업.
 */
export function FlightPassportModal({ visible, passport, onClose }: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const stamps = Object.values(passport.stamps).sort((a, b) =>
    b.lastArrivedAt.localeCompare(a.lastArrivedAt),
  );
  const glassSheet = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;
  const subCardBg = isGlass
    ? resolvedScheme === 'light'
      ? 'rgba(17, 19, 24, 0.04)'
      : theme.backgroundElement
    : theme.background;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}>
      <View
        style={[
          styles.backdrop,
          { backgroundColor: getModalBackdropColor(resolvedScheme, isGlass, 0.6) },
        ]}>
        <GlassModalBackdrop />
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            glassSheet,
            !isGlass && { backgroundColor: theme.backgroundElement, borderColor: theme.border },
            !isGlass &&
              resolvedScheme === 'light' && {
                shadowColor: '#0F172A',
                shadowOpacity: 0.14,
                shadowRadius: 24,
                shadowOffset: { width: 0, height: 10 },
                elevation: 10,
              },
          ]}>
          <GlassEffectLayer borderRadius={Radius.large} variant="modal" />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Award size={18} color={theme.tint} strokeWidth={2} />
              <ThemedText type="default" style={styles.heading}>
                비행 여권 · 마일리지
              </ThemedText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="여권 닫기"
              hitSlop={10}
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 },
              ]}>
              <X size={16} color={theme.text} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={styles.statsRow}>
            <View
              style={[
                styles.statCard,
                { backgroundColor: subCardBg, borderColor: theme.border },
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                완주 비행
              </ThemedText>
              <ThemedText type="default" style={styles.statValue}>
                {passport.totalFlights}회
              </ThemedText>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: subCardBg, borderColor: theme.border },
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                누적 거리
              </ThemedText>
              <ThemedText type="default" style={styles.statValue}>
                {passport.totalKm.toLocaleString('ko-KR')} km
              </ThemedText>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: subCardBg, borderColor: theme.border },
              ]}>
              <ThemedText type="small" themeColor="textSecondary">
                비행 공부
              </ThemedText>
              <ThemedText type="default" style={styles.statValue}>
                {formatDuration(passport.totalSeconds)}
              </ThemedText>
            </View>
          </View>

          {stamps.length === 0 ? (
            <View style={styles.empty}>
              <Plane size={28} color={theme.textSecondary} strokeWidth={1.6} />
              <ThemedText type="smallBold" style={{ marginTop: 8 }}>
                아직 받은 입국 스탬프가 없어요
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
                비행 타이머를 목적지까지 완주하면 노선별 여권 스탬프와 마일리지가 자동으로 쌓여요.
              </ThemedText>
            </View>
          ) : (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.stampGrid}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}>
              {stamps.map((stamp) => {
                const dateText = stamp.lastArrivedAt.slice(0, 10);
                return (
                  <View
                    key={stamp.routeId}
                    style={[
                      styles.stampCard,
                      { backgroundColor: subCardBg, borderColor: theme.border },
                    ]}>
                    <View style={styles.stampTop}>
                      <ThemedText type="smallBold" style={{ color: theme.tint, letterSpacing: 1 }}>
                        {stamp.codeTo}
                      </ThemedText>
                      <View style={[styles.countBadge, { backgroundColor: theme.tintSoft }]}>
                        <ThemedText type="smallBold" style={{ color: theme.tint, fontSize: 11 }}>
                          ×{stamp.count}
                        </ThemedText>
                      </View>
                    </View>
                    <ThemedText type="smallBold" numberOfLines={1}>
                      {stamp.cityTo}
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={{ fontSize: 11 }}>
                      {stamp.country} · {stamp.distanceKm.toLocaleString('ko-KR')}km
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 10, marginTop: 2 }}>
                      최근 {dateText}
                    </ThemedText>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.three,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '80%',
    borderRadius: Radius.large,
    borderWidth: 1,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  statCard: {
    flex: 1,
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.three,
    gap: 2,
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.five,
    paddingHorizontal: Spacing.three,
    gap: 4,
  },
  list: {
    maxHeight: 340,
  },
  stampGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  stampCard: {
    width: '48%',
    borderRadius: Radius.medium,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: Spacing.three,
    gap: 2,
  },
  stampTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  countBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
});
