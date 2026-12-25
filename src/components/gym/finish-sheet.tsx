import { useState } from 'react';

import { ThemedText } from '@/components/themed-text';
import { FormModal } from '@/components/ui/form-modal';
import { useBodyWeight, useGymCatalog, useGymHistory, useGymRoutines } from '@/hooks/use-gym';
import { toISODate } from '@/lib/dates';
import { errorMessage } from '@/lib/format';
import { formatVolume, sessionTotals, sessionUnit } from '@/lib/gym';
import {
  differsFromRoutine,
  lastDoneAt,
  toRoutineExercises,
  toSavedExercises,
  typedButNotDone,
  type GymDraft,
} from '@/lib/gym-draft';
import { findRecords, sessionTitle } from '@/lib/gym-history';
import { saveToOutbox, type LiveWorkout } from '@/lib/gym-store';
import { generateId } from '@/lib/local-db';
import { formatMinutes, workoutCalories } from '@/lib/workouts';

import { StatTile, SwitchRow, TileRow } from './common';
import { SessionInfoFields, type SessionInfo } from './session-info';

const MINUTE = 60 * 1000;
/** 마지막 세트 뒤로 이만큼 지났으면 끝내기를 잊은 것으로 본다. */
const FORGOTTEN_AFTER = 30 * MINUTE;

/** 끝내기를 누른 때까지의 시간(분). 한참 전에 끝난 운동이면 마지막 세트 5분 뒤까지로 어림잡는다. */
function guessMinutes(live: LiveWorkout): { minutes: number; forgotten: boolean } {
  const now = Date.now();
  const last = lastDoneAt(live.draft);
  const forgotten = last !== null && now - last > FORGOTTEN_AFTER;
  const end = forgotten ? last + 5 * MINUTE : now;
  const minutes = Math.round((end - live.startedAt) / MINUTE);
  return { minutes: Math.min(1440, Math.max(1, minutes)), forgotten };
}

/** 세트마다 고른 힘든 정도(RPE)의 평균이 높으면 "힘들게"로 시작한다. */
function guessIntensity(draft: GymDraft): SessionInfo['intensity'] {
  const values = draft.exercises.flatMap((entry) =>
    entry.sets.flatMap((set) => (set.done && set.rpe !== null ? [set.rpe] : [])),
  );
  const average = values.reduce((sum, value) => sum + value, 0) / (values.length || 1);
  return average >= 8.5 ? 'vigorous' : 'moderate';
}

