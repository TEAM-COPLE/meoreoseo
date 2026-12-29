import { useMutation, useQuery } from '@tanstack/react-query';

import { activeUserId, isDevMode, requireUserId, useAuth } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { todayISO } from '@/lib/dates';
import {
  localDeletePendingNextTodos,
  localDeleteTodo,
  localDeleteTodos,
  localFindPendingNextTodo,
  localInsertRepeatedTodo,
  localListTodos,
  localSaveTodo,
  localUpdateTodoDone,
} from '@/lib/local-db';
import { check, queryClient, useInvalidatingMutation } from '@/lib/query';
import { isRepeat, isWaitingRepeat, nextTodoDate, nextTodoStart } from '@/lib/repeat';
import { supabase } from '@/lib/supabase';

export type Todo = Tables<'todos'>;

export type TodoInput = {
  /** 있으면 수정, 없으면 새로 추가 */
  id?: string;
  title: string;
  notes: string | null;
  due_date: string | null;
  /** 시작일 (없으면 null). 마감일이 있으면 마감일보다 늦을 수 없다. */
  start_date: string | null;
  priority: number;
  /** 반복 방법 (반복 안 하면 null). 반복하려면 마감일이 있어야 한다. */
  repeat: string | null;
  /** 반복의 기준 날짜. 반복을 새로 정하거나 마감일을 바꾸면 마감일과 같게 한다. */
  repeat_start: string | null;
  /** 붙인 태그의 id (없으면 null) */
  tag_id: string | null;
};

const KEY = ['todos'];
const TOGGLE_DEBOUNCE_MS = 550;

function currentScope(): string | null {
  return activeUserId();
}

function sortTodos(items: Todo[]): Todo[] {
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.due_date !== b.due_date) {
      if (a.due_date === null) return 1;
      if (b.due_date === null) return -1;
      return a.due_date < b.due_date ? -1 : 1;
    }
    if (b.created_at === a.created_at) return 0;
    return b.created_at < a.created_at ? -1 : 1;
  });
}

function updateTodosCache(scope: string, updater: (items: Todo[]) => Todo[]): void {
  const key = [...KEY, scope];
  if (queryClient.getQueryData<Todo[]>(key) === undefined) return;
  queryClient.setQueryData<Todo[]>(key, (old) => (old ? sortTodos(updater(old)) : old));
}

/** 내 할 일 전체. 진행 중인 것이 먼저, 마감일이 빠른 것이 먼저 온다. */
export function useTodos(enabled = true) {
  const { userId } = useAuth();

  return useQuery({
    queryKey: [...KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      const rows = isDevMode()
        ? await localListTodos()
        : await (async () => {
            const uid = requireUserId();
            const { data, error } = await supabase
              .from('todos')
              .select('*')
              .eq('user_id', uid)
              .order('done')
              .order('due_date', { ascending: true, nullsFirst: false })
              .order('created_at', { ascending: false });
            check(error);
            return data ?? [];
          })();
      if (!userId) return rows;
      // 서버 재요청 중 방금 누른 낙관적 완료/취소 상태가 덮어씌워지지 않도록 유지한다.
      return sortTodos(
        rows.map((row) => optimisticTodoMap.get(`${userId}:${row.id}`) ?? row),
      );
    },
  });
}

export function useSaveTodo() {
  return useInvalidatingMutation(KEY, async ({ id, ...values }: TodoInput) => {
    const uid = requireUserId();
    if (values.repeat && !values.due_date) throw new Error('반복하려면 마감일을 정해 주세요.');
    if (values.start_date && values.due_date && values.start_date > values.due_date) {
      throw new Error('시작일은 마감일보다 늦을 수 없어요.');
    }
    const row = {
      ...values,
      repeat: isRepeat(values.repeat) ? values.repeat : null,
      repeat_start: values.repeat ? (values.repeat_start ?? values.due_date) : null,
    };
    if (isDevMode()) {
      await localSaveTodo(id, row);
      return;
    }
    const { error } = id
      ? await supabase.from('todos').update(row).eq('id', id).eq('user_id', uid)
      : await supabase.from('todos').insert(row);
    check(error);
  });
}

type TodoToggleResult = {
  todo: Todo;
  createdNext: Todo | null;
  deletedNextIds: string[];
};

