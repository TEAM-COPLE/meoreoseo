import type { InterplanetaryRouteSpec, PlanetId } from '@/lib/space-mission';

/**
 * 지구 저궤도(LEO 400km) / 행성 주차 궤도 출발 기준
 * 실제 NASA 휴스턴 관제센터(CAPCOM · FIDO · GNC · PROP · EECOM · DSN) 우주선 교신 시뮬레이션.
 */

export type SpaceCommsStage =
  | '1단계 · 궤도 출발 점검'
  | '2단계 · 전이 궤도 분사'
  | '3단계 · 심우주 순항 및 DSN'
  | '4단계 · 목적지 접근 및 궤도 포획';

export type SpaceCommsMessage = {
  id: string;
  /** 이 진행률(0~1)에 도달하면 교신이 수신된다 */
  atProgress: number;
  stage: SpaceCommsStage;
  speaker: string;
  en: string;
  ko: string;
  highlight?: boolean;
};

type TransferBurnLabels = {
  burnCode: string;
  burnNameEn: string;
  burnNameKo: string;
  captureCode: string;
  captureNameEn: string;
  captureNameKo: string;
  orbitAltKo: string;
  orbitAltEn: string;
  dsnStation: string;
  dsnStationKo: string;
};

const PARKING_ORBIT_SPEED_KMS: Record<PlanetId, string> = {
  mercury: '3.01 km/s',
  venus: '7.33 km/s',
  earth: '7.66 km/s',
  moon: '1.68 km/s',
  mars: '3.55 km/s',
  jupiter: '42.1 km/s',
  saturn: '25.1 km/s',
  uranus: '15.1 km/s',
  neptune: '16.6 km/s',
};

function labelsForRoute(spec: InterplanetaryRouteSpec): TransferBurnLabels {
  const dest: PlanetId = spec.destination;
  const origin: PlanetId = spec.origin;
  const orbitAltKo = origin === 'earth' ? '지구 저궤도 400km' : `${spec.originBody.name} 주차 궤도`;
  const orbitAltEn = origin === 'earth' ? '400 km Low Earth Orbit' : `${spec.originBody.nameEn} parking orbit`;

  if (dest === 'moon') {
    return {
      burnCode: 'TLI',
      burnNameEn: 'Trans-Lunar Injection',
      burnNameKo: '달 전이 궤도 분사(TLI)',
      captureCode: 'LOI',
      captureNameEn: 'Lunar Orbit Insertion',
      captureNameKo: '달 궤도 진입 분사(LOI)',
      orbitAltKo,
      orbitAltEn,
      dsnStation: 'Goldstone DSS-14',
      dsnStationKo: '골드스톤 심우주국(DSS-14)',
    };
  }
  if (dest === 'mars') {
    return {
      burnCode: 'TMI',
      burnNameEn: 'Trans-Mars Injection',
      burnNameKo: '화성 전이 궤도 분사(TMI)',
      captureCode: 'MOI',
      captureNameEn: 'Mars Orbit Insertion',
      captureNameKo: '화성 궤도 진입 분사(MOI)',
      orbitAltKo,
      orbitAltEn,
      dsnStation: 'Madrid DSS-63',
      dsnStationKo: '마드리드 심우주국(DSS-63)',
    };
  }
  if (dest === 'earth') {
    return {
      burnCode: 'TEI',
      burnNameEn: 'Trans-Earth Injection',
      burnNameKo: '지구 귀환 전이 분사(TEI)',
      captureCode: 'EOI',
      captureNameEn: 'Earth Orbit Capture',
      captureNameKo: '지구 저궤도 포획 분사(EOI)',
      orbitAltKo,
      orbitAltEn,
      dsnStation: 'Canberra DSS-43',
      dsnStationKo: '캔버라 심우주국(DSS-43)',
    };
  }
  return {
    burnCode: 'TPI',
    burnNameEn: `Trans-${spec.destBody.nameEn} Injection`,
    burnNameKo: `${spec.destBody.name} 전이 궤도 분사`,
    captureCode: 'OI',
    captureNameEn: `${spec.destBody.nameEn} Orbit Insertion`,
    captureNameKo: `${spec.destBody.name} 궤도 진입 분사`,
    orbitAltKo,
    orbitAltEn,
    dsnStation: 'Canberra DSS-43',
    dsnStationKo: '캔버라 심우주국(DSS-43)',
  };
}

