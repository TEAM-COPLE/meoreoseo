import AsyncStorage from '@react-native-async-storage/async-storage';

import { completeHabitOn } from '@/hooks/use-habits';
import { completeRoutineOn } from '@/hooks/use-routines';
import { completeTodoById } from '@/hooks/use-todos';

import { restoreAuthForBackground } from './auth';
import { LIVE_SESSION_URL, restAlarmOf } from './gym-rest';
import { gymStore, openGymStore, startRest, writeLiveNow } from './gym-store';
import { dismissReminder, setRestAlarm, snoozeReminder } from './notifications';
import {
  ACTION_COMPLETE,
  ACTION_REST_MORE,
  ACTION_SNOOZE,
  readTarget,
  REST_MORE_SECONDS,
  targetKey,
  type PressedAction,
  type ReminderTarget,
} from './reminder-actions';

/**
 * 알림 버튼을 눌렀을 때 하는 일. 휴대폰과 갤럭시 워치 어느 쪽에서 눌러도 휴대폰의 이 코드가 처리한다.
 *
 * 앱이 꺼져 있어도 화면 없이 잠깐 깨어나 처리하므로, 화면(React)에 기대지 않고 필요한 것을 직접 읽어 온다.
 * "완료"는 먼저 기기에 적어 둔다. 인터넷이 끊겨 저장하지 못했으면 다음에 앱을 열 때 다시 보낸다.
 */

const HANDLED_KEY = 'meoreoseo:notification-actions:handled';
const WAITING_KEY = 'meoreoseo:notification-actions:waiting';
/** 이미 처리한 버튼 누름을 몇 개까지 기억할지 */
const HANDLED_MAX = 30;
/** 저장하지 못한 "완료"를 며칠 동안 다시 보낼지 */
const WAITING_MS = 3 * 24 * 60 * 60 * 1000;

type Waiting = { target: ReminderTarget; at: number };

async function readList(key: string): Promise<unknown[]> {
  try {
    const list: unknown = JSON.parse((await AsyncStorage.getItem(key)) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** 기기에 적힌 목록을 고칠 때 순서를 지킨다. 동시에 고치면 하나가 사라질 수 있다. */
let storageQueue: Promise<unknown> = Promise.resolve();

function editList<T>(key: string, change: (list: unknown[]) => { next: unknown[]; result: T }) {
  const task = storageQueue.then(async () => {
    const { next, result } = change(await readList(key));
    await AsyncStorage.setItem(key, JSON.stringify(next));
    return result;
  });
  storageQueue = task.catch(() => {});
  return task;
}

/** 처음 보는 버튼 누름이면 적어 두고 true. 같은 소식이 나중에 한 번 더 오면 false */
function markHandled(key: string): Promise<boolean> {
  return editList(HANDLED_KEY, (list) =>
    list.includes(key)
      ? { next: list, result: false }
      : { next: [...list, key].slice(-HANDLED_MAX), result: true },
  );
}

function waitingOf(item: unknown): Waiting | null {
  if (typeof item !== 'object' || item === null) return null;
  const { target: raw, at } = item as { target?: unknown; at?: unknown };
  const target = readTarget(raw);
  return target && typeof at === 'number' ? { target, at } : null;
}

/** 기다리는 목록에서 target 을 뺀다. add 를 넘기면 그 자리에 새로 넣는다. */
function setWaiting(target: ReminderTarget, add: Waiting | null): Promise<void> {
  return editList(WAITING_KEY, (list) => {
    const rest = list
      .map(waitingOf)
      .filter((item) => item !== null && targetKey(item.target) !== targetKey(target));
    return { next: add ? [...rest, add] : rest, result: undefined };
  });
}

async function complete(target: ReminderTarget, retry: boolean): Promise<void> {
  if (target.kind === 'todo') await completeTodoById(target.id, retry);
  else if (target.kind === 'routine') await completeRoutineOn(target.id, target.date);
  else if (target.id !== null) await completeHabitOn(target.id, target.date);
}

/** 쉬는 시간을 지금부터 다시 잰다. 그사이 운동을 끝냈으면 아무 일도 하지 않는다. */
async function restMore(pressed: PressedAction): Promise<void> {
  const userId = await restoreAuthForBackground();
  if (!userId) {
    // 인터넷이 끊겨 누구의 운동인지 알 수 없어도, 더 쉰 뒤에 알림은 울려 준다.
    const endsAt = Date.now() + REST_MORE_SECONDS * 1000;
    await setRestAlarm({ endsAt, body: pressed.body, url: pressed.url ?? LIVE_SESSION_URL });
    return;
  }
  await openGymStore(userId);
  startRest(REST_MORE_SECONDS);
  const { live } = gymStore();
  if (!live) return;
  // 화면이 꺼져 있으면 알림을 대신 예약해 줄 부품(gym-sync.tsx)이 없으므로 직접 예약한다.
  await setRestAlarm(restAlarmOf(live));
  await writeLiveNow();
}

async function handle(pressed: PressedAction): Promise<void> {
  if (!(await markHandled(pressed.key))) return;
  // 버튼을 눌러도 알림은 저절로 사라지지 않는다. 눌린 것을 바로 알 수 있게 먼저 치운다. (워치에서도 사라진다)
  await dismissReminder(pressed.notificationId);

  if (pressed.action === ACTION_REST_MORE) {
    await restMore(pressed);
  } else if (pressed.action === ACTION_SNOOZE && pressed.target) {
    await snoozeReminder({ ...pressed, target: pressed.target });
  } else if (pressed.action === ACTION_COMPLETE && pressed.target) {
    const { target } = pressed;
    // 저장하는 도중에 휴대폰이 앱을 꺼도 잃어버리지 않게 먼저 적어 두고, 저장했으면 지운다.
    await setWaiting(target, { target, at: Date.now() });
    if (!(await restoreAuthForBackground())) return;
    await complete(target, false);
    await setWaiting(target, null);
  }
}

/** 지금 처리하고 있는 버튼 누름. 같은 소식이 두 길로 동시에 올 수 있어서 하나로 합친다. */
const running = new Map<string, Promise<void>>();

export function runPressedAction(pressed: PressedAction): Promise<void> {
  const current = running.get(pressed.key);
  if (current) return current;
  const task = handle(pressed)
    .catch(() => {})
    .finally(() => running.delete(pressed.key));
  running.set(pressed.key, task);
  return task;
}

let sending: Promise<void> | null = null;

/** 저장하지 못했던 "완료"를 다시 보낸다. 앱을 열거나 앱으로 돌아올 때 부른다. */
export function sendWaitingActions(): Promise<void> {
  sending ??= (async () => {
    // 지금 처리하고 있는 것은 끝난 뒤에 본다. 같은 "완료"를 두 번 저장하지 않게 한다.
    await Promise.all(running.values());
    for (const item of (await readList(WAITING_KEY)).map(waitingOf)) {
      if (!item) continue;
      try {
        if (Date.now() - item.at < WAITING_MS) await complete(item.target, true);
        await setWaiting(item.target, null);
      } catch {
        // 아직 인터넷이 안 되면 남겨 두고 다음에 다시 한다.
      }
    }
  })()
    .catch(() => {})
    .finally(() => {
      sending = null;
    });
  return sending;
}
