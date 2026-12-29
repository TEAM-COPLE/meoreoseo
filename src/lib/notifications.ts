import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import type * as NotificationsModule from 'expo-notifications';
import { Platform } from 'react-native';

import type { RestAlarm } from './gym-rest';
import {
  ACTION_CATEGORIES,
  CATEGORY_REST,
  categoryOf,
  readTarget,
  SNOOZE_MINUTES,
  targetKey,
  type ReminderTarget,
} from './reminder-actions';
import type { Reminder } from './reminders';

/**
 * 휴대폰 알림 (Android).
 *
 * 서버에서 보내는 알림이 아니라, 휴대폰이 스스로 정해진 시각에 띄우는 "예약 알림"이다.
 * 그래서 인터넷이 없어도 울리고, 앱을 한 번은 열어야 새 할 일·일정이 예약에 반영된다.
 *
 * 웹에서는 이 파일 대신 notifications.web.ts 가 쓰인다(아무 일도 하지 않는다).
 */

function loadNotifications(): typeof NotificationsModule | null {
  // expo-notifications 는 모듈 로드 시 expo-application(ExpoApplication)을 요구한다.
  // Expo Go 나 구형 개발 빌드처럼 해당 네이티브 모듈이 없는 환경에서는 앱이 죽지 않도록 건너뛴다.
  if (requireOptionalNativeModule('ExpoApplication') === null) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-notifications') as typeof NotificationsModule;
  } catch {
    return null;
  }
}

const Notifications = loadNotifications();

/** 이 기기에서 알림을 쓸 수 있는지. 웹이나 네이티브 모듈이 없는 환경에서는 false 다. */
export const notificationsSupported = Notifications !== null;

/** Android 는 알림을 "채널"(종류)로 묶는다. 사용자가 휴대폰 설정에서 채널별로 끌 수 있다. */
const CHANNEL_ID = 'reminders';
/** 헬스 휴식 알림. 한 번에 하나뿐이라 채널과 알림이 같은 이름을 쓴다. */
const REST_ALARM_ID = 'gym-rest';
const SCHEDULE_CONCURRENCY = 20;

let reminderChannelReady = false;
let errorChannelReady = false;
let reminderOpQueue: Promise<unknown> = Promise.resolve();

function enqueueReminderOp<T>(task: () => Promise<T>): Promise<T> {
  const next = reminderOpQueue.catch(() => {}).then(task);
  reminderOpQueue = next;
  return next;
}

async function ensureReminderChannel(): Promise<void> {
  if (!Notifications || reminderChannelReady) return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: '할 일·일정·습관 알림',
    importance: Notifications.AndroidImportance.HIGH,
  });
  reminderChannelReady = true;
}

let categoriesReady = false;

/** 알림에 붙일 버튼들을 휴대폰에 알려 둔다. 휴대폰이 기억하므로 앱이 꺼져 있어도 버튼이 붙는다. */
async function ensureCategories(mod: typeof NotificationsModule): Promise<void> {
  if (categoriesReady) return;
  for (const { id, buttons } of ACTION_CATEGORIES) {
    await mod.setNotificationCategoryAsync(
      id,
      // 버튼을 눌러도 앱 화면을 열지 않는다. 워치에서 눌렀을 때 휴대폰 화면이 켜지지 않게 한다.
      buttons.map((button) => ({ ...button, options: { opensAppToForeground: false } })),
    );
  }
  categoriesReady = true;
}

