/**
 * 알림에 붙는 버튼.
 *
 * 휴대폰 알림은 갤럭시 워치에도 그대로 뜨므로, 버튼도 워치에서 함께 쓸 수 있다.
 * 이 파일은 "어떤 알림에 어떤 버튼을 붙이고, 무엇을 가리키는지"만 정한다(휴대폰 기능을 쓰지 않는 순수한 계산).
 * 버튼을 눌렀을 때 하는 일은 notification-actions.ts 가 맡는다.
 */

/** 알림이 가리키는 것. 알림 안에 함께 넣어 두었다가 버튼을 누르면 꺼내 쓴다. */
export type ReminderTarget =
  | { kind: 'todo'; id: string }
  | { kind: 'routine'; id: string; date: string }
  /** id 가 null 이면 습관 여러 개를 한꺼번에 알리는 알림이다. */
  | { kind: 'habit'; id: string | null; date: string };

export const ACTION_COMPLETE = 'complete';
export const ACTION_SNOOZE = 'snooze';
export const ACTION_REST_MORE = 'rest_more';

/** "다시 알림"은 몇 분 뒤에 울릴지 */
export const SNOOZE_MINUTES = 10;
/** 헬스에서 한 번 누를 때 더 쉬는 시간(초) */
export const REST_MORE_SECONDS = 30;

/** 버튼 묶음의 이름. 이름에 ':' 나 '-' 를 쓰면 안 된다(expo-notifications 의 규칙). */
export const CATEGORY_DONE = 'reminder_done';
export const CATEGORY_SNOOZE = 'reminder_snooze';
export const CATEGORY_REST = 'gym_rest';

const COMPLETE = { identifier: ACTION_COMPLETE, buttonTitle: '완료' };
const SNOOZE = { identifier: ACTION_SNOOZE, buttonTitle: `${SNOOZE_MINUTES}분 뒤 다시` };
const REST_MORE = { identifier: ACTION_REST_MORE, buttonTitle: `${REST_MORE_SECONDS}초 더 쉬기` };

export const ACTION_CATEGORIES = [
  { id: CATEGORY_DONE, buttons: [COMPLETE, SNOOZE] },
  { id: CATEGORY_SNOOZE, buttons: [SNOOZE] },
  { id: CATEGORY_REST, buttons: [REST_MORE] },
] as const;

/** 이 알림에 붙일 버튼 묶음. 습관이 여러 개면 무엇을 끝냈는지 알 수 없어서 "완료"를 뺀다. */
export function categoryOf(target: ReminderTarget): string {
  return target.kind === 'habit' && target.id === null ? CATEGORY_SNOOZE : CATEGORY_DONE;
}

/** 같은 것을 가리키면 같은 글자가 된다. */
export function targetKey(target: ReminderTarget): string {
  return target.kind === 'todo'
    ? `todo:${target.id}`
    : `${target.kind}:${target.id ?? 'all'}:${target.date}`;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** 저장해 두었던 값이 ReminderTarget 이 맞는지 확인한다. 아니면 null */
export function readTarget(value: unknown): ReminderTarget | null {
  const raw = record(value);
  if (!raw) return null;
  const { kind, id, date } = raw;
  if (kind === 'todo') return typeof id === 'string' ? { kind, id } : null;
  if (typeof date !== 'string') return null;
  if (kind === 'routine') return typeof id === 'string' ? { kind, id, date } : null;
  // 휴대폰을 거치면서 null 인 칸은 사라질 수 있으므로, 없으면 null 로 본다.
  if (kind === 'habit') return { kind, id: typeof id === 'string' ? id : null, date };
  return null;
}

/** 사용자가 누른 버튼 하나 */
export type PressedAction = {
  /** 같은 버튼 누름을 두 번 처리하지 않기 위한 이름표 */
  key: string;
  action: string;
  /** 눌린 알림의 이름. 처리한 뒤 이 알림을 치운다. */
  notificationId: string;
  title: string;
  body: string;
  url?: string;
  target: ReminderTarget | null;
};

/**
 * 휴대폰이 알려 준 "버튼을 눌렀다"는 소식을 읽는다. 버튼이 아니라 알림 자체를 누른 것이면 null
 * 앱이 꺼져 있을 때는 덜 다듬어진 모양(data 대신 글자로 된 dataString)으로 오므로 둘 다 읽는다.
 */
export function readPressedAction(response: unknown): PressedAction | null {
  const raw = record(response);
  const notification = record(raw?.notification);
  const request = record(notification?.request);
  const content = record(request?.content);
  const action = raw?.actionIdentifier;
  const notificationId = request?.identifier;
  if (typeof action !== 'string' || typeof notificationId !== 'string' || !content) return null;
  if (action !== ACTION_COMPLETE && action !== ACTION_SNOOZE && action !== ACTION_REST_MORE) {
    return null;
  }

  let data = record(content.data);
  if (!data && typeof content.dataString === 'string') {
    try {
      data = record(JSON.parse(content.dataString));
    } catch {
      // 읽을 수 없으면 가리키는 것이 없는 알림으로 본다.
    }
  }
  return {
    key: `${notificationId}@${String(notification?.date)}@${action}`,
    action,
    notificationId,
    title: typeof content.title === 'string' ? content.title : '',
    body: typeof content.body === 'string' ? content.body : '',
    url: typeof data?.url === 'string' ? data.url : undefined,
    target: readTarget(data?.target),
  };
}

type LogDates = ReadonlyMap<string, ReadonlySet<string>> | undefined;

/**
 * 아직 끝내지 않은 것인지. 끝냈거나 지운 것이면 "다시 알림"을 울릴 필요가 없다.
 * 목록을 받아 오지 못했으면(undefined) 끝냈는지 알 수 없으므로 true 로 본다.
 */
export function isTargetOpen(
  target: ReminderTarget,
  data: {
    todos: readonly { id: string; done: boolean }[] | undefined;
    routines: readonly { id: string }[] | undefined;
    routineLogs: LogDates;
    habits: readonly { id: string }[] | undefined;
    habitLogs: LogDates;
  },
): boolean {
  if (target.kind === 'todo') {
    return data.todos?.some((todo) => todo.id === target.id && !todo.done) ?? true;
  }
  const { id, date } = target;
  const list = target.kind === 'routine' ? data.routines : data.habits;
  const logs = target.kind === 'routine' ? data.routineLogs : data.habitLogs;
  return (
    list?.some((item) => (id === null || item.id === id) && !logs?.get(item.id)?.has(date)) ?? true
  );
}
