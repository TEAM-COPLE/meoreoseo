import { useLocalSearchParams } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip, ChipRow } from '@/components/gym/common';
import { createDraftStore, useDraft } from '@/components/gym/draft-store';
import { EditorHeader } from '@/components/gym/editor-header';
import { EmptyScreen } from '@/components/gym/empty-screen';
import {
  leaveToWorkouts,
  useDeleteAndLeave,
  useLeaveGuard,
} from '@/components/gym/use-leave-guard';
import { WorkoutEditor } from '@/components/gym/workout-editor';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { SkeletonList } from '@/components/ui/loading-animation';
import { Card } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import {
  useDeleteGymRoutine,
  useGymHistory,
  useGymPrefs,
  useGymRoutines,
  type GymRoutine,
} from '@/hooks/use-gym';
import { todayISO, WEEKDAY_LABELS } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import type { GymExercise } from '@/lib/gym';
import { draftFromSaved, toRoutineExercises } from '@/lib/gym-draft';
import { saveToOutbox, useGymSlice } from '@/lib/gym-store';
import { generateId } from '@/lib/local-db';

/**
 * 루틴을 만들거나 고치는 화면.
 * - /gym/routine           새로 만들기
 * - /gym/routine?id=…      고치기
 * - /gym/routine?from=…    끝낸 운동 기록으로 만들기
 */
export default function GymRoutineScreen() {
  const { id, from } = useLocalSearchParams<{ id?: string; from?: string }>();
  const { routines, isPending } = useGymRoutines();
  const history = useGymHistory();
  const { leaving, deleteAndLeave } = useDeleteAndLeave();
  const routine = id ? routines.find((item) => item.id === id) : undefined;
  const workout = from ? history.history.workouts.find((item) => item.id === from) : undefined;

  if ((id && !routine) || (from && !workout)) {
    if (leaving) return <EmptyScreen />;
    return isPending || history.isPending ? (
      <EmptyScreen>
        <SkeletonList />
      </EmptyScreen>
    ) : (
      <EmptyScreen text={id ? '루틴을 찾을 수 없어요. 이미 지웠을 수 있어요.' : '운동 기록을 찾을 수 없어요.'}>
        <Button label="운동 화면으로" variant="secondary" onPress={leaveToWorkouts} />
      </EmptyScreen>
    );
  }
  return (
    <RoutineForm
      key={id ?? from ?? 'new'}
      routine={routine ?? null}
      initialName={workout?.title ?? ''}
      initialExercises={workout?.exercises ?? []}
      deleteAndLeave={deleteAndLeave}
    />
  );
}

