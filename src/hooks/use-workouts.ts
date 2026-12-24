import { useQuery } from '@tanstack/react-query';

import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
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
import { supabase } from '@/lib/supabase';
import type { BodyProfile, Workout } from '@/lib/workouts';

/**
 * 운동 기록과 신체 정보 읽기·저장.
 * 로그인했으면 서버(Supabase), 오프라인 모드면 기기 안에 저장한다.
 */

export type WorkoutValues = LocalWorkoutValues;
export type BodyProfileValues = LocalBodyProfileValues;

const KEY = ['workouts'];
const PROFILE_KEY = ['body-profile'];

/** from ~ to 날짜의 운동 기록. 먼저 적은 것이 먼저 온다. */
export function useWorkouts(from: string, to: string) {
  const { userId } = useAuth();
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
  });
}

/** 운동 기록을 추가하거나(id 없음) 고친다(id 있음). */
export function useSaveWorkout() {
  return useInvalidatingMutation(
    KEY,
    async ({ id, values }: { id?: string; values: WorkoutValues }) => {
      const uid = requireUserId();
      if (isDevMode()) {
        await localSaveWorkout(id, values);
        return;
      }
      const { error } = id
        ? await supabase.from('workouts').update(values).eq('id', id).eq('user_id', uid)
        : await supabase.from('workouts').insert(values);
      check(error);
    },
  );
}

export function useDeleteWorkout() {
  return useInvalidatingMutation(KEY, async (id: string) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteWorkout(id);
      return;
    }
    const { error } = await supabase.from('workouts').delete().eq('id', id).eq('user_id', uid);
    check(error);
  });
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