async function ensureErrorChannel(): Promise<void> {
  if (!Notifications || errorChannelReady) return;
  await Notifications.setNotificationChannelAsync(ERROR_CHANNEL_ID, {
    name: '오류 알림',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  errorChannelReady = true;
}

// 앱을 보고 있는 중에 알림 시각이 되어도 알림을 띄운다(기본값은 띄우지 않음).
// 헬스 휴식 알림은 예외다. 앱을 보고 있으면 앱이 직접 소리와 진동을 내므로 알림까지 띄우지 않는다.
Notifications?.setNotificationHandler({
  handleNotification: async (notification) => {
    const show = notification.request.identifier !== REST_ALARM_ID;
    return {
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  },
});

/**
 * 알림 권한을 요청한다. 이미 허용했다면 묻지 않는다.
 * @returns 허용되었으면 true
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!Notifications) return false;
  // Android 13 이상은 채널이 먼저 있어야 권한을 묻는 창이 뜬다.
  await ensureReminderChannel();

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

/** 지금 알림 권한이 허용되어 있는지 확인만 한다(묻지 않는다). */
export async function hasNotificationPermission(): Promise<boolean> {
  if (!Notifications) return false;
  const current = await Notifications.getPermissionsAsync();
  return current.granted;
}

/** 오류 알림 채널. 할 일·일정 알림과 따로 휴대폰 설정에서 끌 수 있다. */
const ERROR_CHANNEL_ID = 'errors';

/** 이번에 앱을 켠 동안 알림 권한을 이미 물어봤는지. 오류가 날 때마다 묻지 않도록 한 번만 묻는다. */
let askedForErrorPermission = false;

/**
 * 오류 알림을 지금 바로 띄운다.
 * 알림 권한이 없으면 이번 실행 중 한 번만 권한을 물어보고, 거절하면 조용히 넘어간다.
 * @returns 알림을 띄웠으면 true
 */
export async function showErrorNotification(title: string, body: string): Promise<boolean> {
  if (!Notifications) return false;
  await ensureErrorChannel();

  const current = await Notifications.getPermissionsAsync();
  let granted = current.granted;
  if (!granted && current.canAskAgain && !askedForErrorPermission) {
    askedForErrorPermission = true;
    granted = (await Notifications.requestPermissionsAsync()).granted;
  }
  if (!granted) return false;

  await Notifications.scheduleNotificationAsync({
    content: { title, body },
    // 시각 없이 채널만 정하면 지금 바로 뜬다. 예약 알림이 아니라서 cancelAllReminders 에 지워지지 않는다.
    trigger: { channelId: ERROR_CHANNEL_ID },
  });
  return true;
}

// ───────────────────────── 헬스 휴식 알림 ─────────────────────────

/** 지금 재고 있는 쉬는 시간. 할 일 알림을 다시 예약할 때 함께 지워지므로, 기억해 두었다가 되살린다. */
let restAlarm: RestAlarm | null = null;

async function placeRestAlarm(mod: typeof NotificationsModule): Promise<void> {
  await mod.cancelScheduledNotificationAsync(REST_ALARM_ID).catch(() => {});
  if (!restAlarm || restAlarm.endsAt <= Date.now() + 500) return;
  await mod.setNotificationChannelAsync(REST_ALARM_ID, {
    name: '헬스 휴식 타이머',
    importance: mod.AndroidImportance.HIGH,
  });
  // 버튼을 붙이지 못해도 알림은 울려야 한다.
  await ensureCategories(mod).catch(() => {});
  await mod.scheduleNotificationAsync({
    identifier: REST_ALARM_ID,
    content: {
      title: '휴식 끝!',
      body: restAlarm.body,
      data: { url: restAlarm.url },
      categoryIdentifier: CATEGORY_REST,
    },
    trigger: {
      type: mod.SchedulableTriggerInputTypes.DATE,
      date: new Date(restAlarm.endsAt),
      channelId: REST_ALARM_ID,
      // 화면을 끄거나 배터리 절약 중이어도 미루지 않고 제때 울린다. (권한이 없는 휴대폰에서는 보통 알림으로 보낸다)
      delivery: 'alarmClock',
    },
  });
}

/** 쉬는 시간이 끝나면 울릴 알림을 예약한다. null 을 넘기면 예약을 지운다. */
export function setRestAlarm(alarm: RestAlarm | null): Promise<void> {
  if (!Notifications) return Promise.resolve();
  const mod = Notifications;
  restAlarm = alarm;
  return enqueueReminderOp(async () => {
    await placeRestAlarm(mod);
    // 앱으로 돌아와서 쉬는 시간을 치웠으면, 알림 목록에 남아 있는 "휴식 끝!"도 함께 치운다.
    if (!alarm) await mod.dismissNotificationAsync(REST_ALARM_ID);
  }).catch(() => {});
}

// ───────────────────────── 다시 알림 ─────────────────────────

/** "10분 뒤 다시"를 눌러 미뤄 둔 알림 */
type Snoozed = { at: number; title: string; body: string; url?: string; target: ReminderTarget };

/** 미뤄 둔 알림도 다시 예약할 때 함께 지워지므로, 기기에 적어 두었다가 되살린다. */
const SNOOZED_KEY = 'meoreoseo:snoozed-reminders';

/** 아직 울리지 않은, 미뤄 둔 알림들 */
async function readSnoozed(): Promise<Snoozed[]> {
  try {
    const list: unknown = JSON.parse((await AsyncStorage.getItem(SNOOZED_KEY)) ?? '[]');
    if (!Array.isArray(list)) return [];
    return (list as Snoozed[]).filter(
      (item) => item?.at > Date.now() + 500 && readTarget(item.target) !== null,
    );
  } catch {
    return [];
  }
}

function contentOf(item: { title: string; body: string; url?: string; target?: ReminderTarget }) {
  return {
    title: item.title,
    body: item.body,
    // 누르면 열 화면(url)과 버튼이 가리키는 것(target). onReminderOpened 와 notification-actions.ts 가 꺼내 쓴다.
    data: {
      ...(item.url ? { url: item.url } : {}),
      ...(item.target ? { target: item.target } : {}),
    },
    ...(item.target ? { categoryIdentifier: categoryOf(item.target) } : {}),
  };
}

async function placeSnoozed(mod: typeof NotificationsModule, item: Snoozed): Promise<void> {
  await mod.scheduleNotificationAsync({
    identifier: `snooze:${targetKey(item.target)}`,
    content: contentOf(item),
    trigger: {
      type: mod.SchedulableTriggerInputTypes.DATE,
      date: new Date(item.at),
      channelId: CHANNEL_ID,
      // 시간을 정해서 미룬 것이므로 배터리 절약 중에도 제때 울린다.
      delivery: 'alarmClock',
    },
  });
}

/** 알림을 치우고 10분 뒤에 똑같은 알림을 다시 띄운다. */
export function snoozeReminder(item: Omit<Snoozed, 'at'>): Promise<void> {
  if (!Notifications) return Promise.resolve();
  const mod = Notifications;
  const { title, body, url, target } = item;
  const snoozed = { at: Date.now() + SNOOZE_MINUTES * 60_000, title, body, url, target };
  return enqueueReminderOp(async () => {
    await ensureReminderChannel();
    await ensureCategories(mod).catch(() => {});
    const others = (await readSnoozed()).filter(
      (other) => targetKey(other.target) !== targetKey(target),
    );
    await AsyncStorage.setItem(SNOOZED_KEY, JSON.stringify([...others, snoozed]));
    await placeSnoozed(mod, snoozed);
  });
}

/** 미뤄 둔 알림들이 가리키는 것 */
export async function snoozedTargets(): Promise<ReminderTarget[]> {
  return Notifications ? (await readSnoozed()).map((item) => item.target) : [];
}

/** 화면 위쪽 알림 목록(과 워치)에서 알림 하나를 치운다. */
export async function dismissReminder(id: string): Promise<void> {
  await Notifications?.dismissNotificationAsync(id).catch(() => {});
}

// ───────────────────────── 버튼 누름 듣기 (notification-task.ts 가 쓴다) ─────────────────────────

/** 앱이 켜져 있는 동안 알림이나 버튼을 누르면 `handle` 을 부른다. */
export function listenToResponses(handle: (response: unknown) => void): void {
  Notifications?.addNotificationResponseReceivedListener(handle);
}

/** 앱이 꺼져 있을 때 버튼을 누르면 이 이름의 작업을 돌려 달라고 휴대폰에 등록한다. */
export function registerResponseTask(taskName: string): void {
  Notifications?.registerTaskAsync(taskName).catch(() => {});
}

// ───────────────────────── 할 일·일정·습관 알림 ─────────────────────────

/**
 * 예약해 둔 알림을 모두 지운다. 휴식 알림은 남긴다.
 * 미뤄 둔 알림은 `isOpen` 이 true 라고 한 것만 남긴다. 넘기지 않으면 모두 지운다.
 */
async function clearScheduled(
  mod: typeof NotificationsModule,
  isOpen: (target: ReminderTarget) => boolean = () => false,
): Promise<void> {
  const snoozed = (await readSnoozed()).filter((item) => isOpen(item.target));
  await AsyncStorage.setItem(SNOOZED_KEY, JSON.stringify(snoozed)).catch(() => {});
  await mod.cancelAllScheduledNotificationsAsync();
  await placeRestAlarm(mod).catch(() => {});
  for (const item of snoozed) await placeSnoozed(mod, item).catch(() => {});
}

/** 예약해 둔 알림을 모두 지운다. 알림을 끄거나 로그아웃할 때 쓴다. */
export function cancelAllReminders(): Promise<void> {
  if (!Notifications) return Promise.resolve();
  const mod = Notifications;
  return enqueueReminderOp(() => clearScheduled(mod));
}

/**
 * 예약 알림을 `reminders` 와 똑같이 맞춘다.
 * 바뀐 것만 찾아 고치는 대신, 전부 지우고 다시 예약한다(개수가 적어서 이 편이 단순하고 안전하다).
 * @param isOpen 아직 끝내지 않은 것인지. "10분 뒤 다시"로 미뤄 둔 알림을 남길지 정한다.
 * @returns 예약한 알림의 개수
 */
export function replaceReminders(
  reminders: Reminder[],
  isOpen: (target: ReminderTarget) => boolean,
): Promise<number> {
  if (!Notifications) return Promise.resolve(0);
  const mod = Notifications;
  return enqueueReminderOp(async () => {
    await ensureReminderChannel();
    await ensureCategories(mod).catch(() => {});
    await clearScheduled(mod, isOpen);

    // iOS 는 앱당 로컬 예약 알림 64개 제한이 있어 여유분(4개)을 남기고 가장 빠른 60개만 예약한다.
    const maxAllowed = Platform.OS === 'ios' ? 60 : 240;
    const minTriggerMs = Date.now() + 1000;
    const eligible = reminders
      .filter((r) => r.at.getTime() > minTriggerMs)
      .slice(0, maxAllowed);

    let scheduled = 0;
    for (let i = 0; i < eligible.length; i += SCHEDULE_CONCURRENCY) {
      const batch = eligible.slice(i, i + SCHEDULE_CONCURRENCY);
      await Promise.all(
        batch.map(async (reminder) => {
          if (reminder.at.getTime() <= Date.now() + 500) return;
          try {
            await mod.scheduleNotificationAsync({
              content: contentOf(reminder),
              trigger: {
                type: mod.SchedulableTriggerInputTypes.DATE,
                date: reminder.at,
                channelId: CHANNEL_ID,
              },
            });
            scheduled += 1;
          } catch {
            // 개별 알림 1건 실패(예: 직전 과거 시각)가 나머지 배치 전체를 중단시키지 않게 격리한다.
          }
        }),
      );
    }
    return scheduled;
  });
}

/** 알림에 담긴 화면 주소를 꺼낸다. 앱 안 주소('/'로 시작)만 받는다. */
function urlOf(response: NotificationsModule.NotificationResponse | null | undefined): string | null {
  const url = response?.notification.request.content.data?.url;
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : null;
}

/**
 * 사용자가 알림을 눌러 앱을 열면 `open(주소)` 를 부른다.
 * 앱이 꺼져 있다가 알림으로 켜진 경우도 처리한다(마지막으로 누른 알림을 한 번 확인).
 * @returns 그만 듣기 함수
 */
export function onReminderOpened(open: (url: string) => void): () => void {
  if (!Notifications) return () => {};
  const mod = Notifications;
  let active = true;
  const handled = new Set<string>();
  const handle = (response: NotificationsModule.NotificationResponse | null | undefined) => {
    const url = urlOf(response);
    if (!active || !url || !response) return;
    // 알림이 아니라 버튼을 누른 것이면 화면을 열지 않는다. 버튼은 notification-actions.ts 가 처리한다.
    if (response.actionIdentifier !== mod.DEFAULT_ACTION_IDENTIFIER) return;
    // 휴식 알림은 늘 같은 이름을 쓰므로, 뜬 시각까지 붙여야 다음 알림과 구별된다.
    const id = `${response.notification.request.identifier}@${response.notification.date}`;
    if (handled.has(id)) return;
    handled.add(id);
    // 같은 알림으로 다시 열리지 않게 지운다.
    mod.clearLastNotificationResponse();
    open(url);
  };
  mod.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const subscription = mod.addNotificationResponseReceivedListener(handle);
  return () => {
    active = false;
    subscription.remove();
  };
}