type PendingTodoToggle = {
  scope: string;
  todoId: string;
  confirmedTodo: Todo;
  desiredDone: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  waiters: { resolve: () => void; reject: (err: unknown) => void }[];
  onRollback?: (confirmed: Todo) => void;
  onCommitted?: (result: TodoToggleResult) => void;
};

const pendingTodoToggles = new Map<string, PendingTodoToggle>();
const todoChains = new Map<string, Promise<void>>();
const confirmedTodoMap = new Map<string, Todo>();
const optimisticTodoMap = new Map<string, Todo>();

async function commitTodoDone(
  todo: Todo,
  done: boolean,
  scope: string,
): Promise<TodoToggleResult> {
  const uid = requireUserId();
  const doneAt = done ? new Date().toISOString() : null;
  if (isDevMode()) {
    await localUpdateTodoDone(todo.id, done, doneAt);
  } else {
    const { error } = await supabase
      .from('todos')
      .update({ done, done_at: doneAt })
      .eq('id', todo.id)
      .eq('user_id', uid);
    check(error);
  }

  const updated: Todo = { ...todo, done, done_at: doneAt };
  let createdNext: Todo | null = null;
  let deletedNextIds: string[] = [];

  if (done && isRepeat(todo.repeat) && todo.due_date) {
    // 여러 번 눌러도 다음 할 일이 두 개 생기지 않게 먼저 확인한다.
    const hasExisting = isDevMode()
      ? (await localFindPendingNextTodo(todo.id)) !== null
      : await (async () => {
          const existing = await supabase
            .from('todos')
            .select('id')
            .eq('user_id', uid)
            .eq('previous_id', todo.id)
            .eq('done', false)
            .limit(1);
          check(existing.error);
          return (existing.data ?? []).length > 0;
        })();

    if (!hasExisting) {
      const anchor = todo.repeat_start ?? todo.due_date;
      const nextDue = nextTodoDate(anchor, todo.repeat, todo.due_date, todayISO());
      const nextPayload = {
        title: todo.title,
        notes: todo.notes,
        priority: todo.priority,
        due_date: nextDue,
        // 시작일이 있으면 "시작일 ~ 마감일" 길이를 그대로 옮긴다.
        start_date: nextTodoStart({ start_date: todo.start_date, due_date: todo.due_date }, nextDue),
        repeat: todo.repeat,
        repeat_start: anchor,
        previous_id: todo.id,
        tag_id: todo.tag_id,
      };
      let inserted: Todo | null = null;
      if (isDevMode()) {
        inserted = await localInsertRepeatedTodo(nextPayload);
      } else {
        const { data, error: insertError } = await supabase
          .from('todos')
          .insert(nextPayload)
          .select('*')
          .single();
        check(insertError);
        inserted = data;
      }
      if (inserted) {
        createdNext = inserted;
        updateTodosCache(scope, (items) =>
          items.some((item) => item.id === inserted.id) ? items : [inserted, ...items],
        );
      }
    }
  } else if (!done) {
    if (isDevMode()) {
      deletedNextIds = await localDeletePendingNextTodos(todo.id);
    } else {
      const { data: deleted, error: deleteError } = await supabase
        .from('todos')
        .delete()
        .eq('user_id', uid)
        .eq('previous_id', todo.id)
        .eq('done', false)
        .select('id');
      check(deleteError);
      deletedNextIds = (deleted ?? []).map((row) => row.id);
    }
    if (deletedNextIds.length > 0) {
      const removedSet = new Set(deletedNextIds);
      updateTodosCache(scope, (items) => items.filter((item) => !removedSet.has(item.id)));
    }
  }

  return { todo: updated, createdNext, deletedNextIds };
}

