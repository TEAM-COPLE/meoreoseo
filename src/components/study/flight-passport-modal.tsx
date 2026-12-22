import { Award, Plane } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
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
  const subCardBg = isGlass
    ? resolvedScheme === 'light'
      ? 'rgba(17, 19, 24, 0.04)'
      : theme.backgroundElement
    : theme.background;

  return (
    <ThemedModal visible={visible} onClose={onClose} dismissOnBackdrop maxWidth={480}>
      <ModalHeader
        title="비행 여권 · 마일리지"
        icon={<Award size={18} color={theme.tint} strokeWidth={2} />}
        onClose={onClose}
      />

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
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  statValue: {
    fontSize: 16,
    fontWeight: '700',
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
