import { Check, Search, Star } from 'lucide-react-native';
import { memo, useState, type PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useGymCatalog, useGymHistory, useGymPrefs } from '@/hooks/use-gym';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { agoText, setLabel, trackingOf } from '@/lib/gym';
import {
  EQUIPMENT_OPTIONS,
  equipmentLabel,
  groupOf,
  MUSCLE_GROUPS,
  MUSCLE_LABELS,
  searchExercises,
  type Equipment,
  type ExerciseCatalog,
  type ExerciseInfo,
  type MuscleGroup,
} from '@/lib/gym-exercises';
import { topSet, type ExerciseSession, type GymHistory } from '@/lib/gym-history';
import type { GymPrefs } from '@/lib/gym-prefs';

import { Chip, ChipRow, useGold } from './common';

/** 종목 고르기 창과 "종목" 탭이 함께 쓰는 검색·거르기·목록의 한 줄 */

type Scope = 'all' | 'similar' | 'favorite' | 'recent' | 'custom' | MuscleGroup;

/** 최근에 한 종목으로 보여 줄 개수 */
const RECENT_COUNT = 30;

function filterExercises(
  { list, byKey }: ExerciseCatalog,
  history: GymHistory,
  prefs: GymPrefs,
  scope: Scope,
  equipment: Equipment | null,
  query: string,
  similarTo: ExerciseInfo | null,
): readonly ExerciseInfo[] {
  let found: readonly ExerciseInfo[];
  if (scope === 'recent') {
    const keys = new Set(
      history.workouts.flatMap((workout) => workout.exercises.map((entry) => entry.exercise)),
    );
    found = [...keys].flatMap((key) => byKey.get(key) ?? []).slice(0, RECENT_COUNT);
  } else {
    const count = (info: ExerciseInfo) => history.byExercise.get(info.key)?.length ?? 0;
    const inScope = (info: ExerciseInfo) => {
      if (scope === 'all') return true;
      if (scope === 'similar') {
        return info.muscle === similarTo?.muscle && info.key !== similarTo.key;
      }
      if (scope === 'favorite') return prefs.favorites.includes(info.key);
      if (scope === 'custom') return info.customId !== undefined;
      return groupOf(info.muscle) === scope;
    };
    found = list
      .filter(inScope)
      // 자주 하는 종목이 먼저 온다. 횟수가 같으면 원래 순서를 지킨다.
      .sort((a, b) => count(b) - count(a));
  }
  if (equipment) found = found.filter((info) => info.equipment === equipment);
  return searchExercises(found, query);
}

/**
 * 검색 칸과 거르기 단추, 그리고 걸러 낸 종목들
 * @param similarTo 넘기면 이 종목과 같은 근육을 쓰는 "비슷한 종목"부터 보여 준다
 */
export function useExerciseSearch(similarTo: ExerciseInfo | null = null) {
  const catalog = useGymCatalog();
  const { history } = useGymHistory();
  const prefs = useGymPrefs();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<Scope>(similarTo ? 'similar' : 'all');
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  // 이름을 적어 찾을 때는 비슷한 종목에만 갇히지 않고 전체에서 찾는다.
  const searched = scope === 'similar' && query.trim() ? 'all' : scope;
  const results = filterExercises(
    catalog,
    history,
    prefs,
    searched,
    equipment,
    query,
    similarTo,
  );

  const controls = (
    <View style={styles.controls}>
      <SearchBox value={query} onChange={setQuery} />
      <FilterRow>
        {similarTo ? (
          <Chip
            label="비슷한 종목"
            selected={scope === 'similar'}
            onPress={() => setScope('similar')}
          />
        ) : null}
        <Chip label="전체" selected={scope === 'all'} onPress={() => setScope('all')} />
        <Chip
          label="즐겨찾기"
          icon={Star}
          selected={scope === 'favorite'}
          onPress={() => setScope('favorite')}
        />
        <Chip label="최근" selected={scope === 'recent'} onPress={() => setScope('recent')} />
        {MUSCLE_GROUPS.map((group) => (
          <Chip
            key={group.value}
            label={group.label}
            selected={scope === group.value}
            onPress={() => setScope(group.value)}
          />
        ))}
        <Chip label="내가 만든 종목" selected={scope === 'custom'} onPress={() => setScope('custom')} />
      </FilterRow>
      <FilterRow>
        <Chip
          label="모든 기구"
          selected={equipment === null}
          onPress={() => setEquipment(null)}
        />
        {EQUIPMENT_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={equipment === option.value}
            onPress={() => setEquipment(option.value)}
          />
        ))}
      </FilterRow>
    </View>
  );
  const emptyText =
    scope === 'favorite' && !query
      ? '즐겨찾기한 종목이 없어요. 종목 오른쪽의 별을 눌러 보세요.'
      : scope === 'recent' && !query
        ? '아직 기록한 종목이 없어요.'
        : scope === 'custom' && !query
          ? '직접 만든 종목이 없어요.'
          : '찾는 종목이 없어요. "종목 만들기"로 직접 만들 수 있어요.';
  return { results, controls, query, emptyText, history, prefs };
}

