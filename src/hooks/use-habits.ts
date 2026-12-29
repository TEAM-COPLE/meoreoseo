import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { activeUserId, isDevMode, requireUserId, useAuth } from "@/lib/auth";
import type { Tables } from "@/lib/database.types";
import { addDays, todayISO } from "@/lib/dates";
import {
  localDeleteHabit,
  localDeleteHabits,
  localListHabitLogs,
  localListHabits,
  localSaveHabit,
  localSetHabitLogDone,
} from "@/lib/local-db";
import { check, queryClient, useInvalidatingMutation } from "@/lib/query";
import { supabase } from "@/lib/supabase";

export type Habit = Tables<"habits">;

const KEY = ["habits"];
const LOGS_KEY = ["habit-logs"];
const TOGGLE_DEBOUNCE_MS = 550;

/** 연속 기록을 계산하려고 불러오는 기간(일). */
const HISTORY_DAYS = 400;

export function useHabits(enabled = true) {
  const { userId } = useAuth();

  return useQuery({
    queryKey: [...KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      if (isDevMode()) return localListHabits();
      const uid = requireUserId();
      const { data, error } = await supabase
        .from("habits")
        .select("*")
        .eq("user_id", uid)
        .eq("archived", false)
        .order("created_at");
      check(error);
      return data ?? [];
    },
  });
}

/**
 * 습관별로 "실천한 날짜 모음"을 돌려준다.
 * 예: logs.get(habitId)?.has('2026-11-15')
 */
export function useHabitLogs(enabled = true) {
  const { userId } = useAuth();

  return useQuery({
    queryKey: [...LOGS_KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      const sinceDate = addDays(todayISO(), -HISTORY_DAYS);
      const rows = isDevMode()
        ? await localListHabitLogs(sinceDate)
        : await (async () => {
            const uid = requireUserId();
            const { data, error } = await supabase
              .from("habit_logs")
              .select("habit_id, log_date")
              .eq("user_id", uid)
              .gte("log_date", sinceDate);
            check(error);
            return data ?? [];
          })();

      const byHabit = new Map<string, Set<string>>();
      for (const log of rows) {
        const dates = byHabit.get(log.habit_id) ?? new Set<string>();
        dates.add(log.log_date);
        byHabit.set(log.habit_id, dates);
      }
      // 아직 서버에 반영 대기 중인 낙관적 토글이 백그라운드 refetch 에 덮이지 않도록 덧씌운다.
      const prefix = `${userId}:`;
      for (const [key, desiredDone] of optimisticHabitDoneMap.entries()) {
        if (!key.startsWith(prefix)) continue;
        const rest = key.slice(prefix.length);
        const sep = rest.lastIndexOf(":");
        if (sep <= 0) continue;
        const habitId = rest.slice(0, sep);
        const date = rest.slice(sep + 1);
        const dates = byHabit.get(habitId) ?? new Set<string>();
        if (desiredDone) dates.add(date);
        else dates.delete(date);
        byHabit.set(habitId, dates);
      }
      return byHabit;
    },
  });
}

/** 오늘(오늘을 아직 안 했다면 어제)부터 거꾸로 며칠 연속으로 실천했는지 센다. */
export function streakOf(
  dates: ReadonlySet<string> | undefined,
  today = todayISO(),
): number {
  if (!dates || dates.size === 0) return 0;

  let day = dates.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (dates.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export function useSaveHabit() {
  return useInvalidatingMutation(
    KEY,
    async ({ id, name }: { id?: string; name: string }) => {
      const uid = requireUserId();
      if (isDevMode()) {
        await localSaveHabit(id, name);
        return;
      }
      const { error } = id
        ? await supabase
            .from("habits")
            .update({ name })
            .eq("id", id)
            .eq("user_id", uid)
        : await supabase.from("habits").insert({ name });
      check(error);
    },
  );
}

/** 습관을 지운다. 그 습관의 실천 기록도 함께 지워진다. */
export function useDeleteHabit() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    mutationFn: async (id: string) => {
      cancelPendingHabitToggles([id]);
      const uid = requireUserId();
      if (isDevMode()) {
        await localDeleteHabit(id);
        return;
      }
      const { error } = await supabase
        .from("habits")
        .delete()
        .eq("id", id)
        .eq("user_id", uid);
      check(error);
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: KEY });
      client.invalidateQueries({ queryKey: LOGS_KEY });
    },
  });
}