function RoutineForm({
  routine,
  initialName,
  initialExercises,
  deleteAndLeave,
}: {
  /** 고칠 루틴. 새로 만들 때는 null */
  routine: GymRoutine | null;
  initialName: string;
  initialExercises: readonly GymExercise[];
  deleteAndLeave: ReturnType<typeof useDeleteAndLeave>['deleteAndLeave'];
}) {
  const prefs = useGymPrefs();
  const userId = useGymSlice('userId');
  const { routines } = useGymRoutines();
  const deleteRoutine = useDeleteGymRoutine();
  // 처음 열었을 때의 내용으로 시작하고, 뒤에서 새로 받아 와도 적던 것을 덮어쓰지 않는다.
  const [store] = useState(() =>
    createDraftStore({
      id: routine?.id ?? generateId(),
      title: '',
      memo: '',
      routineId: null,
      exercises: draftFromSaved(routine?.exercises ?? initialExercises, prefs, 'value'),
    }),
  );
  const [firstDraft] = useState(() => store.get());
  const draft = useDraft(store);
  const [first] = useState(() => ({
    name: routine?.name ?? initialName,
    folder: routine?.folder ?? '',
    weekdays: routine?.weekdays ?? [],
    memo: routine?.memo ?? '',
  }));
  const [form, setForm] = useState(first);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useLeaveGuard(() => form !== first || store.get() !== firstDraft);
  const folders = [...new Set(routines.flatMap((item) => item.folder ?? []))];

  function change(patch: Partial<typeof form>) {
    setForm((current) => ({ ...current, ...patch }));
    setError(null);
  }

  async function save() {
    const name = form.name.trim();
    if (!name) {
      setError('루틴 이름을 적어 주세요.');
      return;
    }
    if (draft.exercises.length === 0) {
      setError('종목을 하나 이상 넣어 주세요.');
      return;
    }
    setSaving(true);
    try {
      await saveToOutbox([
        {
          kind: 'routine',
          id: draft.id,
          values: {
            name,
            folder: form.folder.trim() || null,
            weekdays: [...form.weekdays].sort((a, b) => a - b),
            memo: form.memo.trim() || null,
            sort: routine?.sort ?? Math.max(-1, ...routines.map((item) => item.sort)) + 1,
            exercises: toRoutineExercises(draft),
          },
        },
      ]);
      leaveToWorkouts();
    } catch (e) {
      setSaving(false);
      setError(errorMessage(e));
    }
  }

  async function remove() {
    if (
      !routine ||
      !(await confirm({
        title: `'${routine.name}' 루틴을 지울까요?`,
        message: '이 루틴으로 한 운동 기록은 그대로 남아요.',
        confirmLabel: '지우기',
      }))
    ) {
      return;
    }
    try {
      await deleteAndLeave(() => deleteRoutine.mutateAsync(routine.id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <WorkoutEditor
      store={store}
      mode="routine"
      date={todayISO()}
      header={
        <View style={styles.header}>
          <EditorHeader title={routine ? '루틴 고치기' : '루틴 만들기'} onBack={leave}>
            <Button
              label="저장"
              size="small"
              loading={saving}
              disabled={userId === null}
              onPress={() => void save()}
            />
          </EditorHeader>
          {error ? (
            <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
              {error}
            </ThemedText>
          ) : null}
        </View>
      }
      intro={
        <Card>
          <TextField
            label="루틴 이름"
            value={form.name}
            onChangeText={(name) => change({ name })}
            placeholder="예: 가슴·삼두"
            maxLength={60}
          />
          <View style={styles.group}>
            <ThemedText type="small" themeColor="textSecondary">
              하는 요일 (선택)
            </ThemedText>
            <ChipRow>
              {WEEKDAY_LABELS.map((label, day) => {
                const selected = form.weekdays.includes(day);
                return (
                  <Chip
                    key={label}
                    label={label}
                    selected={selected}
                    onPress={() =>
                      change({
                        weekdays: selected
                          ? form.weekdays.filter((item) => item !== day)
                          : [...form.weekdays, day],
                      })
                    }
                  />
                );
              })}
            </ChipRow>
            <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
              고른 요일에는 운동 화면 맨 위에 이 루틴을 먼저 보여 줘요.
            </ThemedText>
          </View>
          <TextField
            label="묶음 이름 (선택)"
            value={form.folder}
            onChangeText={(folder) => change({ folder })}
            placeholder="예: 4분할"
            maxLength={30}
          />
          {folders.length > 0 ? (
            <ChipRow>
              {folders.map((folder) => (
                <Chip
                  key={folder}
                  label={folder}
                  selected={form.folder.trim() === folder}
                  onPress={() => change({ folder: form.folder.trim() === folder ? '' : folder })}
                />
              ))}
            </ChipRow>
          ) : null}
          <TextField
            label="메모 (선택)"
            value={form.memo}
            onChangeText={(memo) => change({ memo })}
            placeholder="예: 어깨가 아프면 숄더프레스는 가볍게"
            maxLength={500}
            multiline
            minHeight={56}
          />
        </Card>
      }
      outro={
        routine ? (
          <Button
            label="이 루틴 지우기"
            variant="danger"
            icon={(color) => <Trash2 size={15} color={color} strokeWidth={2} />}
            loading={deleteRoutine.isPending}
            onPress={() => void remove()}
          />
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 6,
    paddingBottom: Spacing.two,
  },
  group: {
    gap: 6,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
});
