import { requireOptionalNativeModule } from 'expo';
import type * as BatteryModule from 'expo-battery';
import type * as IntentLauncherModule from 'expo-intent-launcher';
import { Platform } from 'react-native';

/**
 * 휴대폰의 "배터리 사용량 최적화"에서 멀어서를 뺀다. (Android)
 *
 * 러닝은 알림을 띄운 채 재므로 앱을 닫아도 이어지지만, 갤럭시처럼 배터리를 아끼려고
 * 오래 켜 둔 앱을 꺼 버리는 휴대폰이 있다. 최적화에서 빼 두면 끊길 일이 줄어든다.
 *
 * 웹에서는 이 파일 대신 battery.web.ts 가 쓰인다.
 */

// 예전 앱처럼 이 기능이 들어 있지 않으면 묻지 않는다.
const supported =
  Platform.OS === 'android' &&
  requireOptionalNativeModule('ExpoBattery') !== null &&
  requireOptionalNativeModule('ExpoIntentLauncher') !== null;

/** 휴대폰이 배터리를 아끼려고 앱을 끌 수 있는 상태인지 */
export async function isBatterySaved(): Promise<boolean> {
  if (!supported) return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Battery = require('expo-battery') as typeof BatteryModule;
    return await Battery.isBatteryOptimizationEnabledAsync();
  } catch {
    return false;
  }
}

/** "배터리 사용량 최적화를 중지할까요?" 창을 띄우고, 닫히면 돌아온다. */
export async function askToSkipBatterySaving(): Promise<void> {
  if (!supported) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Launcher = require('expo-intent-launcher') as typeof IntentLauncherModule;
  try {
    await Launcher.startActivityAsync(
      Launcher.ActivityAction.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
      { data: 'package:com.meoreoseo.app' },
    );
  } catch {
    // 이 창이 없는 휴대폰에서는 앱 목록에서 직접 고르게 한다.
    await Launcher.startActivityAsync(Launcher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
  }
}
