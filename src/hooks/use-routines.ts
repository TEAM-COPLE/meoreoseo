import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
import { addDays, todayISO } from '@/lib/dates';
import {
  localDeleteRoutine,
  localListRoutineLogs,
  localListRoutines,
  localSaveRoutines,
  localSetRoutineLogDone,
  type LocalRoutineValues,
} from '@/lib/local-db';
import { check, queryClient } from '@/lib/query';
import { sortRoutines, type Routine } from '@/lib/routines';
import { supabase } from '@/lib/supabase';

/**
 * 하루 루틴 데이터 읽기·저장.
 * 서버(Supabase)에 저장하므로 웹과 휴대폰에서 같은 루틴이 보인다.
 */

export type { Routine } from '@/lib/routines';

/** 루틴을 저장할 때 넣는 값 */
export type RoutineValues = LocalRoutineValues;

const KEY = ['routines'];
const LOGS_KEY = ['routine-logs'];

/** 완료 기록을 며칠 전까지 불러올지 */
const HISTORY_DAYS = 60;

/** 내 루틴 전체. 시각 순서로 정렬해서 돌려준다. */
export function useRoutines(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<Routine[]> => {
      if (isDevMode()) return sortRoutines(await localListRoutines());
      const uid = requireUserId();
      const { data, error } = await supabase
        .from('routines')
        .select('*')
        .eq('user_id', uid)
        .order('time_of_day')
        .order('created_at');
      check(error);
      return sortRoutines(data ?? []);
    },
  });
}

/**
 * 루틴별로 "완료한 날짜 모음"을 돌려준다.
 * 예: logs.get(routineId)?.has('2026-11-21')
 */
export function useRoutineLogs(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...LOGS_KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      const sinceDate = addDays(todayISO(), -HISTORY_DAYS);
      const rows = isDevMode()
        ? await localListRoutineLogs(sinceDate)
        : await (async () => {
            const uid = requireUserId();
            const { data, error } = await supabase
              .from('routine_logs')
              .select('routine_id, log_date')
              .eq('user_id', uid)
              .gte('log_date', sinceDate);
            check(error);
            return data ?? [];
          })();

      const byRoutine = new Map<string, Set<string>>();
      for (const log of rows) {
        const dates = byRoutine.get(log.routine_id) ?? new Set<string>();
        dates.add(log.log_date);
        byRoutine.set(log.routine_id, dates);
      }
      return byRoutine;
    },
  });
}

/** 루틴 여러 개를 한꺼번에 추가하거나 고친다. id 가 있으면 고치고, 없으면 새로 만든다. */
async function saveRoutines(items: { id?: string; values: RoutineValues }[]): Promise<void> {
  const uid = requireUserId();
  if (isDevMode()) {
    await localSaveRoutines(items);
    return;
  }
  const inserts = items.filter((item) => !item.id).map((item) => item.values);
  if (inserts.length > 0) {
    const { error } = await supabase.from('routines').insert(inserts);
    check(error);
  }
  const updates = items.filter(
    (item): item is { id: string; values: RoutineValues } => Boolean(item.id),
  );
  if (updates.length > 0) {
    const results = await Promise.all(
      updates.map((item) =>
        supabase.from('routines').update(item.values).eq('id', item.id).eq('user_id', uid),
      ),
    );
    for (const res of results) check(res.error);
  }
}

/** 루틴 하나를 추가하거나 고친다. */
export function useSaveRoutine() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    mutationFn: ({ id, values }: { id?: string; values: RoutineValues }) =>
      saveRoutines([{ id, values }]),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** 예시 루틴처럼 여러 개를 한 번에 추가한다. */
export function useAddRoutines() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    mutationFn: (list: RoutineValues[]) => saveRoutines(list.map((values) => ({ values }))),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

/** 루틴을 지운다. 그 루틴의 완료 기록도 함께 지워진다. */
export function useDeleteRoutine() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    mutationFn: async (id: string) => {
      const uid = requireUserId();
      if (isDevMode()) {
        await localDeleteRoutine(id);
        return;
      }
      const { error } = await supabase.from('routines').delete().eq('id', id).eq('user_id', uid);
      check(error);
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: KEY });
      client.invalidateQueries({ queryKey: LOGS_KEY });
    },
  });
}

type ToggleVars = { routineId: string; date: string; done: boolean };

