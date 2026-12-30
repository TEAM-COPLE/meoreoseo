import { Platform, TurboModuleRegistry } from 'react-native';
import type * as HealthConnectModule from 'react-native-health-connect';

import type { HealthSession } from './health-import';

/**
 * 안드로이드의 "헬스 커넥트"에서 운동 기록을 읽는다.
 *
 * 삼성 헬스는 기록을 다른 앱에 바로 주지 않고, 휴대폰에 있는 헬스 커넥트라는 저장소에 넣어 준다.
 * (삼성 헬스 → 설정 → 헬스 커넥트에서 켜야 한다.) 갤럭시 워치로 잰 운동도 삼성 헬스를 거쳐 여기로 온다.
 * 멀어서는 읽기만 하고, 사용자가 고른 운동만 저장한다. 읽는 때는 가져오기 화면을 열었을 때뿐이다.
 *
 * 웹에서는 이 파일 대신 health-connect.web.ts 가 쓰인다.
 */

function load(): typeof HealthConnectModule | null {
  // 헬스 커넥트는 Android 9(API 28)부터 쓸 수 있다.
  if (Platform.OS !== 'android' || Number(Platform.Version) < 28) return null;
  // 예전 앱처럼 이 기능이 들어 있지 않은 환경. 없는데 불러오면 앱이 꺼지므로 먼저 확인한다.
  if (!TurboModuleRegistry.get('HealthConnect')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-health-connect') as typeof HealthConnectModule;
  } catch {
    return null;
  }
}

const Health = load();

export const healthSupported = Health !== null;

/** 'missing': 헬스 커넥트가 없거나 오래됐다, 'denied': 운동을 읽을 권한이 없다 */
export type HealthResult =
  | { status: 'ok'; sessions: HealthSession[] }
  | { status: 'missing' | 'denied' };

const PERMISSIONS = [
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'Distance' },
  { accessType: 'read', recordType: 'HeartRate' },
  { accessType: 'read', recordType: 'TotalCaloriesBurned' },
] as const;

/** 헬스 커넥트가 알려 주는 운동 도막 가운데 쉰 시간: 잠깐 멈춤(39), 쉬기(44) */
const PAUSES: ReadonlySet<number> = new Set([39, 44]);

/** 지난 며칠의 운동을 새것부터 읽는다. 권한이 없으면 묻는다. */
export async function readHealthSessions(days: number): Promise<HealthResult> {
  if (!Health) return { status: 'missing' };
  if ((await Health.getSdkStatus()) !== Health.SdkAvailabilityStatus.SDK_AVAILABLE) {
    return { status: 'missing' };
  }
  await Health.initialize();

  const canReadSessions = (list: readonly { recordType: string }[]) =>
    list.some((item) => item.recordType === 'ExerciseSession');
  if (!canReadSessions(await Health.getGrantedPermissions())) {
    const granted = await Health.requestPermission([...PERMISSIONS]);
    if (!canReadSessions(granted)) return { status: 'denied' };
  }

  const startTime = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const sessions: HealthSession[] = [];
  let pageToken: string | undefined;
  do {
    const page = await Health.readRecords('ExerciseSession', {
      timeRangeFilter: { operator: 'after', startTime },
      ascendingOrder: false,
      pageSize: 100,
      ...(pageToken ? { pageToken } : null),
    });
    for (const record of page.records) sessions.push(await readDetail(Health, record));
    pageToken = page.pageToken;
  } while (pageToken);
  return { status: 'ok', sessions };
}

type SessionRecord = HealthConnectModule.RecordResult<'ExerciseSession'>;

/** 운동하는 동안의 거리·심박수·칼로리를 모은다. 허락하지 않은 항목은 비워 둔다. */
async function readDetail(
  health: typeof HealthConnectModule,
  record: SessionRecord,
): Promise<HealthSession> {
  const source = record.metadata?.dataOrigin ?? '';
  const range = {
    timeRangeFilter: {
      operator: 'between' as const,
      startTime: record.startTime,
      endTime: record.endTime,
    },
    // 휴대폰과 워치가 함께 센 걸음 때문에 거리가 두 배가 되지 않도록, 그 운동을 적은 앱의 것만 센다.
    ...(source ? { dataOriginFilter: [source] } : null),
  };
  const [distance, heart, calories] = await Promise.all([
    health.aggregateRecord({ recordType: 'Distance', ...range }).catch(() => null),
    health.aggregateRecord({ recordType: 'HeartRate', ...range }).catch(() => null),
    health.aggregateRecord({ recordType: 'TotalCaloriesBurned', ...range }).catch(() => null),
  ]);
  const startedAt = Date.parse(record.startTime);
  const endedAt = Date.parse(record.endTime);
  const lengthOf = (part: { startTime: string; endTime: string }) =>
    (Date.parse(part.endTime) - Date.parse(part.startTime)) / 1000;
  const paused = (record.segments ?? [])
    .filter((segment) => PAUSES.has(segment.segmentType))
    .reduce((sum, segment) => sum + lengthOf(segment), 0);
  return {
    id: record.metadata?.id ?? `${source}:${record.startTime}`,
    source,
    type: record.exerciseType,
    title: record.title ?? null,
    startedAt,
    endedAt,
    seconds: Math.max(1, (endedAt - startedAt) / 1000 - paused),
    km: distance?.DISTANCE?.inKilometers || null,
    kcal: calories?.ENERGY_TOTAL?.inKilocalories || null,
    avgHr: heart?.BPM_AVG || null,
    maxHr: heart?.BPM_MAX || null,
    laps: (record.laps ?? []).flatMap((lap) => {
      const km = Math.round((lap.length?.inKilometers ?? 0) * 100) / 100;
      const seconds = Math.round(lengthOf(lap));
      return km > 0 && seconds > 0 ? [{ km, seconds }] : [];
    }),
  };
}

/** 헬스 커넥트의 권한 화면을 연다. */
export function openHealthSettings(): void {
  Health?.openHealthConnectSettings();
}
