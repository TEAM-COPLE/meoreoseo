import { ChevronRight, MapPin, Search } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSearchPlaces } from '@/hooks/use-weather';
import type { City } from '@/lib/weather';

type Props = {
  /** 지역을 골랐을 때 */
  onSelect: (city: City) => void;
  disabled?: boolean;
};

/** 날씨 볼 국내 지역 고르기. 지역 이름을 직접 입력해서 찾고(예: 해운대, 판교, 강남구), 결과 중 하나를 누른다. */
export function WeatherCityPicker({ onSelect, disabled }: Props) {
  const theme = useTheme();
  const search = useSearchPlaces();
  const [query, setQuery] = useState('');

  function runSearch() {
    const trimmed = query.trim();
    if (!trimmed || search.isPending) return;
    Keyboard.dismiss();
    search.mutate(trimmed);
  }

  const results = search.data ?? [];

  return (
    <View style={styles.wrapper}>
      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <TextField
            label="국내 지역 검색"
            placeholder="예: 해운대, 판교, 강남구"
            leftIcon={<Search size={16} color={theme.textSecondary} strokeWidth={2} />}
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={runSearch}
            returnKeyType="search"
            autoCorrect={false}
            maxLength={50}
          />
        </View>
        <Button
          label="검색"
          onPress={runSearch}
          disabled={!query.trim() || search.isPending}
          style={styles.searchBtn}
        />
      </View>

      {search.isPending ? (
        <View
          style={[
            styles.stateBox,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          <ActivityIndicator size="small" color={theme.tint} />
          <ThemedText type="small" themeColor="textSecondary">
            지역을 찾고 있어요...
          </ThemedText>
        </View>
      ) : null}

      {search.error ? (
        <View
          style={[
            styles.stateBox,
            { backgroundColor: theme.dangerSoft, borderColor: theme.danger },
          ]}>
          <ThemedText type="small" themeColor="danger">
            검색하지 못했습니다. 잠시 후 다시 시도해 주세요.
          </ThemedText>
        </View>
      ) : null}

      {search.data && results.length === 0 ? (
        <View
          style={[
            styles.stateBox,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          <ThemedText type="small" themeColor="textSecondary">
            찾는 국내 지역이 없습니다. 시·구·동 이름으로 다시 입력해 보세요.
          </ThemedText>
        </View>
      ) : null}

      {results.length > 0 ? (
        <View
          style={[
            styles.listCard,
            { backgroundColor: theme.backgroundElement, borderColor: theme.border },
          ]}>
          <View style={[styles.listHeader, { borderBottomColor: theme.border }]}>
            <ThemedText type="small" themeColor="textSecondary">
              {`검색 결과 ${results.length}건`}
            </ThemedText>
          </View>

          {results.map((place, index) => (
            <Pressable
              key={place.id}
              accessibilityRole="button"
              accessibilityLabel={`${place.name} ${place.detail ?? ''} 날씨 보기`}
              disabled={disabled}
              onPress={() => {
                Keyboard.dismiss();
                onSelect(place);
              }}
              style={({ pressed }) => [
                styles.resultRow,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
                pressed && { backgroundColor: theme.backgroundSelected },
              ]}>
              <View style={[styles.pinBadge, { backgroundColor: theme.tintSoft }]}>
                <MapPin size={14} color={theme.tint} strokeWidth={2.1} />
              </View>

              <View style={styles.resultBody}>
                <ThemedText type="default" numberOfLines={1} style={styles.resultName}>
                  {place.name}
                </ThemedText>
                {place.detail ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {place.detail}
                  </ThemedText>
                ) : null}
              </View>

              <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.two,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  searchField: {
    flex: 1,
  },
  searchBtn: {
    minHeight: 46,
    paddingHorizontal: Spacing.three,
  },
  stateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three - 2,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  listCard: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
  },
  pinBadge: {
    width: 30,
    height: 30,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  resultBody: {
    flex: 1,
    gap: 2,
  },
  resultName: {
    fontWeight: '700',
  },
});
