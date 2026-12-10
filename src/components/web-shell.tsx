import type { PropsWithChildren } from 'react';

/**
 * 네이티브(iOS·Android)에서는 별도 웹 셸이 필요 없으므로 자식을 그대로 통과시킨다.
 * 웹 구현은 web-shell.web.tsx 에 있다.
 */
export function WebShell({ children }: PropsWithChildren<{ enabled: boolean }>) {
  return <>{children}</>;
}
