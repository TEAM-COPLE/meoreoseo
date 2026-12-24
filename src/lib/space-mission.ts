import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

export type PlanetId =
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'moon'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

export type SpaceDestinationId = PlanetId;

export const ALL_PLANET_IDS: readonly PlanetId[] = [
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
];

export type SolarBody = {
  id: PlanetId;
  name: string;
  nameEn: string;
  missionCode: string;
  landingSite: string;
  /** 태양으로부터의 평균 공전 반지름 (km) */
  sunDistanceKm: number;
  distanceLabel: string;
  description: string;
  accentColor: string;
  arrivalBg: string;
};

export const SOLAR_BODIES: readonly SolarBody[] = [
  {
    id: 'mercury',
    name: '수성',
    nameEn: 'Mercury',
    missionCode: 'BEPI-II',
    landingSite: '칼로리스 분지 궤도 (Caloris Basin)',
    sunDistanceKm: 57_900_000,
    distanceLabel: '태양에서 5,790만 km',
    description: '태양에 가장 가까운 암석 행성',
    accentColor: '#A1A1AA',
    arrivalBg: '#27272A',
  },
  {
    id: 'venus',
    name: '금성',
    nameEn: 'Venus',
    missionCode: 'AKATSUKI-II',
    landingSite: '상층 구름 궤도 (55km Cloud Deck)',
    sunDistanceKm: 108_200_000,
    distanceLabel: '태양에서 1억 820만 km',
    description: '황금빛 황산 구름의 행성',
    accentColor: '#F59E0B',
    arrivalBg: '#78350F',
  },
  {
    id: 'earth',
    name: '지구',
    nameEn: 'Earth',
    missionCode: 'HOME-RETURN',
    landingSite: '지구 저궤도 (LEO 400km)',
    sunDistanceKm: 149_600_000,
    distanceLabel: '태양에서 1억 4,960만 km',
    description: '푸른 행성 · 지구 저궤도 우주정거장',
    accentColor: '#3B82F6',
    arrivalBg: '#1E3A8A',
  },
  {
    id: 'moon',
    name: '달',
    nameEn: 'Moon',
    missionCode: 'ARTEMIS-IV',
    landingSite: '고요의 바다 (Mare Tranquillitatis)',
    sunDistanceKm: 149_600_000,
    distanceLabel: '지구에서 384,400 km',
    description: '아르테미스 유인 달 탐사',
    accentColor: '#38BDF8',
    arrivalBg: '#0F172A',
  },
  {
    id: 'mars',
    name: '화성',
    nameEn: 'Mars',
    missionCode: 'ARES-I',
    landingSite: '예제로 크레이터 (Jezero Crater)',
    sunDistanceKm: 204_200_000, // 지구 최근접 기준 5,460만 km
    distanceLabel: '지구 최근접 5,460만 km',
    description: '아레스 유인 화성 탐사',
    accentColor: '#F97316',
    arrivalBg: '#9A3412',
  },
  {
    id: 'jupiter',
    name: '목성',
    nameEn: 'Jupiter',
    missionCode: 'EUROPA-IX',
    landingSite: '유로파 · 목성 궤도 (Europa Orbit)',
    sunDistanceKm: 737_600_000,
    distanceLabel: '태양에서 7억 7,850만 km',
    description: '태양계 최대 거대 가스 행성',
    accentColor: '#D97706',
    arrivalBg: '#7C2D12',
  },
  {
    id: 'saturn',
    name: '토성',
    nameEn: 'Saturn',
    missionCode: 'CASSINI-II',
    landingSite: '타이탄 · 토성 고리 궤도 (Titan Orbit)',
    sunDistanceKm: 1_349_600_000,
    distanceLabel: '태양에서 14억 3,400만 km',
    description: '얼음 고리를 품은 가스 행성',
    accentColor: '#EAB308',
    arrivalBg: '#713F12',
  },
  {
    id: 'uranus',
    name: '천왕성',
    nameEn: 'Uranus',
    missionCode: 'VOYAGER-U',
    landingSite: '천왕성 극궤도 (Polar Orbit)',
    sunDistanceKm: 2_749_600_000,
    distanceLabel: '태양에서 28억 7,100만 km',
    description: '청록색 얼음 거인',
    accentColor: '#22D3EE',
    arrivalBg: '#164E63',
  },
  {
    id: 'neptune',
    name: '해왕성',
    nameEn: 'Neptune',
    missionCode: 'TRITON-X',
    landingSite: '트리톤 · 해왕성 궤도 (Triton Orbit)',
    sunDistanceKm: 4_449_600_000,
    distanceLabel: '태양에서 44억 9,500만 km',
    description: '태양계 최외곽 푸른 행성',
    accentColor: '#3B82F6',
    arrivalBg: '#1E3A8A',
  },
];

