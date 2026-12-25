import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { BackHandler, Platform } from 'react-native';

import { confirm } from '@/lib/format';

/** 뒤로 간다. 주소로 바로 들어와서 돌아갈 곳이 없으면 운동 화면을 연다. */
export function leaveToWorkouts() {
  if (router.canGoBack()) router.back();
  else router.replace('/workouts');
}

/**
 * 지금 보고 있는 것을 지우고 화면을 떠날 때 쓴다.
 * 지우면 화면이 넘어가기 조금 전에 목록에서 먼저 사라진다. 그때 "찾을 수 없어요"가 번쩍이지 않도록,
 * leaving 이 true 인 동안에는 빈 화면을 보여 준다.
 */
export function useDeleteAndLeave() {
  const [leaving, setLeaving] = useState(false);

  /** remove 가 끝나면 뒤로 간다. 지우지 못했으면 그대로 있고 오류를 던진다. */
  function deleteAndLeave(remove: () => Promise<unknown>): Promise<void> {
    setLeaving(true);
    return remove().then(leaveToWorkouts, (error: unknown) => {
      setLeaving(false);
      throw error;
    });
  }

  return { leaving, deleteAndLeave };
}

/**
 * 저장하지 않은 내용이 있으면 물어보고 나간다. 안드로이드의 뒤로 가기도 똑같이 막는다.
 * 돌려주는 함수를 화면의 "뒤로" 단추에 쓴다.
 */
export function useLeaveGuard(isDirty: () => boolean): () => void {
  const leave = useCallback(async () => {
    if (
      isDirty() &&
      !(await confirm({
        title: '저장하지 않고 나갈까요?',
        message: '지금까지 적은 내용이 사라져요.',
        confirmLabel: '나가기',
        cancelLabel: '계속 적기',
      }))
    ) {
      return;
    }
    leaveToWorkouts();
  }, [isDirty]);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        void leave();
        return true;
      });
      return () => subscription.remove();
    }, [leave]),
  );

  return () => void leave();
}
