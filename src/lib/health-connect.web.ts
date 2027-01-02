import type { HealthSession } from './health-import';

/** 웹 브라우저는 휴대폰의 건강 기록을 읽을 수 없다. 휴대폰 앱에서는 health-connect.ts 가 쓰인다. */

export type HealthResult =
  | { status: 'ok'; sessions: HealthSession[] }
  | { status: 'missing' | 'denied' };

export const healthSupported = false;

export async function readHealthSessions(_days: number): Promise<HealthResult> {
  return { status: 'missing' };
}

export function openHealthSettings(): void {}
