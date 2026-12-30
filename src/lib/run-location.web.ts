import type { Fix } from './run-track';

/**
 * 웹 브라우저에서 위치를 받아 온다. 휴대폰 앱에서는 run-location.ts 가 쓰인다.
 * 브라우저는 화면이 꺼지거나 다른 탭을 보면 위치를 주지 않으므로, 화면을 켜 둔 동안만 잴 수 있다.
 */

export type LocationProblem = 'denied' | 'coarse' | 'off' | 'unsupported';

export const TRACKS_WITH_SCREEN_OFF = false;

const geolocation = globalThis.navigator?.geolocation as Geolocation | undefined;

export const locationSupported = Boolean(geolocation);

let watchId: number | null = null;

const toFix = ({ coords, timestamp }: GeolocationPosition): Fix => ({
  lat: coords.latitude,
  lng: coords.longitude,
  at: timestamp,
  accuracy: coords.accuracy,
});

async function receive(position: GeolocationPosition): Promise<void> {
  const { receiveFixes } = await import('./live-run');
  if (!(await receiveFixes([toFix(position)]))) await stopLocation();
}

/** 위치를 받을 수 있는지 확인한다. 처음이면 브라우저가 권한을 묻는다. */
export function askLocation(): Promise<LocationProblem | null> {
  if (!geolocation) return Promise.resolve('unsupported');
  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      () => resolve(null),
      // 신호를 아직 못 찾은 것뿐이면 시작한 다음에 계속 찾는다.
      (error) => resolve(error.code === error.PERMISSION_DENIED ? 'denied' : null),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  });
}

export async function startLocation(): Promise<void> {
  if (!geolocation || watchId !== null) return;
  watchId = geolocation.watchPosition(
    (position) => void receive(position),
    // 신호가 끊긴 동안에는 화면에 "신호를 찾는 중"이라고 나온다.
    () => {},
    { enableHighAccuracy: true, maximumAge: 0 },
  );
}

export async function stopLocation(): Promise<void> {
  if (watchId !== null) geolocation?.clearWatch(watchId);
  watchId = null;
}

export async function isLocationOn(): Promise<boolean> {
  return watchId !== null;
}