export const SOLAR_BODY_MAP: Record<PlanetId, SolarBody> = SOLAR_BODIES.reduce(
  (acc, body) => {
    acc[body.id] = body;
    return acc;
  },
  {} as Record<PlanetId, SolarBody>,
);

export type MissionMilestone = {
  at: number; // 0 ~ 1
  phase: string;
  callsign: string;
  message: string;
};

export type InterplanetaryRouteSpec = {
  origin: PlanetId;
  destination: PlanetId;
  originBody: SolarBody;
  destBody: SolarBody;
  missionCode: string;
  landingSite: string;
  distanceKm: number;
  targetSeconds: number;
  accentColor: string;
  arrivalBg: string;
  milestones: readonly MissionMilestone[];
};

function formatKmShort(km: number): string {
  if (km >= 100_000_000) {
    const eok = km / 100_000_000;
    return `${eok.toFixed(eok >= 10 ? 0 : 1)}억 km`;
  }
  if (km >= 10_000) {
    return `${Math.round(km / 10_000).toLocaleString('ko-KR')}만 km`;
  }
  return `${km.toLocaleString('ko-KR')} km`;
}

/**
 * 출발 천체(origin)에서 도착 천체(destination)까지의 현실적 거리·소요 시간·관제 마일스톤을 계산한다.
 */
export function buildInterplanetaryRoute(
  origin: PlanetId,
  destination: PlanetId,
): InterplanetaryRouteSpec {
  const safeDest: PlanetId =
    origin === destination ? (origin === 'moon' ? 'mars' : 'moon') : destination;
  const originBody = SOLAR_BODY_MAP[origin];
  const destBody = SOLAR_BODY_MAP[safeDest];

  const isEarthMoon =
    (origin === 'earth' && safeDest === 'moon') ||
    (origin === 'moon' && safeDest === 'earth');

  let distanceKm: number;
  let targetSeconds: number;

  if (isEarthMoon) {
    distanceKm = 384_400;
    targetSeconds = 72 * 60 * 60; // 실제 아폴로·아르테미스 72시간 (3일)
  } else {
    distanceKm = Math.max(
      12_000_000,
      Math.abs(destBody.sunDistanceKm - originBody.sunDistanceKm),
    );
    // 내행성 구간 ~15.2 km/s, 외행성 장거리 구간은 중력도움 고속선(최대 ~66 km/s)
    const cruiseKmS =
      distanceKm <= 100_000_000
        ? 15.2
        : distanceKm <= 700_000_000
          ? 40.8
          : distanceKm <= 1_500_000_000
            ? 46.3
            : distanceKm <= 3_000_000_000
              ? 60.2
              : 66.4;
    const rawHours = Math.max(24, Math.round(distanceKm / cruiseKmS / 3600));
    targetSeconds = rawHours * 3600;
  }

  const halfLabel = formatKmShort(Math.round(distanceKm * 0.5));
  const totalLabel = formatKmShort(distanceKm);

  const milestones: readonly MissionMilestone[] = [
    {
      at: 0,
      phase: '발사 대기',
      callsign: 'HOUSTON',
      message: `${originBody.name} 기지 최종 점검 완료. ${destBody.name}행 전이 창 개방(GO).`,
    },
    {
      at: 0.14,
      phase: `${destBody.name} 전이 궤도`,
      callsign: 'CAPCOM',
      message: `${originBody.name} 중력권 이탈! 호만 전이 궤도에 올라 ${destBody.name}으로 항해를 시작합니다.`,
    },
    {
      at: 0.34,
      phase: '심우주 순항',
      callsign: 'DSN',
      message: `심우주 통신망(DSN) 신호 양호. ${originBody.name}이(가) 뒤로 멀어지고 있어요.`,
    },
    {
      at: 0.5,
      phase: '중간 지점 돌파',
      callsign: 'HOUSTON',
      message: `${halfLabel} 돌파! ${originBody.name} → ${destBody.name} 구간의 정확히 절반을 넘었습니다.`,
    },
    {
      at: 0.75,
      phase: '궤도 미세 보정 (TCM)',
      callsign: 'NAV',
      message: `${destBody.name} 접근 궤도 보정 완료. 정면에서 ${destBody.name}이(가) 선명하게 보입니다.`,
    },
    {
      at: 0.9,
      phase: `${destBody.name} 궤도 포획`,
      callsign: 'FLIGHT',
      message: `역추진 엔진 점화! ${destBody.name} 중력권 포획 및 착륙 준비에 들어갑니다.`,
    },
    {
      at: 1,
      phase: `${destBody.name} 도착 완료`,
      callsign: 'HOUSTON',
      message: `${destBody.landingSite} 도착! ${originBody.name}에서 ${destBody.name}까지 ${totalLabel} 여정을 완주했습니다!`,
    },
  ];

  return {
    origin,
    destination: safeDest,
    originBody,
    destBody,
    missionCode: destBody.missionCode,
    landingSite: destBody.landingSite,
    distanceKm,
    targetSeconds,
    accentColor: destBody.accentColor,
    arrivalBg: destBody.arrivalBg,
    milestones,
  };
}

