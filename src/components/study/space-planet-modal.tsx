import { Check, Compass, Globe2 } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import {
  buildInterplanetaryRoute,
  routeKeyOf,
  SOLAR_BODIES,
  type PlanetId,
  type SpaceMissionStore,
} from '@/lib/space-mission';
import { formatDuration } from '@/lib/study';

type Props = {
  visible: boolean;
  origin: PlanetId;
  selectedDestination: PlanetId;
  store: SpaceMissionStore;
  totalVisitedCount: number;
  onSelectDestination: (dest: PlanetId) => void;
  onReturnEarthBase?: () => void;
  onClose: () => void;
};

/**
 * 태양계 목적지 행성 선택 팝업 (FlightRouteModal과 동일한 통합 ThemedModal 템플릿).
 */
export function SpacePlanetModal({
  visible,
  origin,
  selectedDestination,
  store,
  totalVisitedCount,
  onSelectDestination,
  onReturnEarthBase,
  onClose,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { height: windowHeight } = useWindowDimensions();

  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'card') : undefined;
  const originBody = SOLAR_BODIES.find((b) => b.id === origin) ?? SOLAR_BODIES[2];
  const listMaxHeight = Math.max(280, Math.min(480, windowHeight - 280));

  return (
    <ThemedModal visible={visible} onClose={onClose} maxWidth={460}>
      <ModalHeader
        title="목적지 행성 선택"
        icon={<Compass size={17} color={theme.text} strokeWidth={2} />}
        right={
          <ThemedText type="small" themeColor="textSecondary">
            총 완주 {totalVisitedCount}회
          </ThemedText>
        }
        onClose={onClose}
      />

      {/* 현재 궤도 정박 상태 + 지구 복귀 버튼 */}
      <View
        style={[
          styles.originBanner,
          { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        ]}>
        <View style={styles.originLeft}>
          <View style={[styles.originDot, { backgroundColor: originBody.accentColor }]} />
          <ThemedText type="smallBold" numberOfLines={1}>
            현재 궤도: {origin === 'earth' ? '지구 저궤도 (LEO)' : `${originBody.name} 궤도`}
          </ThemedText>
        </View>
        {origin !== 'earth' && onReturnEarthBase ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              onClose();
              onReturnEarthBase();
            }}
            style={({ pressed }) => [
              styles.returnBtn,
              {
                backgroundColor: theme.tint,
                opacity: pressed ? 0.78 : 1,
              },
            ]}>
            <Globe2 size={12} color={theme.onTint} strokeWidth={2} />
            <ThemedText type="smallBold" style={{ color: theme.onTint, fontSize: 11 }}>
              지구 궤도 복귀
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      {/* 행성 목록 */}
      <ScrollView
        style={{ maxHeight: listMaxHeight }}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}>
        {SOLAR_BODIES.map((body) => {
          const isCurrentOrigin = body.id === origin;
          const isSelected = !isCurrentOrigin && body.id === selectedDestination;
          const visited = store.visitedCounts[body.id] ?? 0;
          const legSpec = isCurrentOrigin
            ? null
            : buildInterplanetaryRoute(origin, body.id);
          const legSaved = legSpec
            ? store.routes[routeKeyOf(origin, body.id)]
            : undefined;
          const legPct =
            legSpec && legSaved
              ? Math.min(
                  100,
                  Math.round((legSaved.accumulatedSeconds / legSpec.targetSeconds) * 100),
                )
              : 0;

          return (
            <Pressable
              key={body.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected, disabled: isCurrentOrigin }}
              disabled={isCurrentOrigin}
              onPress={() => {
                onClose();
                if (!isSelected) {
                  onSelectDestination(body.id);
                }
              }}
              style={({ pressed }) => [
                styles.planetRow,
                !isSelected && glassCard,
                {
                  backgroundColor: isSelected
                    ? theme.tint
                    : (glassCard?.backgroundColor ?? theme.backgroundElement),
                  borderColor: isSelected
                    ? theme.tint
                    : (glassCard?.borderColor ?? theme.border),
                  opacity: isCurrentOrigin ? 0.52 : pressed ? 0.78 : 1,
                },
              ]}>
              <View style={styles.rowLeft}>
                <View style={styles.titleLine}>
                  <View
                    style={[
                      styles.planetOrb,
                      {
                        backgroundColor: body.accentColor,
                        borderColor: isSelected ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.2)',
                      },
                    ]}
                  />
                  <ThemedText
                    type="smallBold"
                    style={{ color: isSelected ? theme.onTint : theme.text }}>
                    {body.name}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    style={{
                      color: isSelected ? theme.onTint : theme.textSecondary,
                      opacity: isSelected ? 0.8 : 1,
                      fontSize: 11,
                    }}>
                    {body.nameEn}
                  </ThemedText>
                  {visited > 0 ? (
                    <ThemedText
                      type="smallBold"
                      style={{
                        color: isSelected ? theme.onTint : theme.tint,
                        fontSize: 10.5,
                      }}>
                      · {visited}회 완주
                    </ThemedText>
                  ) : null}
                </View>

                <ThemedText
                  type="small"
                  numberOfLines={1}
                  style={{
                    color: isSelected ? theme.onTint : theme.textSecondary,
                    opacity: isSelected ? 0.85 : 1,
                    fontSize: 11,
                  }}>
                  {isCurrentOrigin
                    ? '현재 정박 중인 궤도'
                    : legSpec
                      ? `${body.description} · ${
                          legSpec.distanceKm >= 100_000_000
                            ? `${(legSpec.distanceKm / 100_000_000).toFixed(1)}억 km`
                            : `${Math.round(legSpec.distanceKm / 10_000).toLocaleString()}만 km`
                        }`
                      : body.description}
                </ThemedText>
              </View>

              <View style={styles.rowRight}>
                {isCurrentOrigin ? (
                  <ThemedText type="smallBold" themeColor="textSecondary" style={{ fontSize: 11 }}>
                    정박 중
                  </ThemedText>
                ) : legSpec ? (
                  <>
                    <View style={styles.timeCol}>
                      <ThemedText
                        type="smallBold"
                        style={{
                          color: isSelected ? theme.onTint : theme.text,
                          fontSize: 12,
                          fontVariant: ['tabular-nums'],
                        }}>
                        {formatDuration(legSpec.targetSeconds)}
                      </ThemedText>
                      {legPct > 0 ? (
                        <ThemedText
                          type="smallBold"
                          style={{
                            color: isSelected ? theme.onTint : theme.tint,
                            opacity: isSelected ? 0.9 : 1,
                            fontSize: 10.5,
                          }}>
                          진행 {legPct}%
                        </ThemedText>
                      ) : null}
                    </View>
                    {isSelected ? (
                      <Check size={15} color={theme.onTint} strokeWidth={2.4} />
                    ) : null}
                  </>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </ThemedModal>
  );
}

const styles = StyleSheet.create({
  originBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  originLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  originDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
  },
  returnBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  listContent: {
    gap: 7,
    paddingBottom: Spacing.one,
  },
  planetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  rowLeft: {
    flex: 1,
    gap: 3,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  planetOrb: {
    width: 11,
    height: 11,
    borderRadius: 99,
    borderWidth: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeCol: {
    alignItems: 'flex-end',
    gap: 1,
  },
});
