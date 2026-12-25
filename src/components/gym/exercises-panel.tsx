import { router } from 'expo-router';
import { Calculator, Disc3, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTodayISO } from '@/hooks/use-today';
import type { ExerciseInfo } from '@/lib/gym-exercises';

import { Sheet } from './common';
import { CustomExerciseForm } from './custom-exercise-form';
import { ExerciseRow, useExerciseSearch } from './exercise-list';
import { toggleFavorite } from './exercise-picker';
import { OneRmCalculator } from './one-rm';
import { PlateCalculator } from './plates';

/** 한 번에 보여 줄 종목 수 */
const PAGE = 40;

const open = (info: ExerciseInfo) =>
  router.push({ pathname: '/gym/exercise', params: { key: info.key } });

/** 종목 탭: 종목 찾기, 직접 만들기, 계산기 */
export function ExercisesPanel() {
  const { results, controls, query, emptyText, history, prefs } = useExerciseSearch();
  const today = useTodayISO();
  const [count, setCount] = useState(PAGE);
  const [sheet, setSheet] = useState<'one-rm' | 'plates' | 'create' | null>(null);

  return (
    <>
      <View style={styles.tools}>
        <Button
          label="1RM 계산기"
          variant="secondary"
          size="small"
          icon={(color) => <Calculator size={14} color={color} strokeWidth={2.1} />}
          onPress={() => setSheet('one-rm')}
        />
        <Button
          label="원판 계산기"
          variant="secondary"
          size="small"
          icon={(color) => <Disc3 size={14} color={color} strokeWidth={2.1} />}
          onPress={() => setSheet('plates')}
        />
        <Button
          label="종목 만들기"
          variant="secondary"
          size="small"
          icon={(color) => <Plus size={14} color={color} strokeWidth={2.2} />}
          onPress={() => setSheet('create')}
        />
      </View>
      <Card>
        {controls}
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {results.length}종목
        </ThemedText>
        <View>
          {results.slice(0, count).map((info) => (
            <ExerciseRow
              key={info.key}
              info={info}
              last={history.byExercise.get(info.key)?.[0] ?? null}
              today={today}
              favorite={prefs.favorites.includes(info.key)}
              order={null}
              onPress={open}
              onFavorite={toggleFavorite}
            />
          ))}
          {results.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.empty}>
              {emptyText}
            </ThemedText>
          ) : null}
        </View>
        {results.length > count ? (
          <Button
            label={`더 보기 (${results.length - count}개)`}
            variant="secondary"
            onPress={() => setCount(count + PAGE)}
          />
        ) : null}
      </Card>

      {sheet === 'one-rm' ? (
        <Sheet title="1RM 계산기" onClose={() => setSheet(null)}>
          <OneRmCalculator initialUnit={prefs.unit} />
        </Sheet>
      ) : null}
      {sheet === 'plates' ? (
        <Sheet title="원판 계산기" onClose={() => setSheet(null)}>
          <PlateCalculator initialTarget="" initialUnit={prefs.unit} />
        </Sheet>
      ) : null}
      {sheet === 'create' ? (
        <CustomExerciseForm
          initialName={query.trim()}
          onClose={() => setSheet(null)}
          onSaved={open}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tools: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.four,
  },
});
