import { useQuery } from '@tanstack/react-query';

import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
import {
  dropFromOutbox,
  gymStore,
  saveToOutbox,
  useGymSlice,
  workoutsWithOutbox,
} from '@/lib/gym-store';
import {
  localDeleteBodyProfile,
  localDeleteWorkout,
  localGetBodyProfile,
  localListWorkouts,
  localSaveBodyProfile,
  localSaveWorkout,
  type LocalBodyProfileValues,
  type LocalWorkoutValues,
} from '@/lib/local-db';
import { check, useInvalidatingMutation } from '@/lib/query';
import { deleteRoutes } from '@/lib/run-routes';
import { supabase } from '@/lib/supabase';
import type { BodyProfile, Workout } from '@/lib/workouts';

/**
 * 운동 기록과 신체 정보 읽기·저장.
 * 로그인했으면 서버(Supabase), 오프라인 모드면 기기 안에 저장한다.
 */

export type WorkoutValues = LocalWorkoutValues;
export type BodyProfileValues = LocalBodyProfileValues;

const KEY = ['workouts'];
/** 근력 기록은 헬스 화면(hooks/use-gym.ts), 러닝은 러닝 화면(hooks/use-runs.ts)에서도 보여 주므로 함께 새로 고친다. */
const ALSO = [['gym-history'], ['runs']];
const PROFILE_KEY = ['body-profile'];

/** from ~ to 날짜의 운동 기록. 먼저 적은 것이 먼저 온다. 아직 서버로 못 보낸 헬스 기록도 들어 있다. */
export function useWorkouts(from: string, to: string) {
  const { userId } = useAuth();
  const outbox = useGymSlice('outbox');
  return useQuery({
    queryKey: [...KEY, userId, from, to],
    enabled: userId !== null,
    queryFn: async (): Promise<Workout[]> => {
      if (isDevMode()) return localListWorkouts(from, to);
      const { data, error } = await supabase
        .from('workouts')
        .select('*')
        .eq('user_id', requireUserId())
        .gte('workout_date', from)
        .lte('workout_date', to)
        .order('created_at');
      check(error);
      return data ?? [];
    },
    select: (rows) =>
      userId === null || !outbox.some((item) => item.kind === 'workout')
        ? rows
        : workoutsWithOutbox(rows, outbox, userId)
            .filter((row) => row.workout_date >= from && row.workout_date <= to)
            .sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
  });
}

/** 운동 기록을 추가하거나(id 없음) 고친다(id 있음). */
export function useSaveWorkout() {
  return useInvalidatingMutation(
    KEY,
    async ({ id, values }: { id?: string; values: WorkoutValues }) => {
      const uid = requireUserId();
      // 아직 서버로 못 보낸 기록이면 서버에는 고칠 것이 없다. 기다리는 것을 고쳐서 함께 보낸다.
      const waiting = gymStore().outbox.find((item) => item.kind === 'workout' && item.id === id);
      if (waiting?.kind === 'workout') {
        await saveToOutbox([
          { kind: 'workout', id: waiting.id, values: { ...waiting.values, ...values } },
        ]);
        return;
      }
      if (isDevMode()) {
        await localSaveWorkout(id, values);
        return;
      }
      const { error } = id
        ? await supabase.from('workouts').update(values).eq('id', id).eq('user_id', uid)
        : await supabase.from('workouts').insert(values);
      check(error);
    },
    ALSO,
  );
}

export function useDeleteWorkout() {
  return useInvalidatingMutation(
    KEY,
    async (id: string) => {
      const uid = requireUserId();
      // 아직 서버로 못 보낸 헬스 기록이면 보내기 목록에서도 지운다.
      await dropFromOutbox(id);
      await deleteRoutes([id]);
      if (isDevMode()) {
        await localDeleteWorkout(id);
        return;
      }
      const { error } = await supabase.from('workouts').delete().eq('id', id).eq('user_id', uid);
      check(error);
    },
    ALSO,
  );
}

/** 내 신체 정보. 아직 적지 않았으면 null */
export function useBodyProfile() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...PROFILE_KEY, userId],
    enabled: userId !== null,
    queryFn: async (): Promise<BodyProfile | null> => {
      if (isDevMode()) return localGetBodyProfile();
      const { data, error } = await supabase
        .from('body_profiles')
        .select('*')
        .eq('user_id', requireUserId())
        .maybeSingle();
      check(error);
      return data;
    },
  });
}

export function useSaveBodyProfile() {
  return useInvalidatingMutation(PROFILE_KEY, async (values: BodyProfileValues) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localSaveBodyProfile(values);
      return;
    }
    const { error } = await supabase
      .from('body_profiles')
      .upsert(
        { user_id: uid, ...values, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      );
    check(error);
  });
}

export function useDeleteBodyProfile() {
  return useInvalidatingMutation(PROFILE_KEY, async (_: void) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteBodyProfile();
      return;
    }
    const { error } = await supabase.from('body_profiles').delete().eq('user_id', uid);
    check(error);
  });
}