/** 운동을 끝내고 저장하는 창 */
export function FinishSheet({
  live,
  onClose,
  onSaved,
}: {
  live: LiveWorkout;
  onClose: () => void;
  /** 저장이 끝났을 때. 하던 운동을 치우고 결과 화면을 연다 */
  onSaved: () => void;
}) {
  const { draft, startedAt } = live;
  const catalog = useGymCatalog();
  const { history } = useGymHistory();
  const { routines, isPending, error: routinesError } = useGymRoutines();
  const bodyWeight = useBodyWeight();
  const [guess] = useState(() => guessMinutes(live));
  const [info, setInfo] = useState<SessionInfo>(() => ({
    title: draft.title,
    minutes: guess.minutes,
    intensity: guessIntensity(draft),
    calories: '',
    memo: draft.memo,
  }));
  // ✓ 누르기를 깜빡했을 수 있어서 켜 둔다. 워밍업만 남았으면 건너뛴 것으로 보고 꺼 둔다.
  const [includeTyped, setIncludeTyped] = useState(() => typedButNotDone(draft, false) > 0);
  const [saveRoutine, setSaveRoutine] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leftover = typedButNotDone(draft);
  const exercises = toSavedExercises(draft, includeTyped && leftover > 0);
  const totals = sessionTotals(exercises);
  const records = exercises.flatMap((entry, index) =>
    findRecords(entry, index, history.bests.get(entry.exercise)),
  ).length;
  const titleHint = sessionTitle(exercises, catalog);
  const routine = routines.find((item) => item.id === draft.routineId) ?? null;
  // 인터넷이 없어 루틴 목록을 못 받았으면 루틴이 지워졌는지 알 수 없다. 연결을 그대로 두면 보낼 때 서버가 확인한다.
  const linkedRoutine = routine?.id ?? (isPending || routinesError ? draft.routineId : null);
  const routineExercises = toRoutineExercises(draft);
  const routineChanged =
    routine !== null && differsFromRoutine(routine.exercises, routineExercises);
  const values = {
    workout_date: toISODate(new Date(startedAt)),
    category: 'strength' as const,
    activity: 'gym',
    title: info.title.trim() || titleHint,
    intensity: info.intensity,
    duration_minutes: info.minutes,
    distance_km: null,
    sets: [],
    weight_kg: bodyWeight,
    calories: info.calories ? Number(info.calories) : null,
    memo: info.memo.trim() || null,
    exercises,
    started_at: new Date(startedAt).toISOString(),
    ended_at: new Date(startedAt + (info.minutes ?? 0) * MINUTE).toISOString(),
    routine_id: linkedRoutine,
  };

  async function submit() {
    if (exercises.length === 0) {
      setError('저장할 세트가 없어요. 세트를 끝낸 뒤 ✓ 를 눌러 주세요.');
      return;
    }
    setSaving(true);
    try {
      const routineId = routine?.id ?? generateId();
      await saveToOutbox([
        ...(saveRoutine
          ? [
              {
                kind: 'routine' as const,
                id: routineId,
                values: routine
                  ? {
                      name: routine.name,
                      folder: routine.folder,
                      weekdays: routine.weekdays,
                      memo: routine.memo,
                      sort: routine.sort,
                      exercises: routineExercises,
                    }
                  : {
                      name: values.title,
                      folder: null,
                      weekdays: [],
                      memo: null,
                      sort: routines.length,
                      exercises: routineExercises,
                    },
              },
            ]
          : []),
        {
          kind: 'workout' as const,
          id: draft.id,
          values: { ...values, routine_id: saveRoutine ? routineId : values.routine_id },
        },
      ]);
      onSaved();
    } catch (e) {
      setSaving(false);
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title="운동 끝내기"
      submitLabel="저장하기"
      onClose={onClose}
      onSubmit={submit}
      submitting={saving}
      error={error}>
      <TileRow>
        <StatTile label="시간" value={info.minutes === null ? '–' : formatMinutes(info.minutes)} />
        <StatTile label="세트" value={`${totals.sets}세트`} />
        <StatTile label="볼륨" value={formatVolume(totals.volume, sessionUnit(exercises))} />
        <StatTile label="새 최고 기록" value={`${records}개`} />
      </TileRow>
      {guess.forgotten ? (
        <ThemedText type="small" themeColor="textSecondary">
          마지막 세트를 끝낸 지 오래되어서, 그때까지의 시간으로 넣어 두었어요.
        </ThemedText>
      ) : null}
      {leftover > 0 ? (
        <SwitchRow
          label={`✓ 를 누르지 않은 ${leftover}세트도 저장`}
          description="무게와 횟수는 적었지만 완료하지 않은 세트예요."
          value={includeTyped}
          onChange={setIncludeTyped}
        />
      ) : null}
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
      {routine === null ? (
        <SwitchRow
          label="이 운동을 루틴으로도 저장"
          description="다음에 같은 종목과 세트로 바로 시작할 수 있어요."
          value={saveRoutine}
          onChange={setSaveRoutine}
        />
      ) : routineChanged ? (
        <SwitchRow
          label={`'${routine.name}' 루틴도 오늘 한 대로 바꾸기`}
          description="바꾼 종목·세트·무게를 루틴의 새 목표로 삼아요."
          value={saveRoutine}
          onChange={setSaveRoutine}
        />
      ) : null}
    </FormModal>
  );
}