/** 진행률(0~1)에 따른 현실적인 우주선 속도(km/s)를 계산한다. */
export function computeSpacecraftVelocityKmS(
  route: InterplanetaryRouteSpec,
  progress: number,
  running: boolean,
): number {
  if (!running || progress >= 1) return 0;
  const p = Math.max(0, Math.min(1, progress));
  const isEarthMoon =
    (route.origin === 'earth' && route.destination === 'moon') ||
    (route.origin === 'moon' && route.destination === 'earth');

  if (isEarthMoon) {
    // 지구 저궤도(LEO) 출발 기준: 초기 궤도속도 7.66 km/s -> TLI 가속 10.9 km/s -> 달 전이 감속 -> 달 궤도 포획 1.6 km/s
    if (p < 0.03) return 7.66 + (p / 0.03) * 3.24;
    if (p < 0.18) return 10.9 - ((p - 0.03) / 0.15) * 8.5;
    if (p < 0.86) return 2.4 - ((p - 0.18) / 0.68) * 1.3;
    return Math.max(1.1, 1.65 - ((p - 0.86) / 0.14) * 0.55);
  }
  const avgSpeed = route.distanceKm / route.targetSeconds;
  const peakCruise = Math.max(12.2, Math.min(68, avgSpeed * 1.12));
  const lateCruise = Math.max(8.4, peakCruise * 0.84);
  if (p < 0.04) return 7.66 + (p / 0.04) * (peakCruise - 7.66);
  if (p < 0.88) return peakCruise - ((p - 0.04) / 0.84) * (peakCruise - lateCruise);
  return Math.max(2.4, lateCruise - ((p - 0.88) / 0.12) * (lateCruise - 2.4));
}

export function currentMilestoneFor(
  spec: InterplanetaryRouteSpec,
  progress: number,
): MissionMilestone {
  let latest = spec.milestones[0];
  for (const m of spec.milestones) {
    if (progress + 0.0001 >= m.at) {
      latest = m;
    }
  }
  return latest;
}

export type RouteProgress = {
  accumulatedSeconds: number;
  sessionsCount: number;
  lastSavedAt: string | null;
};

export type ActiveSpaceSession = {
  startedAt: number | null;
  origin: PlanetId;
  destination: PlanetId;
};

export type SpaceMissionStore = {
  /** 현재 우주선이 정박 중인 천체 (도착하면 이 위치가 자동으로 갱신됨) */
  currentBody: PlanetId;
  /** 현재 선택한 목표 행성 */
  selectedDestination: PlanetId;
  /** 구간별(`origin->destination`) 저장된 진행도 */
  routes: Record<string, RouteProgress>;
  /** 행성별 누적 착륙/도착 횟수 */
  visitedCounts: Record<PlanetId, number>;
  /** 현재 비행 중인 세션 스냅샷 (모달 재오픈·앱 재시작 시에도 항로·도착 상태 유지) */
  activeSession?: ActiveSpaceSession | null;
};

