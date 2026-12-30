import { requireOptionalNativeModule } from 'expo';
import type * as LocationModule from 'expo-location';
import type * as TaskManagerModule from 'expo-task-manager';
import { Platform } from 'react-native';

import type { Fix } from './run-track';

/**
 * 달리는 동안 휴대폰에서 위치를 받아 온다. (Android)
 *
 * 상태 표시줄에 "러닝을 재고 있어요" 알림을 띄워 두고 받으므로, 화면을 끄거나 다른 앱을 써도 이어진다.
 * 이렇게 하면 "항상 위치 허용" 권한은 필요 없고, "앱 사용 중에만 허용"이면 된다.
 * 위치는 화면 없이 도는 "작업"으로 오기 때문에, 앱의 시작 파일(index.ts)에서 이 파일을 먼저 불러와야 한다.
 *
 * 웹에서는 이 파일 대신 run-location.web.ts 가 쓰인다.
 */

/** 위치를 받지 못하는 까닭 */
export type LocationProblem = 'denied' | 'coarse' | 'off' | 'unsupported';

/** 화면을 꺼도 계속 잴 수 있는지 */
export const TRACKS_WITH_SCREEN_OFF = true;

const TASK_NAME = 'meoreoseo-run-location';

function load(): { Location: typeof LocationModule; TaskManager: typeof TaskManagerModule } | null {
  // 예전 앱처럼 이 기능이 들어 있지 않은 환경에서 앱이 죽지 않게 한다.
  if (
    Platform.OS !== 'android' ||
    requireOptionalNativeModule('ExpoLocation') === null ||
    requireOptionalNativeModule('ExpoTaskManager') === null
  ) {
    return null;
  }
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    return {
      Location: require('expo-location') as typeof LocationModule,
      TaskManager: require('expo-task-manager') as typeof TaskManagerModule,
    };
    /* eslint-enable @typescript-eslint/no-require-imports */
  } catch {
    return null;
  }
}

const modules = load();

export const locationSupported = modules !== null;

function toFix(location: LocationModule.LocationObject): Fix {
  return {
    lat: location.coords.latitude,
    lng: location.coords.longitude,
    at: location.timestamp,
    accuracy: location.coords.accuracy,
  };
}

modules?.TaskManager.defineTask<{ locations?: LocationModule.LocationObject[] }>(
  TASK_NAME,
  async ({ data, error }) => {
    if (error || !data?.locations) return;
    const { receiveFixes } = await import('./live-run');
    // 재고 있는 러닝이 없는데 위치가 오면(저장한 것을 읽지 못했을 때) 배터리를 쓰지 않도록 그만 받는다.
    if (!(await receiveFixes(data.locations.map(toFix)))) await stopLocation();
  },
);

/** 위치를 받을 수 있는지 확인한다. 처음이면 권한을 묻는다. 받을 수 있으면 null, 아니면 까닭을 돌려준다. */
export async function askLocation(): Promise<LocationProblem | null> {
  if (!modules) return 'unsupported';
  const { Location } = modules;
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) return 'denied';
  // "대략적인 위치"는 몇 km 씩 어긋나서 거리를 잴 수 없다.
  if (permission.android?.accuracy === 'coarse') return 'coarse';
  return (await Location.hasServicesEnabledAsync()) ? null : 'off';
}

/** 위치를 받기 시작한다. 앱을 보고 있을 때만 시작할 수 있다. */
export async function startLocation(): Promise<void> {
  if (!modules) return;
  const { Location } = modules;
  await Location.startLocationUpdatesAsync(TASK_NAME, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 2000,
    distanceInterval: 0,
    // 화면이 꺼져 있을 때는 10초치씩 모아서 받는다. 앱을 자주 깨우지 않아 배터리를 아낀다.
    deferredUpdatesInterval: 10_000,
    foregroundService: {
      notificationTitle: '러닝을 재고 있어요',
      notificationBody: '눌러서 달린 거리와 시간을 보세요.',
      notificationColor: '#3B5BDB',
    },
  });
}

export async function stopLocation(): Promise<void> {
  if (!modules) return;
  if (await modules.Location.hasStartedLocationUpdatesAsync(TASK_NAME)) {
    await modules.Location.stopLocationUpdatesAsync(TASK_NAME);
  }
}

/** 앱을 다시 열었을 때 위치를 받고 있는지 */
export async function isLocationOn(): Promise<boolean> {
  return modules ? modules.Location.hasStartedLocationUpdatesAsync(TASK_NAME) : false;
}
