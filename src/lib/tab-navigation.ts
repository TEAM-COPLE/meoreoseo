/**
 * 모바일(AppTabs 순환 페이저)에서 외부 화면(예: /note/[id])이 닫힐 때
 * 특정 탭으로 이동하도록 요청하는 경량 이벤트 버스.
 */

export type AppTabPath = '/' | '/todos' | '/calendar' | '/study' | '/notes';

type Listener = (path: AppTabPath) => void;

const listeners = new Set<Listener>();

export function subscribeAppTabRequest(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 현재 마운트된 AppTabs 가 있으면 지정한 탭으로 즉시 전환한다. */
export function requestAppTab(path: AppTabPath): void {
  for (const listener of listeners) {
    listener(path);
  }
}