function flushTodoEntry(key: string): Promise<void> {
  const entry = pendingTodoToggles.get(key);
  if (!entry) return todoChains.get(key) ?? Promise.resolve();
  pendingTodoToggles.delete(key);
  if (entry.timer) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }

  const prevChain = todoChains.get(key) ?? Promise.resolve();
  const nextChain = prevChain
    .catch(() => {})
    .then(async () => {
      if (currentScope() !== entry.scope) {
        for (const waiter of entry.waiters) waiter.resolve();
        return;
      }
      const confirmed = confirmedTodoMap.get(key) ?? entry.confirmedTodo;
      if (entry.desiredDone === confirmed.done) {
        for (const waiter of entry.waiters) waiter.resolve();
        return;
      }
      try {
        const result = await commitTodoDone(confirmed, entry.desiredDone, entry.scope);
        confirmedTodoMap.set(key, result.todo);
        if (!pendingTodoToggles.has(key)) {
          optimisticTodoMap.set(key, result.todo);
          updateTodosCache(entry.scope, (items) =>
            items.map((item) => (item.id === result.todo.id ? result.todo : item)),
          );
        }
        entry.onCommitted?.(result);
        for (const waiter of entry.waiters) waiter.resolve();
      } catch (err) {
        if (!pendingTodoToggles.has(key)) {
          optimisticTodoMap.set(key, confirmed);
          updateTodosCache(entry.scope, (items) =>
            items.map((item) => (item.id === confirmed.id ? confirmed : item)),
          );
          entry.onRollback?.(confirmed);
        }
        for (const waiter of entry.waiters) waiter.reject(err);
      }
    })
    .finally(() => {
      if (todoChains.get(key) === nextChain && !pendingTodoToggles.has(key)) {
        todoChains.delete(key);
        confirmedTodoMap.delete(key);
        optimisticTodoMap.delete(key);
      }
    });

  todoChains.set(key, nextChain);
  return nextChain;
}

/**
 * 할 일의 완료 표시를 켜거나 끈다. 앱 화면과 홈 화면 위젯이 함께 쓴다.
 * - 짧은 시간에 여러 번 켜고 끄면 마지막 상태만 DB에 반영하고, 원래 상태로 돌아왔다면 DB 요청을 건너뛴다.
 * - 반복 할 일을 완료하면 다음 마감일로 새 할 일을 만든다.
 * - 완료를 취소하면 그때 자동으로 만든 할 일(아직 안 끝낸 것)을 지운다.
 */
export function toggleTodoCoalesced(
  todo: Todo,
  options?: {
    delayMs?: number;
    onRollback?: (confirmed: Todo) => void;
    onCommitted?: (result: TodoToggleResult) => void;
  },
): Promise<void> {
  if (isWaitingRepeat(todo, todayISO())) return Promise.resolve();

  const scope = currentScope();
  if (!scope) return Promise.reject(new Error('로그인이 필요합니다.'));
  const key = `${scope}:${todo.id}`;
  const delayMs = options?.delayMs ?? TOGGLE_DEBOUNCE_MS;

  const existing = pendingTodoToggles.get(key);
  let nextDone: boolean;

  if (existing) {
    if (existing.timer) clearTimeout(existing.timer);
    for (const waiter of existing.waiters.splice(0)) {
      waiter.resolve();
    }
    nextDone = !existing.desiredDone;
    existing.desiredDone = nextDone;
    if (options?.onRollback) existing.onRollback = options.onRollback;
    if (options?.onCommitted) existing.onCommitted = options.onCommitted;
  } else {
    const cached = queryClient
      .getQueryData<Todo[]>([...KEY, scope])
      ?.find((item) => item.id === todo.id);
    const baseTodo = optimisticTodoMap.get(key) ?? cached ?? todo;
    const confirmed = confirmedTodoMap.get(key) ?? baseTodo;
    confirmedTodoMap.set(key, confirmed);
    nextDone = !baseTodo.done;
    pendingTodoToggles.set(key, {
      scope,
      todoId: todo.id,
      confirmedTodo: confirmed,
      desiredDone: nextDone,
      timer: null,
      waiters: [],
      onRollback: options?.onRollback,
      onCommitted: options?.onCommitted,
    });
  }

  const optimisticTodo: Todo = {
    ...(optimisticTodoMap.get(key) ?? todo),
    done: nextDone,
    done_at: nextDone ? new Date().toISOString() : null,
  };
  optimisticTodoMap.set(key, optimisticTodo);
  updateTodosCache(scope, (items) =>
    items.map((item) =>
      item.id === todo.id
        ? { ...item, done: nextDone, done_at: optimisticTodo.done_at }
        : item,
    ),
  );

  const entry = pendingTodoToggles.get(key)!;
  return new Promise<void>((resolve, reject) => {
    entry.waiters.push({ resolve, reject });
    entry.timer = setTimeout(() => {
      flushTodoEntry(key).catch(() => {});
    }, delayMs);
  });
}