/** 고른 습관 여러 개를 한꺼번에 지운다. 실천 기록도 함께 지워진다. */
export function useDeleteHabits() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: KEY,
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return;
      cancelPendingHabitToggles(ids);
      const uid = requireUserId();
      if (isDevMode()) {
        await localDeleteHabits(ids);
        return;
      }
      const { error } = await supabase
        .from("habits")
        .delete()
        .in("id", ids)
        .eq("user_id", uid);
      check(error);
    },
    onSuccess: () => {
      client.invalidateQueries({ queryKey: KEY });
      client.invalidateQueries({ queryKey: LOGS_KEY });
    },
  });
}

type PendingHabitToggle = {
  scope: string;
  habitId: string;
  date: string;
  confirmedDone: boolean;
  desiredDone: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  waiters: { resolve: () => void; reject: (err: unknown) => void }[];
  onRollback?: (confirmedDone: boolean) => void;
};

const pendingHabitToggles = new Map<string, PendingHabitToggle>();
const habitChains = new Map<string, Promise<void>>();
const confirmedHabitDoneMap = new Map<string, boolean>();
const optimisticHabitDoneMap = new Map<string, boolean>();

function currentScope(): string | null {
  return activeUserId();
}

function updateHabitLogsCache(
  scope: string,
  habitId: string,
  date: string,
  targetDone: boolean,
): void {
  const key = [...LOGS_KEY, scope];
  if (queryClient.getQueryData<Map<string, Set<string>>>(key) === undefined)
    return;
  queryClient.setQueryData<Map<string, Set<string>>>(key, (old) => {
    if (!old) return old;
    const nextMap = new Map(old);
    const nextSet = new Set(nextMap.get(habitId) ?? []);
    if (targetDone) nextSet.add(date);
    else nextSet.delete(date);
    nextMap.set(habitId, nextSet);
    return nextMap;
  });
}

async function commitHabitLogDone(
  habitId: string,
  date: string,
  targetDone: boolean,
): Promise<void> {
  const uid = requireUserId();
  if (isDevMode()) {
    await localSetHabitLogDone(habitId, date, targetDone);
    return;
  }
  if (targetDone) {
    const { error } = await supabase
      .from("habit_logs")
      .upsert(
        { habit_id: habitId, log_date: date },
        { onConflict: "habit_id,log_date", ignoreDuplicates: true },
      );
    check(error);
  } else {
    const { error } = await supabase
      .from("habit_logs")
      .delete()
      .eq("habit_id", habitId)
      .eq("log_date", date)
      .eq("user_id", uid);
    check(error);
  }
}

function flushHabitEntry(key: string): Promise<void> {
  const entry = pendingHabitToggles.get(key);
  if (!entry) return habitChains.get(key) ?? Promise.resolve();
  pendingHabitToggles.delete(key);
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }

  const prevChain = habitChains.get(key) ?? Promise.resolve();
  const nextChain = prevChain
    .catch(() => {})
    .then(async () => {
      if (currentScope() !== entry.scope) {
        for (const waiter of entry.waiters) waiter.resolve();
        return;
      }
      const confirmed = confirmedHabitDoneMap.get(key) ?? entry.confirmedDone;
      if (entry.desiredDone === confirmed) {
        for (const waiter of entry.waiters) waiter.resolve();
        return;
      }
      try {
        await commitHabitLogDone(entry.habitId, entry.date, entry.desiredDone);
        confirmedHabitDoneMap.set(key, entry.desiredDone);
        if (!pendingHabitToggles.has(key)) {
          optimisticHabitDoneMap.set(key, entry.desiredDone);
        }
        for (const waiter of entry.waiters) waiter.resolve();
      } catch (err) {
        if (!pendingHabitToggles.has(key)) {
          optimisticHabitDoneMap.set(key, confirmed);
          updateHabitLogsCache(
            entry.scope,
            entry.habitId,
            entry.date,
            confirmed,
          );
          entry.onRollback?.(confirmed);
        }
        for (const waiter of entry.waiters) waiter.reject(err);
      }
    })
    .finally(() => {
      if (habitChains.get(key) === nextChain && !pendingHabitToggles.has(key)) {
        habitChains.delete(key);
        confirmedHabitDoneMap.delete(key);
        optimisticHabitDoneMap.delete(key);
      }
    });

  habitChains.set(key, nextChain);
  return nextChain;
}

/**
 * 어떤 날의 실천 표시를 켜거나 끈다. 앱 화면과 홈 화면 위젯이 함께 쓴다.
 * 짧은 시간에 여러 번 켜고 끄면 마지막 상태만 DB에 반영하고, 원래 상태로 돌아오면 DB 요청을 건너뛴다.
 */