function formatKmKorean(km: number): string {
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
 * 출발 궤도(LEO 400km / 주차 궤도)에서 목적지 궤도 포획까지의 현실적 관제 교신 타임라인을 생성한다.
 * 초반 궤도 이탈 분사 교신(0초~180초)은 실제 비행 시간(초) 기준으로 배치해 장거리 항해에서도 즉시 실감 있게 수신된다.
 */
export function buildSpaceCommsTimeline(spec: InterplanetaryRouteSpec): SpaceCommsMessage[] {
  const b = labelsForRoute(spec);
  const totalSec = Math.max(600, spec.targetSeconds);
  const pAtSec = (sec: number) => Math.min(0.06, sec / totalSec);
  const halfKmKo = formatKmKorean(Math.round(spec.distanceKm * 0.5));
  const halfKmEn = `${Math.round(spec.distanceKm * 0.5).toLocaleString('en-US')} km`;
  const orbitSpeed = PARKING_ORBIT_SPEED_KMS[spec.origin];

  return [
    // ── 1단계: 궤도 출발 점검 (안전벨트 체결 직후) ──
    {
      id: 'sc-1',
      atProgress: 0,
      stage: '1단계 · 궤도 출발 점검',
      speaker: '휴스턴 CAPCOM → 디스커버리',
      en: `Discovery, Houston on S-band. ${b.orbitAltEn} stable at ${orbitSpeed}. You are GO for ${b.burnNameEn} (${b.burnCode}) to ${spec.destBody.nameEn}.`,
      ko: `디스커버리, 휴스턴 관제센터(S-band). ${b.orbitAltKo}·속도 ${orbitSpeed} 안정. ${spec.destBody.name}행 ${b.burnNameKo} 최종 승인(GO)합니다.`,
    },
    {
      id: 'sc-2',
      atProgress: pAtSec(10),
      stage: '1단계 · 궤도 출발 점검',
      speaker: '사령관(CDR) → 휴스턴 CAPCOM',
      en: `Houston, Discovery copies GO for ${b.burnCode}. Five-point crew harnesses locked, cabin 14.7 PSI, guidance aligned to burn attitude.`,
      ko: `휴스턴, 디스커버리 ${b.burnCode} 승인 확인. 5점식 안전벨트 체결 완료, 선실 14.7 PSI 정상, 분사 자세 정렬 마쳤습니다.`,
    },

    // ── 2단계: 전이 궤도 분사 (실제 초반 20초~150초) ──
    {
      id: 'sc-3',
      atProgress: pAtSec(24),
      stage: '2단계 · 전이 궤도 분사',
      speaker: 'FIDO / PROP → 디스커버리',
      en: `${b.burnCode} ignition confirmed. Three SSME chambers at 100% rated thrust, delta-V climbing cleanly on the ${spec.destBody.nameEn} transfer vector.`,
      ko: `${b.burnCode} 주엔진 점화 확인. SSME 3발 정격 추력 100% 도달, ${spec.destBody.name} 전이 벡터를 따라 델타-V 가속 중입니다.`,
      highlight: true,
    },
    {
      id: 'sc-4',
      atProgress: pAtSec(65),
      stage: '2단계 · 전이 궤도 분사',
      speaker: 'GNC → 디스커버리',
      en: `Guidance nominal, pitch and yaw residuals within 0.08 degrees. Climbing out of ${spec.originBody.nameEn} gravity well.`,
      ko: `유도 항법 정상, 피치·요 편차 0.08도 이내 유지. ${spec.originBody.name} 저궤도 중력권을 벗어나고 있습니다.`,
    },
    {
      id: 'sc-5',
      atProgress: pAtSec(130),
      stage: '2단계 · 전이 궤도 분사',
      speaker: '휴스턴 CAPCOM → 디스커버리',
      en: `MECO — main propulsion cutoff confirmed. Clean insertion onto Hohmann transfer corridor to ${spec.destBody.nameEn}.`,
      ko: `주엔진 정지(MECO) 확인. ${spec.destBody.name}행 호만 전이 궤도에 정확하게 진입했습니다.`,
      highlight: true,
    },

    // ── 3단계: 심우주 순항 및 DSN 통신 ──
    {
      id: 'sc-6',
      atProgress: 0.08,
      stage: '3단계 · 심우주 순항 및 DSN',
      speaker: `${b.dsnStationKo} → 디스커버리`,
      en: `Discovery, ${b.dsnStation} acquires high-gain X-band carrier. Telemetry and star tracker attitude lock nominal.`,
      ko: `디스커버리, ${b.dsnStationKo} 고이득 X-band 신호 포착 완료. 텔레메트리와 별 추적기 자세 고정 모두 정상입니다.`,
    },
    {
      id: 'sc-7',
      atProgress: 0.22,
      stage: '3단계 · 심우주 순항 및 DSN',
      speaker: 'EECOM → 디스커버리',
      en: `Cabin oxygen partial pressure and radiator loop temperatures nominal. Passive thermal control roll verified.`,
      ko: `선실 산소 분압 및 방열판 냉각 루프 온도 정상. 수동 열제어(PTC) 완속 회전 상태 확인했습니다.`,
    },
    {
      id: 'sc-8',
      atProgress: 0.38,
      stage: '3단계 · 심우주 순항 및 DSN',
      speaker: '조종실(PLT) → 휴스턴 CAPCOM',
      en: `Houston, Discovery. ${spec.originBody.nameEn} receding clearly astern, solar arrays and fuel cells holding steady output.`,
      ko: `휴스턴, 디스커버리. 선미 창밖으로 ${spec.originBody.name}이(가) 멀어지고 있으며 연료전지 출력 안정적입니다.`,
    },
    {
      id: 'sc-9',
      atProgress: 0.5,
      stage: '3단계 · 심우주 순항 및 DSN',
      speaker: '휴스턴 FLIGHT → 디스커버리',
      en: `Midpoint milestone passed — ${halfKmEn} from ${spec.originBody.nameEn}. Trajectory within 3.2 km of nominal corridor.`,
      ko: `${spec.originBody.name} 출발 ${halfKmKo} 돌파(중간 지점 통과). 항로 오차 3.2km 이내로 매우 정밀합니다.`,
      highlight: true,
    },
    {
      id: 'sc-10',
      atProgress: 0.66,
      stage: '3단계 · 심우주 순항 및 DSN',
      speaker: 'FIDO → 디스커버리',
      en: `Mid-course correction burn MCC-2 complete with RCS thrusters. Target approach window to ${spec.destBody.nameEn} locked.`,
      ko: `자세제어추진기(RCS)로 중간 궤도 보정(MCC-2) 완료. ${spec.destBody.name} 진입 창에 정확히 정렬되었습니다.`,
    },

    // ── 4단계: 목적지 접근 및 궤도 포획 ──
    {
      id: 'sc-11',
      atProgress: 0.8,
      stage: '4단계 · 목적지 접근 및 궤도 포획',
      speaker: 'NAV → 디스커버리',
      en: `Entering ${spec.destBody.nameEn} sphere of influence. Optical navigation locked onto ${spec.destBody.nameEn} horizon limb.`,
      ko: `${spec.destBody.name} 중력권(SOI) 진입 확인. 광학 항법 카메라가 ${spec.destBody.name} 지평선을 포착했습니다.`,
    },
    {
      id: 'sc-12',
      atProgress: 0.9,
      stage: '4단계 · 목적지 접근 및 궤도 포획',
      speaker: '휴스턴 FLIGHT → 디스커버리',
      en: `Discovery, you are GO for retrograde ${b.captureNameEn} (${b.captureCode}). Pitching 180 degrees to braking attitude.`,
      ko: `디스커버리, ${b.captureNameKo} 승인(GO). 감속 자세로 180도 선회 후 역추진 엔진 점화를 준비하십시오.`,
      highlight: true,
    },
    {
      id: 'sc-13',
      atProgress: 0.96,
      stage: '4단계 · 목적지 접근 및 궤도 포획',
      speaker: 'GNC → 디스커버리',
      en: `${b.captureCode} burn complete. Orbit circularized above ${spec.landingSite}, eccentricity 0.004.`,
      ko: `${b.captureCode} 감속 분사 완료. ${spec.landingSite} 상공 원형 궤도(이심률 0.004) 안착을 확인했습니다.`,
    },
    {
      id: 'sc-14',
      atProgress: 1.0,
      stage: '4단계 · 목적지 접근 및 궤도 포획',
      speaker: '휴스턴 CAPCOM → 디스커버리',
      en: `Welcome to ${spec.destBody.nameEn} orbit, Discovery! Parking orbit established above ${spec.landingSite}. Outstanding mission.`,
      ko: `${spec.destBody.name} 궤도 도착을 환영합니다, 디스커버리! ${spec.landingSite} 상공 주차 궤도 정박을 완료했습니다.`,
      highlight: true,
    },
  ];
}
