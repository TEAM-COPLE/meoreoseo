import { Check, MapPin, Search, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import {
  FLIGHT_REGIONS,
  FLIGHT_ROUTES,
  formatFlightMinutes,
  type FlightRegion,
} from './flight-routes';

type Props = {
  visible: boolean;
  selectedRouteId: string;
  onSelectRoute: (routeId: string) => void;
  onClose: () => void;
};

/**
 * 인천(ICN) 출발 전 세계 목적지 노선 선택 팝업.
 * 검색어 + 권역 필터 + 세로 스크롤 목록으로 원하는 목적지를 선택한다.
 */
export function FlightRouteModal({
  visible,
  selectedRouteId,
  onSelectRoute,
  onClose,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { height: windowHeight } = useWindowDimensions();

  const [regionFilter, setRegionFilter] = useState<'전체' | FlightRegion>('전체');
  const [routeQuery, setRouteQuery] = useState('');

  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'card') : undefined;
  const glassPill = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'pill') : undefined;
  const glassInput = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : undefined;

  const filteredRoutes = useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    return FLIGHT_ROUTES.filter((item) => {
      if (regionFilter !== '전체' && item.region !== regionFilter) return false;
      if (!q) return true;
      const hay = `${item.codeTo} ${item.cityTo} ${item.cityToEn} ${item.country}`.toLowerCase();
      return hay.includes(q);
    });
  }, [regionFilter, routeQuery]);

  const listMaxHeight = Math.max(260, Math.min(460, windowHeight - 300));

  return (
    <ThemedModal visible={visible} onClose={onClose} maxWidth={460}>
      <ModalHeader
        title="목적지 선택"
        icon={<MapPin size={17} color={theme.text} strokeWidth={2} />}
        right={
          <ThemedText type="small" themeColor="textSecondary">
            {filteredRoutes.length}개 노선
          </ThemedText>
        }
        onClose={onClose}
      />

      {/* 공항 검색 */}
      <View
        style={[
          styles.searchRow,
          glassInput,
          !isGlass && {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}>
        <Search size={15} color={theme.textSecondary} strokeWidth={1.9} />
        <TextInput
          value={routeQuery}
          onChangeText={setRouteQuery}
          placeholder="공항 코드·도시·국가 검색 (예: NRT, 파리, 일본)"
          placeholderTextColor={theme.textSecondary}
          autoCapitalize="none"
          style={[styles.searchInput, { color: theme.text }]}
        />
        {routeQuery.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="검색어 지우기"
            hitSlop={8}
            onPress={() => setRouteQuery('')}>
            <X size={14} color={theme.textSecondary} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>

      {/* 권역 필터 */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.regionScroll}
        contentContainerStyle={styles.regionRow}>
        {FLIGHT_REGIONS.map((region) => {
          const active = regionFilter === region;
          return (
            <Pressable
              key={region}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => setRegionFilter(region)}
              style={({ pressed }) => [
                styles.regionChip,
                !active && glassPill,
                {
                  backgroundColor: active
                    ? theme.tint
                    : (glassPill?.backgroundColor ?? theme.backgroundElement),
                  borderColor: active
                    ? theme.tint
                    : (glassPill?.borderColor ?? theme.border),
                  opacity: pressed ? 0.75 : 1,
                },
              ]}>
              <ThemedText
                type="smallBold"
                style={{
                  color: active ? theme.onTint : theme.textSecondary,
                  fontSize: 12,
                }}>
                {region}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* 목적지 목록 */}
      {filteredRoutes.length === 0 ? (
        <View style={styles.emptyWrap}>
          <MapPin size={20} color={theme.textSecondary} strokeWidth={1.7} />
          <ThemedText type="small" themeColor="textSecondary">
            검색 조건에 맞는 공항이 없습니다.
          </ThemedText>
        </View>
      ) : (
        <ScrollView
          style={{ maxHeight: listMaxHeight }}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {filteredRoutes.map((item) => {
            const selected = item.id === selectedRouteId;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  onSelectRoute(item.id);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.routeRow,
                  !selected && glassCard,
                  {
                    backgroundColor: selected
                      ? theme.tint
                      : (glassCard?.backgroundColor ?? theme.backgroundElement),
                    borderColor: selected
                      ? theme.tint
                      : (glassCard?.borderColor ?? theme.border),
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}>
                <View style={styles.routeLeft}>
                  <View style={styles.routeTitleRow}>
                    <ThemedText
                      type="smallBold"
                      style={[
                        styles.codeText,
                        { color: selected ? theme.onTint : theme.text },
                      ]}>
                      {item.codeTo}
                    </ThemedText>
                    <ThemedText
                      type="smallBold"
                      numberOfLines={1}
                      style={{ color: selected ? theme.onTint : theme.text, flexShrink: 1 }}>
                      {item.cityTo}
                    </ThemedText>
                  </View>
                  <ThemedText
                    type="small"
                    numberOfLines={1}
                    style={{
                      color: selected ? theme.onTint : theme.textSecondary,
                      opacity: selected ? 0.85 : 1,
                      fontSize: 11,
                    }}>
                    {item.country} · {item.distanceKm.toLocaleString()} km
                  </ThemedText>
                </View>

                <View style={styles.routeRight}>
                  <ThemedText
                    type="smallBold"
                    style={{
                      color: selected ? theme.onTint : theme.text,
                      fontSize: 12,
                    }}>
                    {formatFlightMinutes(item.minutes)}
                  </ThemedText>
                  {selected ? (
                    <Check size={15} color={theme.onTint} strokeWidth={2.4} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  regionScroll: {
    flexGrow: 0,
  },
  regionRow: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 2,
  },
  regionChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  listContent: {
    gap: 7,
    paddingBottom: Spacing.one,
  },
  routeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  routeLeft: {
    flex: 1,
    gap: 2,
  },
  routeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  codeText: {
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  routeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 32,
  },
});
