/**
 * 모바일 하단 탭 바(AppTabs)의 스크롤 연동 표시/숨김 상태를 공유하는 경량 스토어.
 * 아래로 스크롤하면 숨기고, 위로 스크롤하거나 탭을 전환하면 다시 표시한다.
 */

type Listener = (visible: boolean) => void;

let tabBarVisible = true;
const listeners = new Set<Listener>();

export function getTabBarVisible(): boolean {
  return tabBarVisible;
}

export function setTabBarVisible(visible: boolean): void {
  if (tabBarVisible === visible) return;
  tabBarVisible = visible;
  for (const listener of listeners) {
    listener(visible);
  }
}

export function subscribeTabBarVisibility(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
