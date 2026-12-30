import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
import { useGymSlice, workoutsWithOutbox } from '@/lib/gym-store';
import { localListWorkouts } from '@/lib/local-db';
import { check } from '@/lib/query';
import { buildRunHistory, RUNNING, type RunHistory } from '@/lib/running';
import { supabase } from '@/lib/supabase';
import type { Workout } from '@/lib/workouts';

/** 지금까지의 러닝 기록 전부. 저장은 hooks/use-workouts.ts 가 맡는다. */

const KEY = ['runs'];
const PAGE = 1000;

export type RunData = {
  history: RunHistory;
  /** 러닝 id → 저장된 기록 그대로 */
  rows: ReadonlyMap<string, Workout>;
};

const EMPTY: RunData = { history: buildRunHistory([]), rows: new Map() };

const toRunData = (rows: Workout[]): RunData => ({
  history: buildRunHistory(rows),
  rows: new Map(rows.map((row) => [row.id, row])),
});

async function fetchRuns(): Promise<Workout[]> {
  if (isDevMode()) {
    const rows = await localListWorkouts('0000-01-01', '9999-12-31');
    return rows.filter((row) => row.activity === RUNNING);
  }
  const userId = requireUserId();
  const rows: Workout[] = [];
  // 서버는 한 번에 1,000줄까지만 주므로 나눠서 받는다.
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('workouts')
      .select('*')
      .eq('user_id', userId)
      .eq('activity', RUNNING)
      .order('workout_date', { ascending: false })
      .order('id')
      .range(from, from + PAGE - 1);
    check(error);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export function useRuns() {
  const { userId } = useAuth();
  const outbox = useGymSlice('outbox');
  const query = useQuery({
    queryKey: [...KEY, userId],
    enabled: userId !== null,
    queryFn: fetchRuns,
  });
  // 방금 잰 러닝은 서버로 보내기 전에도 바로 보여 준다.
  const rows = query.data;
  const data = useMemo(() => {
    const waiting = outbox.some((item) => item.kind === 'workout');
    if (!userId || (!rows && !waiting)) return EMPTY;
    return toRunData(
      waiting
        ? workoutsWithOutbox(rows ?? [], outbox, userId).filter((row) => row.activity === RUNNING)
        : (rows ?? []),
    );
  }, [rows, outbox, userId]);
  return {
    ...data,
    isPending: query.isPending,
    error: query.error,
    refetch: query.refetch,
  };
}
