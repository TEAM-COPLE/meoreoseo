import { router } from 'expo-router';
import { ArrowDown, ArrowUp, Copy, Download, Pencil, Play, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useDeleteGymRoutine, useGymRoutines, type GymRoutine } from '@/hooks/use-gym';
import { useTheme } from '@/hooks/use-theme';
import { WEEKDAY_LABELS } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import { formatRest, type GymExercise } from '@/lib/gym';
import { moveRoutine, planLabel, routineMinutes } from '@/lib/gym-routines';
import { saveToOutbox, type GymRoutineValues } from '@/lib/gym-store';
import { routinesFromTemplate, type GymTemplate } from '@/lib/gym-templates';
import { generateId } from '@/lib/local-db';
import { formatMinutes } from '@/lib/workouts';

import { GroupBadge, MenuRow, Sheet } from './common';
import { useStartWorkout } from './use-start-workout';

/** 루틴 미리 보기와, 앱이 추천하는 루틴 */

/** 예: "월·목", 정하지 않았으면 null */
export function weekdaysText(weekdays: readonly number[]): string | null {
  return weekdays.length > 0 ? weekdays.map((day) => WEEKDAY_LABELS[day]).join('·') : null;
}

/** 루틴에 든 종목들을 한 줄씩 보여 준다. */
function PlanList({ exercises }: { exercises: readonly GymExercise[] }) {
  const theme = useTheme();
  const groups = [...new Set(exercises.flatMap((entry) => entry.group ?? []))];
  return (
    <View>
      {exercises.map((entry, index) => (
        <View key={index} style={[styles.plan, { borderBottomColor: theme.border }]}>
          <View style={styles.planTop}>
            <ThemedText type="smallBold" style={styles.planName}>
              {entry.name}
            </ThemedText>
            {entry.group ? <GroupBadge group={groups.indexOf(entry.group) + 1} /> : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {planLabel(entry)}
            {entry.rest ? ` · 쉬기 ${formatRest(entry.rest)}` : ''}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

function valuesOf(routine: GymRoutine): GymRoutineValues {
  const { name, folder, weekdays, memo, sort, exercises } = routine;
  return { name, folder, weekdays, memo, sort, exercises };
}

/** 내 루틴 하나를 미리 보고, 시작하거나 고치는 창 */
export function RoutineSheet({ routine, onClose }: { routine: GymRoutine; onClose: () => void }) {
  const { routines } = useGymRoutines();
  const start = useStartWorkout();
  const remove = useDeleteGymRoutine();
  const [error, setError] = useState<string | null>(null);
  const up = moveRoutine(routines, routine.id, -1);
  const down = moveRoutine(routines, routine.id, 1);
  const days = weekdaysText(routine.weekdays);

  async function save(list: readonly { id: string; values: GymRoutineValues }[]) {
    try {
      await saveToOutbox(list.map((item) => ({ kind: 'routine', ...item })));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function move(changed: readonly GymRoutine[]) {
    void save(changed.map((item) => ({ id: item.id, values: valuesOf(item) })));
  }

  async function copy() {
    await save([
      {
        id: generateId(),
        values: {
          ...valuesOf(routine),
          name: `${routine.name.slice(0, 56)} 사본`,
          weekdays: [],
          sort: Math.max(...routines.map((item) => item.sort)) + 1,
        },
      },
    ]);
    onClose();
  }

  async function deleteRoutine() {
    if (
      !(await confirm({
        title: `'${routine.name}' 루틴을 지울까요?`,
        message: '이 루틴으로 한 운동 기록은 그대로 남아요.',
        confirmLabel: '지우기',
      }))
    ) {
      return;
    }
    try {
      await remove.mutateAsync(routine.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Sheet
      title={routine.name}
      onClose={onClose}
      footer={
        <View style={styles.footer}>
          <Button
            label="고치기"
            variant="secondary"
            icon={(color) => <Pencil size={14} color={color} strokeWidth={2.2} />}
            onPress={() => {
              onClose();
              router.push({ pathname: '/gym/routine', params: { id: routine.id } });
            }}
          />
          <Button
            label="이 루틴으로 시작"
            disabled={!start.ready}
            icon={(color) => <Play size={14} color={color} strokeWidth={2.4} />}
            onPress={() => {
              onClose();
              start.routine(routine);
            }}
            style={styles.main}
          />
        </View>
      }>
      <ThemedText type="small" themeColor="textSecondary">
        {[
          days ? `${days}요일` : null,
          `${routine.exercises.length}종목`,
          `약 ${formatMinutes(routineMinutes(routine.exercises))}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </ThemedText>
      {routine.memo ? <ThemedText type="small">{routine.memo}</ThemedText> : null}
      <PlanList exercises={routine.exercises} />
      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
      <View>
        {up.length > 0 ? (
          <MenuRow icon={ArrowUp} label="위로 옮기기" onPress={() => move(up)} />
        ) : null}
        {down.length > 0 ? (
          <MenuRow icon={ArrowDown} label="아래로 옮기기" onPress={() => move(down)} />
        ) : null}
        <MenuRow icon={Copy} label="똑같은 루틴 하나 더 만들기" onPress={() => void copy()} />
        <MenuRow icon={Trash2} label="지우기" danger onPress={() => void deleteRoutine()} />
      </View>
    </Sheet>
  );
}

/** 추천 루틴 묶음 하나를 미리 보고, 내 루틴으로 가져오는 창 */
export function TemplateSheet({ template, onClose }: { template: GymTemplate; onClose: () => void }) {
  const { routines } = useGymRoutines();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstSort = Math.max(-1, ...routines.map((routine) => routine.sort)) + 1;
  const days = routinesFromTemplate(template, firstSort);

  async function take() {
    setSaving(true);
    try {
      await saveToOutbox(days.map((values) => ({ kind: 'routine', id: generateId(), values })));
      onClose();
    } catch (e) {
      setSaving(false);
      setError(errorMessage(e));
    }
  }

  return (
    <Sheet
      title={template.name}
      onClose={onClose}
      footer={
        <Button
          label={days.length > 1 ? `내 루틴으로 가져오기 (${days.length}개)` : '내 루틴으로 가져오기'}
          loading={saving}
          icon={(color) => <Download size={15} color={color} strokeWidth={2.2} />}
          onPress={() => void take()}
        />
      }>
      <ThemedText type="small" themeColor="textSecondary">
        {template.frequency} · {template.description}
      </ThemedText>
      {days.map((day) => (
        <View key={day.name} style={styles.day}>
          <ThemedText type="smallBold">
            {day.name}
            <ThemedText type="small" themeColor="textSecondary">
              {'  '}
              {weekdaysText(day.weekdays)} · 약 {formatMinutes(routineMinutes(day.exercises))}
            </ThemedText>
          </ThemedText>
          <PlanList exercises={day.exercises} />
        </View>
      ))}
      <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
        무게는 비어 있어요. 처음에는 정한 횟수를 하고 두세 번 더 할 수 있을 만한 무게로 시작하세요.
        가져온 뒤에는 요일, 종목, 세트를 마음대로 고칠 수 있어요.
      </ThemedText>
      {error ? (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  plan: {
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  planTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  planName: {
    flexShrink: 1,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  main: {
    flex: 1,
  },
  day: {
    gap: 2,
    paddingTop: Spacing.two,
  },
});
