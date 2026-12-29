import { requireOptionalNativeModule } from 'expo';
import type * as TaskManagerModule from 'expo-task-manager';
import { Platform } from 'react-native';

import { listenToResponses, registerResponseTask } from './notifications';
import { readPressedAction } from './reminder-actions';

/**
 * 알림 버튼을 눌렀다는 소식을 받는 곳. 앱의 시작 파일(index.ts)에서 가장 먼저 불러온다.
 *
 * 소식은 두 길로 온다.
 * - 앱이 켜져 있을 때: 휴대폰이 앱에 바로 알려 준다.
 * - 앱을 보고 있지 않거나 꺼져 있을 때(Android): 휴대폰이 화면 없이 앱을 잠깐 깨워 아래의 "작업"을 돌린다.
 *   화면이 없으므로, 작업은 화면 파일이 아니라 여기서 미리 정해 두어야 한다.
 * 두 길로 함께 와도 notification-actions.ts 가 한 번만 처리한다.
 */

const TASK_NAME = 'meoreoseo-notification-action';

async function onResponse(response: unknown): Promise<void> {
  const pressed = readPressedAction(response);
  if (!pressed) return;
  // 버튼을 눌렀을 때만 필요한 코드라서 그때 불러온다. 앱이 켜지는 속도를 늦추지 않는다.
  const { runPressedAction } = await import('./notification-actions');
  await runPressedAction(pressed);
}

listenToResponses((response) => void onResponse(response).catch(() => {}));

// 예전 앱처럼 이 기능이 들어 있지 않은 환경에서는 건너뛴다. 그때는 앱이 켜져 있을 때만 버튼이 동작한다.
if (Platform.OS === 'android' && requireOptionalNativeModule('ExpoTaskManager') !== null) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require('expo-task-manager') as typeof TaskManagerModule;
    TaskManager.defineTask(TASK_NAME, ({ data }) => onResponse(data));
    registerResponseTask(TASK_NAME);
  } catch {
    // 등록하지 못해도 앱은 그대로 쓸 수 있다.
  }
}
