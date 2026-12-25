import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { SkeletonList } from '@/components/ui/loading-animation';
import { Card } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useBodyWeight, useGymCatalog, useGymHistory, useGymPrefs } from '@/hooks/use-gym';
import { todayISO } from '@/lib/dates';
import { errorMessage } from '@/lib/format';
import { draftFromSaved, toSavedExercises, type GymDraft } from '@/lib/gym-draft';
import { sessionTitle } from '@/lib/gym-history';
import { saveGymWorkout, useGymSlice } from '@/lib/gym-store';
import { generateId } from '@/lib/local-db';
import { workoutCalories, type Workout } from '@/lib/workouts';

import { createDraftStore, useDraft, type DraftStore } from './draft-store';
import { EditorHeader } from './editor-header';
import { EmptyScreen } from './empty-screen';
import { SessionInfoFields, type SessionInfo } from './session-info';
import { leaveToWorkouts, useLeaveGuard } from './use-leave-guard';
import { WorkoutEditor } from './workout-editor';

/** 지난 운동을 나중에 적는 화면 */
export function WorkoutLogger({ initialDate }: { initialDate?: string }) {
  const [store] = useState(() =>
    createDraftStore({ id: generateId(), title: '', memo: '', routineId: null, exercises: [] }),
  );
  const today = todayISO();
  return (
    <SessionForm
      store={store}
      row={null}
      initialDate={initialDate && initialDate <= today ? initialDate : today}
      initialInfo={{ title: '', minutes: null, intensity: 'moderate', calories: '', memo: '' }}
    />
  );
}

/** 저장한 기록을 고치는 화면. 예전 방식으로 적은 근력 기록도 열 수 있다. */
export function SavedSessionEditor({ id }: { id: string }) {
  const { history, rows, isPending } = useGymHistory();
  const prefs = useGymPrefs();
  const row = rows.get(id);
  const workout = history.workouts.find((item) => item.id === id);

  if (!row || !workout) {
    return isPending ? (
      <EmptyScreen>
        <SkeletonList />
      </EmptyScreen>
    ) : (
      <EmptyScreen text="운동 기록을 찾을 수 없어요. 이미 지웠을 수 있어요.">
        <Button label="운동 화면으로" variant="secondary" onPress={leaveToWorkouts} />
      </EmptyScreen>
    );
  }
  const draft: GymDraft = {
    id,
    title: row.title,
    memo: row.memo ?? '',
    routineId: row.routine_id,
    exercises: draftFromSaved(workout.exercises, prefs, 'value'),
  };
  return <SavedSessionForm draft={draft} row={row} />;
}

function SavedSessionForm({ draft, row }: { draft: GymDraft; row: Workout }) {
  // 처음 열었을 때의 내용으로 시작하고, 뒤에서 새로 받아 와도 적던 것을 덮어쓰지 않는다.
  const [store] = useState(() => createDraftStore(draft));
  return (
    <SessionForm
      store={store}
      row={row}
      initialDate={row.workout_date}
      initialInfo={{
        title: row.title,
        minutes: row.duration_minutes,
        intensity: row.intensity,
        calories: row.calories === null ? '' : String(row.calories),
        memo: row.memo ?? '',
      }}
    />
  );
}

function SessionForm({
  store,
  row,
  initialDate,
  initialInfo,
}: {
  store: DraftStore;
  /** 고치는 기록. 새로 적을 때는 null */
  row: Workout | null;
  initialDate: string;
  initialInfo: SessionInfo;
}) {
  const draft = useDraft(store);
  const catalog = useGymCatalog();
  const userId = useGymSlice('userId');
  const bodyWeight = useBodyWeight();
  const [first] = useState(() => ({ draft: store.get(), info: initialInfo, date: initialDate }));
  const [date, setDate] = useState(initialDate);
  const [info, setInfo] = useState(initialInfo);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useLeaveGuard(
    () => store.get() !== first.draft || info !== first.info || date !== first.date,
  );

  const exercises = toSavedExercises(draft, false);
  const titleHint = sessionTitle(exercises, catalog);
  const values = {
    workout_date: date,
    category: 'strength' as const,
    activity: 'gym',
    title: info.title.trim() || titleHint,
    intensity: info.intensity,
    duration_minutes: info.minutes,
    distance_km: null,
    sets: [],
    weight_kg: row?.weight_kg ?? bodyWeight,
    calories: info.calories ? Number(info.calories) : null,
    memo: info.memo.trim() || null,
    exercises,
    ...timesOf(row, date, info.minutes),
    routine_id: row?.routine_id ?? null,
  };

  async function save() {
    if (exercises.length === 0) {
      setError('종목을 넣고 세트를 하나 이상 적어 주세요. ✓ 가 켜진 세트만 저장돼요.');
      return;
    }
    if (date > todayISO()) {
      setError('아직 오지 않은 날에는 기록할 수 없어요.');
      return;
    }
    setSaving(true);
    try {
      await saveGymWorkout(draft.id, values);
      if (row && router.canGoBack()) router.back();
      else router.replace({ pathname: '/gym/workout', params: { id: draft.id } });
    } catch (e) {
      setSaving(false);
      setError(errorMessage(e));
    }
  }

  return (
    <WorkoutEditor
      store={store}
      mode={row ? 'edit' : 'log'}
      date={date}
      exceptId={draft.id}
      header={
        <View style={styles.header}>
          <EditorHeader title={row ? '기록 고치기' : '지난 운동 적기'} onBack={leave}>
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
          <DateField
            label="운동한 날"
            value={date}
            onChange={(next) => {
              if (next) setDate(next);
              setError(null);
            }}
          />
          <SessionInfoFields
            info={info}
            titleHint={titleHint}
            kcal={workoutCalories({ ...values, calories: null }, null)}
            knowsWeight={values.weight_kg !== null}
            onChange={(patch) => {
              setInfo((current) => ({ ...current, ...patch }));
              setError(null);
            }}
          />
        </Card>
      }
    />
  );
}

/** 시작한 시각은 그대로 두고, 바꾼 날짜와 운동 시간에 맞춰 다시 계산한다. */
function timesOf(row: Workout | null, date: string, minutes: number | null) {
  if (!row?.started_at) return { started_at: null, ended_at: null };
  const started = new Date(row.started_at);
  if (date !== row.workout_date) {
    const [year, month, day] = date.split('-').map(Number);
    started.setFullYear(year, month - 1, day);
  }
  return {
    started_at: started.toISOString(),
    ended_at: new Date(started.getTime() + (minutes ?? 0) * 60 * 1000).toISOString(),
  };
}

const styles = StyleSheet.create({
  header: {
    gap: 6,
    paddingBottom: Spacing.two,
  },
});
