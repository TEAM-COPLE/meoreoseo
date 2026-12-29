import type { RestAlarm } from './gym-rest';
import type { ReminderTarget } from './reminder-actions';
import type { Reminder } from './reminders';

/**
 * 웹용 알림. 웹사이트에서는 예약 알림을 지원하지 않으므로 모두 "아무 일도 하지 않는" 함수다.
 * 휴대폰에서는 이 파일 대신 notifications.ts 가 쓰인다. 두 파일의 함수 이름과 모양은 같아야 한다.
 */

export const notificationsSupported = false;

export async function requestNotificationPermission(): Promise<boolean> {
  return false;
}

export async function hasNotificationPermission(): Promise<boolean> {
  return false;
}

export async function cancelAllReminders(): Promise<void> {}

/** 웹에는 예약 알림이 없다. 헬스 화면이 열려 있는 동안에는 앱이 직접 소리를 낸다. */
export async function setRestAlarm(_alarm: RestAlarm | null): Promise<void> {}

export async function replaceReminders(
  _reminders: Reminder[],
  _isOpen: (target: ReminderTarget) => boolean,
): Promise<number> {
  return 0;
}

export async function snoozeReminder(_item: {
  title: string;
  body: string;
  url?: string;
  target: ReminderTarget;
}): Promise<void> {}

export async function snoozedTargets(): Promise<ReminderTarget[]> {
  return [];
}

export async function dismissReminder(_id: string): Promise<void> {}

export function listenToResponses(_handle: (response: unknown) => void): void {}

export function registerResponseTask(_taskName: string): void {}

/** 웹에서는 오류 알림을 띄우지 않는다(오류 기록은 error-report.ts 가 DB 에 남긴다). */
export async function showErrorNotification(_title: string, _body: string): Promise<boolean> {
  return false;
}

/** 웹에는 휴대폰 알림이 없으므로 아무 일도 하지 않는다. */
export function onReminderOpened(_open: (url: string) => void): () => void {
  return () => {};
}
