import { useGymPrefs, type GymRoutine } from '@/hooks/use-gym';
import { confirm } from '@/lib/format';
import type { GymExercise } from '@/lib/gym';
import { draftFromSaved, type GymDraft } from '@/lib/gym-draft';
import { gymStore, startLive, useGymSlice } from '@/lib/gym-store';

import { openLiveSession } from './open-live';

/** 운동을 시작하는 세 가지 방법: 빈 운동, 루틴, 지난 운동 다시 하기 */
export function useStartWorkout() {
  const prefs = useGymPrefs();
  const userId = useGymSlice('userId');

  async function start(draft: Omit<GymDraft, 'id'>) {
    if (
      gymStore().live &&
      !(await confirm({
        title: '이미 하고 있는 운동이 있어요',
        message: '새로 시작하면 하고 있던 운동은 저장되지 않고 사라져요.',
        confirmLabel: '버리고 새로 시작',
        cancelLabel: '취소',
      }))
    ) {
      return;
    }
    startLive(draft);
    openLiveSession();
  }

  return {
    /** 기기에 저장된 것을 다 읽어서 시작할 수 있는지. 읽기 전에 시작하면 하던 운동을 덮어쓸 수 있다 */
    ready: userId !== null,
    blank: () => void start({ title: '', memo: '', routineId: null, exercises: [] }),
    routine: (routine: GymRoutine) =>
      void start({
        title: routine.name,
        memo: '',
        routineId: routine.id,
        exercises: draftFromSaved(routine.exercises, prefs, 'goal'),
      }),
    repeat: (title: string, exercises: readonly GymExercise[]) =>
      void start({
        title,
        memo: '',
        routineId: null,
        exercises: draftFromSaved(exercises, prefs, 'goal'),
      }),
  };
}