/** 좁은 화면에서는 옆으로 밀어 보고, 넓은 화면에서는 여러 줄로 편다. */
function FilterRow({ children }: PropsWithChildren) {
  const { isMobile } = useResponsive();
  if (!isMobile) return <ChipRow>{children}</ChipRow>;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.filters}
      style={styles.filterScroll}>
      {children}
    </ScrollView>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glass = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : null;
  return (
    <View
      style={[
        styles.search,
        glass,
        {
          backgroundColor: glass?.backgroundColor ?? theme.backgroundSelected,
          borderColor: glass?.borderColor ?? theme.border,
        },
      ]}>
      <Search size={16} color={theme.textSecondary} strokeWidth={2} />
      <TextInput
        accessibilityLabel="종목 찾기"
        value={value}
        onChangeText={onChange}
        placeholder="이름이나 첫소리로 찾기 (예: 벤치, ㅂㅊ)"
        placeholderTextColor={theme.textSecondary}
        autoCorrect={false}
        returnKeyType="search"
        style={[styles.searchInput, { color: theme.text }]}
      />
    </View>
  );
}

/** 종목 한 줄 */
export const ExerciseRow = memo(function ExerciseRow({
  info,
  last,
  today,
  favorite,
  order,
  onPress,
  onFavorite,
}: {
  info: ExerciseInfo;
  /** 가장 최근에 한 기록 */
  last: ExerciseSession | null;
  today: string;
  favorite: boolean;
  /** 여러 개를 고를 때 몇 번째로 골랐는지. 고르지 않았으면 0, 고르는 화면이 아니면 null */
  order: number | null;
  onPress: (info: ExerciseInfo) => void;
  onFavorite: (info: ExerciseInfo, on: boolean) => void;
}) {
  const theme = useTheme();
  const gold = useGold();
  const best = last ? topSet(last.entry) : null;
  const selected = Boolean(order);
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: selected ? theme.tintSoft : 'transparent', borderBottomColor: theme.border },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={order === null ? undefined : { selected }}
        accessibilityLabel={info.name}
        onPress={() => onPress(info)}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.6 : 1 }]}>
        {order !== null ? (
          <View
            style={[
              styles.order,
              {
                backgroundColor: selected ? theme.tint : 'transparent',
                borderColor: selected ? theme.tint : theme.textSecondary,
              },
            ]}>
            {selected ? <Check size={13} color={theme.onTint} strokeWidth={3} /> : null}
          </View>
        ) : null}
        <View style={styles.rowText}>
          <ThemedText type="smallBold" style={styles.rowName}>
            {info.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.caption}>
            {MUSCLE_LABELS[info.muscle]} · {equipmentLabel(info.equipment)}
            {last
              ? ` · ${agoText(last.date, today)}${
                  best ? ` ${setLabel(best, trackingOf(last.entry), last.entry.unit ?? 'kg')}` : ''
                }`
              : ''}
          </ThemedText>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${info.name} 즐겨찾기`}
        accessibilityState={{ selected: favorite }}
        hitSlop={8}
        onPress={() => onFavorite(info, !favorite)}
        style={({ pressed }) => [styles.star, { opacity: pressed ? 0.5 : 1 }]}>
        <Star
          size={17}
          color={favorite ? gold : theme.textSecondary}
          fill={favorite ? gold : 'transparent'}
          strokeWidth={1.8}
        />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  controls: {
    gap: Spacing.two,
  },
  search: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: 12,
    borderRadius: Radius.medium,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: 40,
    fontSize: 15,
    paddingVertical: 0,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filters: {
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowMain: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
    paddingVertical: 7,
  },
  order: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    fontSize: 15,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  star: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