const STORAGE_KEY = 'meoreoseo:space_mission_v2';
const VALID_PLANET_SET = new Set<string>(ALL_PLANET_IDS);

function createEmptyVisited(): Record<PlanetId, number> {
  return {
    mercury: 0,
    venus: 0,
    earth: 0,
    moon: 0,
    mars: 0,
    jupiter: 0,
    saturn: 0,
    uranus: 0,
    neptune: 0,
  };
}

const DEFAULT_STORE: SpaceMissionStore = {
  currentBody: 'earth',
  selectedDestination: 'moon',
  routes: {},
  visitedCounts: createEmptyVisited(),
  activeSession: null,
};

export function routeKeyOf(origin: PlanetId, destination: PlanetId): string {
  return `${origin}->${destination}`;
}

const listeners = new Set<(store: SpaceMissionStore) => void>();
let cachedStore: SpaceMissionStore = DEFAULT_STORE;
let loaded = false;

function parseStore(raw: string | null): SpaceMissionStore {
  if (!raw) return DEFAULT_STORE;
  try {
    const parsed = JSON.parse(raw) as Partial<SpaceMissionStore>;
    const currentBody: PlanetId =
      typeof parsed.currentBody === 'string' && VALID_PLANET_SET.has(parsed.currentBody)
        ? (parsed.currentBody as PlanetId)
        : 'earth';
    let selectedDestination: PlanetId =
      typeof parsed.selectedDestination === 'string' &&
      VALID_PLANET_SET.has(parsed.selectedDestination)
        ? (parsed.selectedDestination as PlanetId)
        : currentBody === 'moon'
          ? 'mars'
          : 'moon';
    if (selectedDestination === currentBody) {
      selectedDestination = currentBody === 'moon' ? 'mars' : 'moon';
    }
    const visitedCounts = createEmptyVisited();
    if (parsed.visitedCounts && typeof parsed.visitedCounts === 'object') {
      for (const id of ALL_PLANET_IDS) {
        const val = parsed.visitedCounts[id];
        if (typeof val === 'number' && Number.isFinite(val)) {
          visitedCounts[id] = Math.max(0, Math.round(val));
        }
      }
    }
    const routes: Record<string, RouteProgress> = {};
    if (parsed.routes && typeof parsed.routes === 'object') {
      for (const [k, v] of Object.entries(parsed.routes)) {
        if (v && typeof v === 'object') {
          routes[k] = {
            accumulatedSeconds:
              typeof v.accumulatedSeconds === 'number' && Number.isFinite(v.accumulatedSeconds)
                ? Math.max(0, v.accumulatedSeconds)
                : 0,
            sessionsCount:
              typeof v.sessionsCount === 'number' && Number.isFinite(v.sessionsCount)
                ? Math.max(0, v.sessionsCount)
                : 0,
            lastSavedAt: typeof v.lastSavedAt === 'string' ? v.lastSavedAt : null,
          };
        }
      }
    }
    let activeSession: ActiveSpaceSession | null = null;
    if (parsed.activeSession && typeof parsed.activeSession === 'object') {
      const rawSession = parsed.activeSession as Partial<ActiveSpaceSession>;
      if (
        typeof rawSession.origin === 'string' &&
        VALID_PLANET_SET.has(rawSession.origin) &&
        typeof rawSession.destination === 'string' &&
        VALID_PLANET_SET.has(rawSession.destination) &&
        rawSession.origin !== rawSession.destination
      ) {
        activeSession = {
          startedAt:
            typeof rawSession.startedAt === 'number' && Number.isFinite(rawSession.startedAt)
              ? rawSession.startedAt
              : null,
          origin: rawSession.origin as PlanetId,
          destination: rawSession.destination as PlanetId,
        };
      }
    }
    return { currentBody, selectedDestination, routes, visitedCounts, activeSession };
  } catch {
    return DEFAULT_STORE;
  }
}

function broadcast(next: SpaceMissionStore) {
  cachedStore = next;
  listeners.forEach((fn) => fn(next));
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
}