/** 삭제·초기화 직전에 대기 중인 할 일 토글을 취소해 지운 반복 할 일이 되살아나는 문제를 막는다. */
export function cancelPendingTodoToggles(todoIds?: readonly string[]): void {
  const idSet = todoIds ? new Set(todoIds) : null;
  for (const [key, entry] of pendingTodoToggles) {
    if (idSet && !idSet.has(entry.todoId)) continue;
    if (entry.timer) clearTimeout(entry.timer);
    pendingTodoToggles.delete(key);
    for (const waiter of entry.waiters) waiter.resolve();
  }
  if (!idSet) {
    confirmedTodoMap.clear();
    optimisticTodoMap.clear();
    return;
  }
  for (const map of [confirmedTodoMap, optimisticTodoMap]) {
    for (const key of map.keys()) {
      const colon = key.indexOf(':');
      if (colon > 0 && idSet.has(key.slice(colon + 1))) {
        map.delete(key);
      }
    }
  }
}

/** 대기 중인 모든 할 일 토글을 즉시 DB에 반영한다(앱 백그라운드 전환 시 유실 방지). */
export async function flushPendingTodoToggles(): Promise<void> {
  const keys = [...pendingTodoToggles.keys()];
  if (keys.length === 0 && todoChains.size === 0) return;
  await Promise.allSettled([
    ...keys.map((key) => flushTodoEntry(key)),
    ...todoChains.values(),
  ]);
}

/** 즉시 DB에 완료 상태를 토글한다. */
export async function toggleTodo(todo: Todo): Promise<void> {
  if (isWaitingRepeat(todo, todayISO())) return;
  const scope = requireUserId();
  await commitTodoDone(todo, !todo.done, scope);
}

/** 이 할 일을 끝내면서 만든 "다음 할 일"이 (끝냈든 아니든) 있는지 */
async function hasNextTodo(id: string, uid: string): Promise<boolean> {
  if (isDevMode()) return (await localListTodos()).some((todo) => todo.previous_id === id);
  const { data, error } = await supabase
    .from('todos')
    .select('id')
    .eq('user_id', uid)
    .eq('previous_id', id)
    .limit(1);
  check(error);
  return (data ?? []).length > 0;
}

/**
 * 할 일을 완료로 바꾼다. 알림의 "완료" 버튼이 쓴다.
 * 화면 없이도 불리므로 할 일을 직접 읽어 온다. 이미 끝냈거나 지운 할 일이면 그대로 둔다.
 * @param retry 앞서 저장하다 실패한 것을 다시 하는 중이면 true. 완료만 저장되고 다음 반복 할 일이 안 만들어졌으면 마저 만든다.
 */
export async function completeTodoById(id: string, retry: boolean): Promise<void> {
  const uid = requireUserId();
  // 화면에서 방금 누른 것이 아직 저장되지 않았으면 먼저 저장한다.
  await flushPendingTodoToggles();
  let todo: Todo | null;
  if (isDevMode()) {
    todo = (await localListTodos()).find((item) => item.id === id) ?? null;
  } else {
    const { data, error } = await supabase
      .from('todos')
      .select('*')
      .eq('id', id)
      .eq('user_id', uid)
      .maybeSingle();
    check(error);
    todo = data;
  }
  if (!todo || isWaitingRepeat(todo, todayISO())) return;
  if (todo.done && !(retry && isRepeat(todo.repeat) && !(await hasNextTodo(id, uid)))) return;

  const { todo: updated } = await commitTodoDone(todo, true, uid);
  updateTodosCache(uid, (items) => items.map((item) => (item.id === id ? updated : item)));
  void queryClient.invalidateQueries({ queryKey: KEY });
}

/** 완료 표시를 켜거나 끈다. */
export function useToggleTodo() {
  return useMutation({
    mutationKey: KEY,
    mutationFn: (todo: Todo) => toggleTodoCoalesced(todo),
  });
}

export function useDeleteTodo() {
  return useInvalidatingMutation(KEY, async (id: string) => {
    cancelPendingTodoToggles([id]);
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteTodo(id);
      return;
    }
    const { error } = await supabase.from('todos').delete().eq('id', id).eq('user_id', uid);
    check(error);
  });
}

export function useDeleteTodos() {
  return useInvalidatingMutation(KEY, async (ids: string[]) => {
    if (ids.length === 0) return;
    cancelPendingTodoToggles(ids);
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteTodos(ids);
      return;
    }
    const { error } = await supabase.from('todos').delete().in('id', ids).eq('user_id', uid);
    check(error);
  });
}