export function toggleHabitLogCoalesced(
  { habitId, date, done }: { habitId: string; date: string; done: boolean },
  options?: { delayMs?: number; onRollback?: (confirmedDone: boolean) => void },
): Promise<void> {
  const scope = currentScope();
  if (!scope) return Promise.reject(new Error("로그인이 필요합니다."));
  const key = `${scope}:${habitId}:${date}`;
  const delayMs = options?.delayMs ?? TOGGLE_DEBOUNCE_MS;

  const existing = pendingHabitToggles.get(key);
  let nextDone: boolean;

  if (existing) {
    if (existing.timer) clearTimeout(existing.timer);
    for (const waiter of existing.waiters.splice(0)) {
      waiter.resolve();
    }
    nextDone = !existing.desiredDone;
    existing.desiredDone = nextDone;
    if (options?.onRollback) existing.onRollback = options.onRollback;
  } else {
    const cachedSet = queryClient
      .getQueryData<Map<string, Set<string>>>([...LOGS_KEY, scope])
      ?.get(habitId);
    const currentDone =
      optimisticHabitDoneMap.get(key) ??
      (cachedSet ? cachedSet.has(date) : done);
    const confirmed = confirmedHabitDoneMap.get(key) ?? currentDone;
    confirmedHabitDoneMap.set(key, confirmed);
    nextDone = !currentDone;
    pendingHabitToggles.set(key, {
      scope,
      habitId,
      date,
      confirmedDone: confirmed,
      desiredDone: nextDone,
      timer: null,
      waiters: [],
      onRollback: options?.onRollback,
    });
  }

  optimisticHabitDoneMap.set(key, nextDone);
  updateHabitLogsCache(scope, habitId, date, nextDone);

  const entry = pendingHabitToggles.get(key)!;
  return new Promise<void>((resolve, reject) => {
    entry.waiters.push({ resolve, reject });
    entry.timer = setTimeout(() => {
      flushHabitEntry(key).catch(() => {});
    }, delayMs);
  });
}

/** 삭제·초기화 직전에 대기 중인 습관 실천 토글을 취소해 외래 키 오류와 유령 기록을 막는다. */
export function cancelPendingHabitToggles(habitIds?: readonly string[]): void {
  const idSet = habitIds ? new Set(habitIds) : null;
  for (const [key, entry] of pendingHabitToggles) {
    if (idSet && !idSet.has(entry.habitId)) continue;
    if (entry.timer) clearTimeout(entry.timer);
    pendingHabitToggles.delete(key);
    for (const waiter of entry.waiters) waiter.resolve();
  }
  if (!idSet) {
    confirmedHabitDoneMap.clear();
    optimisticHabitDoneMap.clear();
    return;
  }
  for (const map of [confirmedHabitDoneMap, optimisticHabitDoneMap]) {
    for (const key of map.keys()) {
      const firstColon = key.indexOf(":");
      const lastColon = key.lastIndexOf(":");
      if (
        firstColon > 0 &&
        lastColon > firstColon &&
        idSet.has(key.slice(firstColon + 1, lastColon))
      ) {
        map.delete(key);
      }
    }
  }
}

/** 대기 중인 모든 습관 실천 토글을 즉시 DB에 반영한다. */
export async function flushPendingHabitLogToggles(): Promise<void> {
  const keys = [...pendingHabitToggles.keys()];
  if (keys.length === 0 && habitChains.size === 0) return;
  await Promise.allSettled([
    ...keys.map((key) => flushHabitEntry(key)),
    ...habitChains.values(),
  ]);
}

/** 그날의 습관을 실천한 것으로 표시한다. 알림의 "완료" 버튼이 쓴다. 이미 표시했으면 그대로 둔다. */
export async function completeHabitOn(
  habitId: string,
  date: string,
): Promise<void> {
  const uid = requireUserId();
  // 화면에서 방금 누른 것이 아직 저장되지 않았으면 먼저 저장한다.
  await flushPendingHabitLogToggles();
  await commitHabitLogDone(habitId, date, true);
  updateHabitLogsCache(uid, habitId, date, true);
}

/** 어떤 날의 실천 표시를 켜거나 끈다. */
export function useToggleHabitLog() {
  return useMutation({
    mutationKey: LOGS_KEY,
    mutationFn: (vars: { habitId: string; date: string; done: boolean }) =>
      toggleHabitLogCoalesced(vars),
  });
}