export function useSpaceMissionStore() {
  const [store, setStore] = useState<SpaceMissionStore>(cachedStore);

  useEffect(() => {
    listeners.add(setStore);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem(STORAGE_KEY)
        .then((raw) => {
          cachedStore = parseStore(raw);
          listeners.forEach((fn) => fn(cachedStore));
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(setStore);
    };
  }, []);

  const setSelectedDestination = useCallback((dest: PlanetId) => {
    if (dest === cachedStore.currentBody) return;
    broadcast({ ...cachedStore, selectedDestination: dest });
  }, []);

  /**
   * 진행 중인 미완료 항해 데이터를 초기화하고 출발 궤도(0%)에서 새 목적지 경로로 전환한다.
   * (행성 방문 기록과 공부 기록은 그대로 유지된다.)
   */
  const switchDestinationAndReset = useCallback((dest: PlanetId) => {
    if (dest === cachedStore.currentBody) return;
    broadcast({
      ...cachedStore,
      selectedDestination: dest,
      routes: {},
      activeSession: null,
    });
  }, []);

  const setActiveSession = useCallback((session: ActiveSpaceSession | null) => {
    const prev = cachedStore.activeSession ?? null;
    if (
      prev === session ||
      (prev &&
        session &&
        prev.startedAt === session.startedAt &&
        prev.origin === session.origin &&
        prev.destination === session.destination)
    ) {
      return;
    }
    broadcast({ ...cachedStore, activeSession: session });
  }, []);

  /** 현재 구간의 진행도를 저장한다. 100% 도착 시 현재 정박 행성(currentBody)을 도착 행성으로 자동 이동한다. */
  const saveProgress = useCallback(
    (origin: PlanetId, destination: PlanetId, addedSeconds: number): { arrivedNow: boolean } => {
      if (addedSeconds <= 0) return { arrivedNow: false };
      const spec = buildInterplanetaryRoute(origin, destination);
      const key = routeKeyOf(origin, destination);
      const prev = cachedStore.routes[key] ?? {
        accumulatedSeconds: 0,
        sessionsCount: 0,
        lastSavedAt: null,
      };
      const nextSeconds = Math.min(
        spec.targetSeconds,
        prev.accumulatedSeconds + Math.round(addedSeconds),
      );
      const arrivedNow = nextSeconds >= spec.targetSeconds;

      if (arrivedNow) {
        // 도착 완료 → 현재 정박 위치를 도착 행성으로 옮기고, 다음 추천 목적지를 자동 선택한다.
        const nextRoutes = { ...cachedStore.routes };
        delete nextRoutes[key];
        const nextOrder: readonly PlanetId[] = [
          'moon',
          'mars',
          'venus',
          'mercury',
          'jupiter',
          'saturn',
          'uranus',
          'neptune',
          'earth',
        ];
        const nextIdx = (nextOrder.indexOf(destination) + 1) % nextOrder.length;
        const nextSuggested =
          nextOrder[nextIdx] === destination ? 'earth' : nextOrder[nextIdx];
        broadcast({
          currentBody: destination,
          selectedDestination: nextSuggested,
          routes: nextRoutes,
          visitedCounts: {
            ...cachedStore.visitedCounts,
            [destination]: (cachedStore.visitedCounts[destination] ?? 0) + 1,
          },
          activeSession: null,
        });
        return { arrivedNow: true };
      }

      broadcast({
        ...cachedStore,
        activeSession: null,
        routes: {
          ...cachedStore.routes,
          [key]: {
            accumulatedSeconds: nextSeconds,
            sessionsCount: prev.sessionsCount + 1,
            lastSavedAt: new Date().toISOString(),
          },
        },
      });
      return { arrivedNow: false };
    },
    [],
  );

  /** 현재 선택한 구간의 저장된 진행도를 초기화한다. */
  const resetCurrentRoute = useCallback((origin: PlanetId, destination: PlanetId) => {
    const key = routeKeyOf(origin, destination);
    const nextRoutes = { ...cachedStore.routes };
    delete nextRoutes[key];
    broadcast({ ...cachedStore, routes: nextRoutes });
  }, []);

  /** 현재 정박 위치를 지구 기지로 복귀시킨다(진행 중이 아닐 때). */
  const returnToEarthBase = useCallback(() => {
    broadcast({
      ...cachedStore,
      currentBody: 'earth',
      selectedDestination: 'moon',
      routes: {},
      activeSession: null,
    });
  }, []);

  return {
    store,
    setSelectedDestination,
    switchDestinationAndReset,
    setActiveSession,
    saveProgress,
    resetCurrentRoute,
    returnToEarthBase,
  };
}
