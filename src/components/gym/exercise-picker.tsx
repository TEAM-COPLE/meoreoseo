import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Spacing } from '@/constants/theme';
import { todayISO } from '@/lib/dates';
import type { ExerciseInfo } from '@/lib/gym-exercises';
import { changePrefs } from '@/lib/gym-store';

import { CustomExerciseForm } from './custom-exercise-form';
import { ExerciseRow, useExerciseSearch } from './exercise-list';

/** 기록이나 루틴에 넣을 종목을 고르는 창 */
export function ExercisePicker({
  title,
  multiple,
  similarTo = null,
  onPick,
  onClose,
}: {
  title: string;
  /** true 면 여러 개를 골라 한꺼번에 넣는다. false 면 누르는 순간 정해진다 */
  multiple: boolean;
  /** 바꾸려는 종목. 넘기면 같은 근육을 쓰는 종목부터 보여 준다 */
  similarTo?: ExerciseInfo | null;
  onPick: (infos: readonly ExerciseInfo[], superset: boolean) => void;
  onClose: () => void;
}) {
  const { results, controls, query, emptyText, history, prefs } = useExerciseSearch(similarTo);
  const [picked, setPicked] = useState<readonly ExerciseInfo[]>([]);
  const [creating, setCreating] = useState(false);
  const today = todayISO();

  function press(info: ExerciseInfo) {
    if (!multiple) {
      onPick([info], false);
      return;
    }
    setPicked((list) =>
      list.some((item) => item.key === info.key)
        ? list.filter((item) => item.key !== info.key)
        : [...list, info],
    );
  }

  // 창 두 개를 겹쳐 띄우지 않고, 만드는 동안에는 고르기 창을 잠시 내린다. 고른 것은 그대로 남는다.
  if (creating) {
    return (
      <CustomExerciseForm
        initialName={query.trim()}
        onClose={() => setCreating(false)}
        onSaved={press}
      />
    );
  }

  return (
    <ThemedModal visible onClose={onClose} maxWidth={560} cardStyle={styles.card}>
      <ModalHeader
        title={title}
        onClose={onClose}
        right={
          <Button
            label="종목 만들기"
            size="small"
            variant="secondary"
            icon={(color) => <Plus size={13} color={color} strokeWidth={2.2} />}
            onPress={() => setCreating(true)}
          />
        }
      />
      {controls}
      <FlatList
        data={results}
        keyExtractor={(info) => info.key}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={14}
        style={styles.list}
        renderItem={({ item }) => (
          <ExerciseRow
            info={item}
            last={history.byExercise.get(item.key)?.[0] ?? null}
            today={today}
            favorite={prefs.favorites.includes(item.key)}
            order={multiple ? picked.findIndex((info) => info.key === item.key) + 1 : null}
            onPress={press}
            onFavorite={toggleFavorite}
          />
        )}
        extraData={[picked, prefs.favorites]}
        ListEmptyComponent={
          <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
            {emptyText}
          </ThemedText>
        }
      />
      {multiple ? (
        <View style={styles.footer}>
          {picked.length > 1 ? (
            <Button
              label="슈퍼세트로 넣기"
              variant="secondary"
              onPress={() => onPick(picked, true)}
            />
          ) : null}
          <Button
            label={picked.length > 0 ? `${picked.length}개 넣기` : '종목을 골라 주세요'}
            disabled={picked.length === 0}
            onPress={() => onPick(picked, false)}
            style={styles.submit}
          />
        </View>
      ) : null}
    </ThemedModal>
  );
}

export function toggleFavorite(info: ExerciseInfo, on: boolean) {
  changePrefs({ favorites: { [info.key]: on } });
}

const styles = StyleSheet.create({
  // 걸러 낸 종목 수가 바뀌어도 창 크기가 출렁이지 않게 높이를 고정한다.
  card: {
    height: '100%',
    padding: Spacing.three,
    gap: Spacing.two + 2,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.five,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  submit: {
    flex: 1,
  },
});