/**
 * 위젯 등 컴포넌트 밖에서 루틴 완료 표시를 바로 토글한다.
 */
export async function toggleRoutineLogDirect({ routineId, date, done }: ToggleVars): Promise<void> {
  const uid = requireUserId();
  const target = !done;
  const cacheKey = [...LOGS_KEY, uid];

  queryClient.setQueryData<Map<string, Set<string>>>(cacheKey, (old) => {
    if (!old) return old;
    const next = new Map(old);
    const dates = new Set(next.get(routineId) ?? []);
    if (target) dates.add(date);
    else dates.delete(date);
    next.set(routineId, dates);
    return next;
  });

  try {
    if (isDevMode()) {
      await localSetRoutineLogDone(routineId, date, target);
      return;
    }
    if (target) {
      const { error } = await supabase
        .from('routine_logs')
        .upsert(
          { routine_id: routineId, log_date: date },
          { onConflict: 'routine_id,log_date', ignoreDuplicates: true },
        );
      check(error);
    } else {
      const { error } = await supabase
        .from('routine_logs')
        .delete()
        .eq('routine_id', routineId)
        .eq('log_date', date)
        .eq('user_id', uid);
      check(error);
    }
  } catch (err) {
    queryClient.setQueryData<Map<string, Set<string>>>(cacheKey, (old) => {
      if (!old) return old;
      const next = new Map(old);
      const dates = new Set(next.get(routineId) ?? []);
      if (done) dates.add(date);
      else dates.delete(date);
      next.set(routineId, dates);
      return next;
    });
    throw err;
  }
}

/** 그날의 루틴을 완료로 표시한다. 알림의 "완료" 버튼이 쓴다. 이미 완료했으면 그대로 둔다. */
export function completeRoutineOn(routineId: string, date: string): Promise<void> {
  return toggleRoutineLogDirect({ routineId, date, done: false });
}

const routineToggleChains = new Map<string, Promise<void>>();

/**
 * 어떤 날의 루틴 완료 표시를 켜거나 끈다. `done` 은 "지금 완료 상태인지"다(누르면 반대로 바뀐다).
 * 같은 항목 연타 시 DB 요청이 역순으로 도착하지 않도록 직렬화하고, 진행 중인 refetch 를 취소한다.
 */
export function useToggleRoutineLog() {
  const client = useQueryClient();
  const { userId } = useAuth();
  const cacheKey = [...LOGS_KEY, userId];

  function setCached(routineId: string, date: string, done: boolean) {
    client.setQueryData<Map<string, Set<string>>>(cacheKey, (old) => {
      if (!old) return old;
      const next = new Map(old);
      const dates = new Set(next.get(routineId) ?? []);
      if (done) dates.add(date);
      else dates.delete(date);
      next.set(routineId, dates);
      return next;
    });
  }

  return useMutation({
    mutationKey: LOGS_KEY,
    mutationFn: ({ routineId, date, done }: ToggleVars) => {
      const key = `${userId ?? 'guest'}:${routineId}:${date}`;
      const prev = routineToggleChains.get(key) ?? Promise.resolve();
      const next = prev
        .catch(() => {})
        .then(async () => {
          const uid = requireUserId();
          const target = !done;
          if (isDevMode()) {
            await localSetRoutineLogDone(routineId, date, target);
            return;
          }
          if (target) {
            const { error } = await supabase
              .from('routine_logs')
              .upsert(
                { routine_id: routineId, log_date: date },
                { onConflict: 'routine_id,log_date', ignoreDuplicates: true },
              );
            check(error);
          } else {
            const { error } = await supabase
              .from('routine_logs')
              .delete()
              .eq('routine_id', routineId)
              .eq('log_date', date)
              .eq('user_id', uid);
            check(error);
          }
        })
        .finally(() => {
          if (routineToggleChains.get(key) === next) {
            routineToggleChains.delete(key);
          }
        });
      routineToggleChains.set(key, next);
      return next;
    },
    onMutate: async ({ routineId, date, done }: ToggleVars) => {
      await client.cancelQueries({ queryKey: cacheKey });
      setCached(routineId, date, !done);
    },
    onError: (_error, { routineId, date, done }) => {
      const key = `${userId ?? 'guest'}:${routineId}:${date}`;
      if (!routineToggleChains.has(key)) {
        setCached(routineId, date, done);
      }
    },
  });
}
