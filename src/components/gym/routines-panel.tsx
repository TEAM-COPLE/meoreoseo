import { router } from 'expo-router';
import { ChevronRight, Plus, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card, ListStatus } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useGymHistory, useGymRoutines, type GymRoutine } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { agoText } from '@/lib/gym';
import { groupRoutines, routineMinutes } from '@/lib/gym-routines';
import { GYM_TEMPLATES, type GymTemplate } from '@/lib/gym-templates';
import { formatMinutes } from '@/lib/workouts';

import { CardTitle } from './common';
import { RoutineSheet, TemplateSheet, weekdaysText } from './routine-sheets';
import { useStartWorkout } from './use-start-workout';

/** 루틴 탭: 내 루틴 목록과 추천 루틴 */
export function RoutinesPanel({ wide }: { wide: boolean }) {
  const { routines, isPending, error, refetch } = useGymRoutines();
  const { history } = useGymHistory();
  const today = useTodayISO();
  const [openId, setOpenId] = useState<string | null>(null);
  const [template, setTemplate] = useState<GymTemplate | null>(null);
  // 창을 연 채로 순서를 바꾸거나 고쳐도 늘 지금 내용을 보여 주도록 id 로 찾는다.
  const opened = routines.find((routine) => routine.id === openId);
  const lastDone = (id: string) => {
    const date = history.workouts.find((workout) => workout.routineId === id)?.date;
    if (!date) return '아직 안 해 봄';
    const ago = agoText(date, today);
    return ago === '오늘' || ago === '어제' ? `${ago} 함` : `${ago}에 함`;
  };

  return (
    <>
      <Button
        label="루틴 만들기"
        icon={(color) => <Plus size={16} color={color} strokeWidth={2.3} />}
        onPress={() => router.push('/gym/routine')}
      />
      {routines.length === 0 ? (
        <ListStatus
          loading={isPending}
          error={error}
          empty
          emptyText="자주 하는 종목과 세트를 루틴으로 만들어 두면, 단추 하나로 운동을 시작할 수 있어요. 아래의 추천 루틴을 가져와도 좋아요."
          onRetry={() => refetch()}
        />
      ) : null}

      {groupRoutines(routines).map(({ folder, routines: list }) => (
        <View key={folder ?? ''} style={styles.group}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            {folder ?? '내 루틴'}
          </ThemedText>
          <View style={wide ? styles.grid : styles.group}>
            {list.map((routine) => (
              <RoutineCard
                key={routine.id}
                routine={routine}
                lastDone={lastDone(routine.id)}
                wide={wide}
                onOpen={() => setOpenId(routine.id)}
              />
            ))}
          </View>
        </View>
      ))}

      <Card>
        <CardTitle title="추천 루틴" right={<TemplateIcon />} />
        <View>
          {GYM_TEMPLATES.map((item) => (
            <TemplateRow key={item.id} template={item} onPress={() => setTemplate(item)} />
          ))}
        </View>
      </Card>

      {opened ? <RoutineSheet routine={opened} onClose={() => setOpenId(null)} /> : null}
      {template ? <TemplateSheet template={template} onClose={() => setTemplate(null)} /> : null}
    </>
  );
}

function RoutineCard({
  routine,
  lastDone,
  wide,
  onOpen,
}: {
  routine: GymRoutine;
  lastDone: string;
  wide: boolean;
  onOpen: () => void;
}) {
  const start = useStartWorkout();
  const days = weekdaysText(routine.weekdays);
  return (
    <Card style={wide ? styles.gridItem : undefined}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${routine.name} 루틴 보기`}
          onPress={onOpen}
          style={({ pressed }) => [styles.flex, { opacity: pressed ? 0.6 : 1 }]}>
          <ThemedText type="default" style={styles.name} numberOfLines={1}>
            {routine.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {routine.exercises.map((entry) => entry.name).join(', ')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {[days, `약 ${formatMinutes(routineMinutes(routine.exercises))}`, lastDone]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
        </Pressable>
        <Button
          label="시작"
          size="small"
          disabled={!start.ready}
          onPress={() => start.routine(routine)}
        />
      </View>
    </Card>
  );
}

function TemplateIcon() {
  const theme = useTheme();
  return <Sparkles size={16} color={theme.textSecondary} strokeWidth={2} />;
}

function TemplateRow({ template, onPress }: { template: GymTemplate; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        styles.template,
        { borderTopColor: theme.border, opacity: pressed ? 0.6 : 1 },
      ]}>
      <View style={styles.flex}>
        <ThemedText type="smallBold">{template.name}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
          {template.frequency} · {template.days.map((day) => day.name).join(', ')}
        </ThemedText>
      </View>
      <ChevronRight size={16} color={theme.textSecondary} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.two,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  gridItem: {
    flexGrow: 1,
    flexBasis: 340,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontWeight: '700',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  template: {
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
