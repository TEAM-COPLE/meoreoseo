import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Route } from './run-track';

/**
 * 달린 길(위치)을 이 기기에만 보관한다.
 *
 * 달린 길에는 집이나 학교 위치가 드러날 수 있어서 서버로 보내지 않는다.
 * 그래서 다른 기기에서는 거리와 시간만 보이고, 앱을 지우면 길 그림도 함께 사라진다.
 */

const keyOf = (runId: string) => `meoreoseo:run-route:${runId}`;

export async function saveRoute(runId: string, route: Route): Promise<void> {
  if (route.length > 0) await AsyncStorage.setItem(keyOf(runId), JSON.stringify(route));
}

export async function readRoute(runId: string): Promise<Route | null> {
  try {
    const raw = await AsyncStorage.getItem(keyOf(runId));
    const route: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(route) ? (route as Route) : null;
  } catch {
    return null;
  }
}

export async function deleteRoutes(runIds: readonly string[]): Promise<void> {
  if (runIds.length > 0) await AsyncStorage.multiRemove(runIds.map(keyOf)).catch(() => {});
}
