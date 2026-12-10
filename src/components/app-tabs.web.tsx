import { Slot } from 'expo-router';

/**
 * 웹에서는 루트 레이아웃의 WebShell(src/components/web-shell.web.tsx)이
 * 모든 화면(탭 + 습관·루틴·리포트·설정)을 감싸는 영구 사이드바/상단바를 제공한다.
 */
export default function AppTabs() {
  return <Slot />;
}
