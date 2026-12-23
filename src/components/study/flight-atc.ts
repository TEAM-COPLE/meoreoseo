import type { FlightRoute } from './flight-routes';

/**
 * 비행 타이머용 실시간 항공 관제(ATC) 무선 교신 시뮬레이션 데이터.
 * 실제 인천국제공항(RKSI T2) 및 전 세계 주요 공항의 운항 절차(Delivery → Ramp → Ground → Tower
 * → Departure → ACC/FIR → Approach → Tower → Ground)와 B777-300ER(Heavy) 조종실 콜아웃을 반영한다.
 */

export type AtcStage =
  | '1단계 · 비행 전 허가 및 텍싱'
  | '2단계 · 활주로 정렬 및 이륙'
  | '3단계 · 초기 상승 및 순항'
  | '4단계 · 강하 및 접근'
  | '5단계 · 최종 착륙 및 게이트 이동';

export type AtcMessage = {
  id: string;
  /** 이 진행률(0~1)에 도달하면 교신이 수신된다 */
  atProgress: number;
  stage: AtcStage;
  speaker: string;
  en: string;
  ko: string;
  highlight?: boolean;
  /** 지상 택싱(푸시백·유도로 이동·게이트 이동) 단계 교신 여부 */
  isTaxi?: boolean;
};

/** 택싱 포함 시 이륙 전 지상 활주 시간(초) 및 착륙 후 게이트 이동 시간(초) */
export const TAXI_OUT_SECONDS = 10 * 60;
export const TAXI_IN_SECONDS = 5 * 60;

/** 기본 비율 상수 */
export const TAXI_OUT_END_PROGRESS = 0.165;
export const TAXI_IN_START_PROGRESS = 0.975;

/** 5단계(최종 착륙 접근) 시작 공중 진행률 — ATC 5단계와 3D 비행기 잠금 경계 공통 기준 */
export const LANDING_APPROACH_AIR_PROGRESS = 0.87;

const TAKEOFF_FIRST_RAW = 0.118;
const CRUISE_START_RAW = 0.265;
const LANDING_START_RAW = 0.87;

/**
 * 실제 비행 시간(초)과 택싱 포함 여부에 따른 이륙·초기 상승 안정화 소요 시간(초).
 * - 바로 이륙: 이륙 허가 → 80노트 → V1/Rotate → 초기 상승(2,800ft)까지 약 75초
 * - 택싱 포함: 활주로 이륙 후 초기 상승 안정화(2,800ft)까지 약 60초
 */
export function getTakeoffStabilizeSeconds(
  flightSeconds: number,
  includeTaxiing: boolean,
): number {
  const target = includeTaxiing ? 60 : 75;
  return Math.max(30, Math.min(target, Math.round(flightSeconds * 0.12)));
}

type AirportAtcProfile = {
  controlEn: string;
  controlKo: string;
  controlFreq: string;
  approachEn: string;
  approachKo: string;
  approachFreq: string;
  towerEn: string;
  towerKo: string;
  towerFreq: string;
  groundEn: string;
  groundKo: string;
  groundFreq: string;
  runway: string;
  star: string;
  starWaypoint: string;
  directWaypoint: string;
  exitTaxiway: string;
  taxiRoute: string;
  gate: string;
  usesInHg?: boolean;
};

const AIRPORT_ATC_PROFILES: Record<string, AirportAtcProfile> = {
  CJU: {
    controlEn: 'Incheon Control',
    controlKo: '인천 지역관제소',
    controlFreq: '124.525',
    approachEn: 'Jeju Approach',
    approachKo: '제주 접근관제소',
    approachFreq: '121.200',
    towerEn: 'Jeju Tower',
    towerKo: '제주 관제탑',
    towerFreq: '118.200',
    groundEn: 'Jeju Ground',
    groundKo: '제주 지상관제소',
    groundFreq: '121.900',
    runway: '07',
    star: 'DOTOL 1A',
    starWaypoint: 'DOTOL',
    directWaypoint: 'MAKET',
    exitTaxiway: 'G3',
    taxiRoute: 'Golf, Papa',
    gate: '7',
  },
  NRT: {
    controlEn: 'Tokyo Control',
    controlKo: '도쿄 지역관제소',
    controlFreq: '132.300',
    approachEn: 'Tokyo Approach',
    approachKo: '도쿄 접근관제소',
    approachFreq: '124.400',
    towerEn: 'Narita Tower',
    towerKo: '나리타 관제탑',
    towerFreq: '118.200',
    groundEn: 'Narita Ground',
    groundKo: '나리타 지상관제소',
    groundFreq: '121.950',
    runway: '34L',
    star: 'BLUES 1',
    starWaypoint: 'SYOYU',
    directWaypoint: 'CVC',
    exitTaxiway: 'A4',
    taxiRoute: 'Alpha, Echo 3',
    gate: '25',
  },
  HND: {
    controlEn: 'Tokyo Control',
    controlKo: '도쿄 지역관제소',
    controlFreq: '132.300',
    approachEn: 'Tokyo Approach',
    approachKo: '도쿄 접근관제소',
    approachFreq: '119.100',
    towerEn: 'Tokyo Tower',
    towerKo: '하네다 관제탑',
    towerFreq: '118.100',
    groundEn: 'Tokyo Ground',
    groundKo: '하네다 지상관제소',
    groundFreq: '121.700',
    runway: '34L',
    star: 'ARLONE',
    starWaypoint: 'ARLONE',
    directWaypoint: 'XAC',
    exitTaxiway: 'A6',
    taxiRoute: 'Alpha, Tango',
    gate: '114',
  },
  KIX: {
    controlEn: 'Fukuoka Control',
    controlKo: '후쿠오카 지역관제소',
    controlFreq: '133.500',
    approachEn: 'Kansai Approach',
    approachKo: '간사이 접근관제소',
    approachFreq: '120.250',
    towerEn: 'Kansai Tower',
    towerKo: '간사이 관제탑',
    towerFreq: '118.200',
    groundEn: 'Kansai Ground',
    groundKo: '간사이 지상관제소',
    groundFreq: '121.600',
    runway: '06R',
    star: 'ALISA',
    starWaypoint: 'ALISA',
    directWaypoint: 'MAIKO',
    exitTaxiway: 'A5',
    taxiRoute: 'Alpha, Bravo',
    gate: '17',
  },
  FUK: {
    controlEn: 'Fukuoka Control',
    controlKo: '후쿠오카 지역관제소',
    controlFreq: '133.500',
    approachEn: 'Fukuoka Approach',
    approachKo: '후쿠오카 접근관제소',
    approachFreq: '119.650',
    towerEn: 'Fukuoka Tower',
    towerKo: '후쿠오카 관제탑',
    towerFreq: '118.400',
    groundEn: 'Fukuoka Ground',
    groundKo: '후쿠오카 지상관제소',
    groundFreq: '121.700',
    runway: '16',
    star: 'MALTS',
    starWaypoint: 'MALTS',
    directWaypoint: 'DGC',
    exitTaxiway: 'W5',
    taxiRoute: 'Whiskey, Juliet',
    gate: '54',
  },
  TPE: {
    controlEn: 'Taipei Control',
    controlKo: '타이베이 지역관제소',
    controlFreq: '126.700',
    approachEn: 'Taipei Approach',
    approachKo: '타이베이 접근관제소',
    approachFreq: '125.100',
    towerEn: 'Taoyuan Tower',
    towerKo: '타오위안 관제탑',
    towerFreq: '118.700',
    groundEn: 'Taoyuan Ground',
    groundKo: '타오위안 지상관제소',
    groundFreq: '121.700',
    runway: '05L',
    star: 'TONGA 2A',
    starWaypoint: 'TONGA',
    directWaypoint: 'BORDO',
    exitTaxiway: 'N4',
    taxiRoute: 'November, Papa',
    gate: 'D4',
  },
  HKG: {
    controlEn: 'Hong Kong Radar',
    controlKo: '홍콩 레이더관제소',
    controlFreq: '127.100',
    approachEn: 'Hong Kong Approach',
    approachKo: '홍콩 접근관제소',
    approachFreq: '119.100',
    towerEn: 'Hong Kong Tower',
    towerKo: '홍콩 관제탑',
    towerFreq: '118.400',
    groundEn: 'Hong Kong Ground',
    groundKo: '홍콩 지상관제소',
    groundFreq: '121.600',
    runway: '07C',
    star: 'ABBEY 3A',
    starWaypoint: 'ABBEY',
    directWaypoint: 'ELATO',
    exitTaxiway: 'B5',
    taxiRoute: 'Bravo, Juliet',
    gate: '42',
  },
  SIN: {
    controlEn: 'Singapore Radar',
    controlKo: '싱가포르 레이더관제소',
    controlFreq: '124.050',
    approachEn: 'Singapore Approach',
    approachKo: '싱가포르 접근관제소',
    approachFreq: '124.600',
    towerEn: 'Singapore Tower',
    towerKo: '창이 관제탑',
    towerFreq: '118.600',
    groundEn: 'Singapore Ground',
    groundKo: '창이 지상관제소',
    groundFreq: '121.850',
    runway: '02L',
    star: 'LELIB 1A',
    starWaypoint: 'LELIB',
    directWaypoint: 'MABAL',
    exitTaxiway: 'W4',
    taxiRoute: 'Whiskey, Echo',
    gate: 'B6',
  },
  BKK: {
    controlEn: 'Bangkok Control',
    controlKo: '방콕 지역관제소',
    controlFreq: '128.100',
    approachEn: 'Bangkok Approach',
    approachKo: '방콕 접근관제소',
    approachFreq: '125.200',
    towerEn: 'Suvarnabhumi Tower',
    towerKo: '수완나품 관제탑',
    towerFreq: '118.200',
    groundEn: 'Suvarnabhumi Ground',
    groundKo: '수완나품 지상관제소',
    groundFreq: '121.650',
    runway: '19R',
    star: 'WANGN 1A',
    starWaypoint: 'WANGN',
    directWaypoint: 'LIMLA',
    exitTaxiway: 'B6',
    taxiRoute: 'Bravo, Tango',
    gate: 'E4',
  },
  CDG: {
    controlEn: 'Paris Control',
    controlKo: '파리 지역관제소',
    controlFreq: '125.700',
    approachEn: 'De Gaulle Approach',
    approachKo: '드골 접근관제소',
    approachFreq: '118.150',
    towerEn: 'De Gaulle Tower',
    towerKo: '드골 관제탑',
    towerFreq: '119.250',
    groundEn: 'De Gaulle Ground',
    groundKo: '드골 지상관제소',
    groundFreq: '121.800',
    runway: '27R',
    star: 'LORNI 9E',
    starWaypoint: 'LORNI',
    directWaypoint: 'MOPAR',
    exitTaxiway: 'Y6',
    taxiRoute: 'Yankee, Quebec',
    gate: 'E32',
  },
  LHR: {
    controlEn: 'London Control',
    controlKo: '런던 지역관제소',
    controlFreq: '134.900',
    approachEn: 'Heathrow Director',
    approachKo: '히드로 최종접근관제소',
    approachFreq: '119.725',
    towerEn: 'Heathrow Tower',
    towerKo: '히드로 관제탑',
    towerFreq: '118.500',
    groundEn: 'Heathrow Ground',
    groundKo: '히드로 지상관제소',
    groundFreq: '121.900',
    runway: '27L',
    star: 'LOGAN 2H',
    starWaypoint: 'LAM',
    directWaypoint: 'REDFA',
    exitTaxiway: 'S5',
    taxiRoute: 'Sierra, Bravo',
    gate: '408',
  },
  FRA: {
    controlEn: 'Langen Radar',
    controlKo: '랑엔 레이더관제소',
    controlFreq: '120.800',
    approachEn: 'Frankfurt Director',
    approachKo: '프랑크푸르트 접근관제소',
    approachFreq: '127.275',
    towerEn: 'Frankfurt Tower',
    towerKo: '프랑크푸르트 관제탑',
    towerFreq: '119.900',
    groundEn: 'Frankfurt Ground',
    groundKo: '프랑크푸르트 지상관제소',
    groundFreq: '121.800',
    runway: '25L',
    star: 'KERAX 2B',
    starWaypoint: 'KERAX',
    directWaypoint: 'GED',
    exitTaxiway: 'M15',
    taxiRoute: 'Mike, November',
    gate: 'D5',
  },
  JFK: {
    controlEn: 'New York Center',
    controlKo: '뉴욕 지역관제센터',
    controlFreq: '132.450',
    approachEn: 'New York Approach',
    approachKo: '뉴욕 접근관제소',
    approachFreq: '127.400',
    towerEn: 'Kennedy Tower',
    towerKo: '케네디 관제탑',
    towerFreq: '119.100',
    groundEn: 'Kennedy Ground',
    groundKo: '케네디 지상관제소',
    groundFreq: '121.900',
    runway: '31R',
    star: 'PARCH 4',
    starWaypoint: 'ROBER',
    directWaypoint: 'CAMRN',
    exitTaxiway: 'K',
    taxiRoute: 'Kilo, Alpha',
    gate: '6',
    usesInHg: true,
  },
  LAX: {
    controlEn: 'Los Angeles Center',
    controlKo: 'LA 지역관제센터',
    controlFreq: '128.600',
    approachEn: 'SoCal Approach',
    approachKo: '남부캘리포니아 접근관제소',
    approachFreq: '124.500',
    towerEn: 'LA Tower',
    towerKo: 'LA 관제탑',
    towerFreq: '133.900',
    groundEn: 'LA Ground',
    groundKo: 'LA 지상관제소',
    groundFreq: '121.650',
    runway: '24R',
    star: 'IRNMN 2',
    starWaypoint: 'IRNMN',
    directWaypoint: 'FIM',
    exitTaxiway: 'Z',
    taxiRoute: 'Zulu, Echo',
    gate: '154',
    usesInHg: true,
  },
  SFO: {
    controlEn: 'Oakland Center',
    controlKo: '오클랜드 지역관제센터',
    controlFreq: '134.500',
    approachEn: 'NorCal Approach',
    approachKo: '북부캘리포니아 접근관제소',
    approachFreq: '135.100',
    towerEn: 'San Francisco Tower',
    towerKo: '샌프란시스코 관제탑',
    towerFreq: '120.500',
    groundEn: 'San Francisco Ground',
    groundKo: '샌프란시스코 지상관제소',
    groundFreq: '121.800',
    runway: '28R',
    star: 'BDEGA 3',
    starWaypoint: 'BDEGA',
    directWaypoint: 'PYE',
    exitTaxiway: 'T',
    taxiRoute: 'Tango, Bravo',
    gate: 'A4',
    usesInHg: true,
  },
  SYD: {
    controlEn: 'Melbourne Centre',
    controlKo: '멜버른 지역관제센터',
    controlFreq: '124.000',
    approachEn: 'Sydney Approach',
    approachKo: '시드니 접근관제소',
    approachFreq: '124.400',
    towerEn: 'Sydney Tower',
    towerKo: '시드니 관제탑',
    towerFreq: '120.500',
    groundEn: 'Sydney Ground',
    groundKo: '시드니 지상관제소',
    groundFreq: '121.700',
    runway: '34L',
    star: 'RIVET 3',
    starWaypoint: 'RIVET',
    directWaypoint: 'BOREE',
    exitTaxiway: 'B7',
    taxiRoute: 'Bravo, Alpha',
    gate: '56',
  },
  DXB: {
    controlEn: 'Emirates Control',
    controlKo: '에미레이트 지역관제소',
    controlFreq: '124.850',
    approachEn: 'Dubai Approach',
    approachKo: '두바이 접근관제소',
    approachFreq: '124.900',
    towerEn: 'Dubai Tower',
    towerKo: '두바이 관제탑',
    towerFreq: '118.750',
    groundEn: 'Dubai Ground',
    groundKo: '두바이 지상관제소',
    groundFreq: '118.350',
    runway: '30R',
    star: 'DESDI 9C',
    starWaypoint: 'DESDI',
    directWaypoint: 'BUBIN',
    exitTaxiway: 'M9',
    taxiRoute: 'Mike, November',
    gate: 'C12',
  },
};

const ATIS_PHONETIC = [
  ['Alpha', '알파'],
  ['Bravo', '브라보'],
  ['Charlie', '찰리'],
  ['Delta', '델타'],
  ['Echo', '에코'],
  ['Foxtrot', '폭스트롯'],
  ['Golf', '골프'],
  ['Hotel', '호텔'],
  ['Kilo', '킬로'],
  ['Lima', '리마'],
  ['Mike', '마이크'],
  ['November', '노벰버'],
] as const;

function hashRoute(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function makeSquawk(seed: number): string {
  const d1 = 2 + (seed % 5); // 2~6 (7500/7600/7700 비상코드 회피)
  const d2 = (seed >> 3) % 8;
  const d3 = (seed >> 6) % 8;
  const d4 = (seed >> 9) % 8;
  return `${d1}${d2}${d3}${d4}`;
}

function runwayHeading(rwy: string): number {
  const num = Number.parseInt(rwy, 10);
  if (!Number.isFinite(num)) return 330;
  return ((num * 10) % 360) || 360;
}

function formatWind(rwy: string, seed: number): { dir: string; kts: number } {
  const base = runwayHeading(rwy);
  const delta = ((seed % 5) - 2) * 10; // 활주로 정풍 기준 ±20°
  const raw = ((base + delta + 360) % 360) || 360;
  const dir = String(Math.round(raw / 10) * 10 || 360).padStart(3, '0');
  const kts = 6 + (seed % 9);
  return { dir, kts };
}

function interceptHeading(rwy: string): { turnEn: string; turnKo: string; hdg: string } {
  const base = runwayHeading(rwy);
  const hdgNum = ((base + 30) % 360) || 360;
  return {
    turnEn: 'left',
    turnKo: '좌선회',
    hdg: String(hdgNum).padStart(3, '0'),
  };
}

function profileForRoute(route: FlightRoute, seed: number): AirportAtcProfile {
  const exact = AIRPORT_ATC_PROFILES[route.codeTo];
  if (exact) return exact;

  const isUS = route.country === '미국';
  const defaultRunways = ['27R', '34L', '07R', '16L', '25L'];
  const rwy = defaultRunways[seed % defaultRunways.length];
  const gateNum = 12 + (seed % 46);

  const regionalControl: Record<string, [string, string, string]> = {
    국내: ['Incheon Control', '인천 지역관제소', '124.525'],
    동아시아: ['Fukuoka Control', '후쿠오카 지역관제소', '133.500'],
    동남아시아: ['Hong Kong Radar', '홍콩 레이더관제소', '127.100'],
    '중앙·서남·중동': ['Urumqi Control', '우루무치 지역관제소', '125.700'],
    유럽: ['Maastricht Control', '마스트리흐트 지역관제소', '132.850'],
    미주: ['Oakland Center', '오클랜드 지역관제센터', '134.500'],
    '대양주·아프리카': ['Brisbane Centre', '브리즈번 지역관제센터', '124.000'],
  };
  const [cEn, cKo, cFreq] = regionalControl[route.region] ?? [
    'Incheon Control',
    '인천 지역관제소',
    '124.525',
  ];

  return {
    controlEn: cEn,
    controlKo: cKo,
    controlFreq: cFreq,
    approachEn: `${route.cityToEn} Approach`,
    approachKo: `${route.cityTo} 접근관제소`,
    approachFreq: '124.200',
    towerEn: `${route.cityToEn} Tower`,
    towerKo: `${route.cityTo} 관제탑`,
    towerFreq: '118.300',
    groundEn: `${route.cityToEn} Ground`,
    groundKo: `${route.cityTo} 지상관제소`,
    groundFreq: '121.700',
    runway: rwy,
    star: `${route.codeTo} 1A`,
    starWaypoint: `${route.codeTo}01`,
    directWaypoint: 'KADBO',
    exitTaxiway: 'C4',
    taxiRoute: 'Charlie, Alpha',
    gate: String(gateNum),
    usesInHg: isUS,
  };
}

export type AtcRouteMeta = {
  callsignEn: string;
  callsignHeavyEn: string;
  callsignKo: string;
  destEn: string;
  destKo: string;
  destAirportEn: string;
  destAirportKo: string;
  depRunway: string;
  depTowerFreq: string;
  depGate: string;
  sid: string;
  sidEn: string;
  squawk: string;
  atisEn: string;
  atisKo: string;
  depWind: { dir: string; kts: number };
  depQnh: number;
  destRunway: string;
  destWind: { dir: string; kts: number };
  destPressureEn: string;
  destPressureKo: string;
  cruiseFLNum: number;
  cruiseFL: string;
  cruiseFeetKo: string;
  stepFLNum: number;
  stepFL: string;
  stepFeetKo: string;
  isLongHaul: boolean;
  isInternational: boolean;
  profile: AirportAtcProfile;
};

function metaForRoute(route: FlightRoute): AtcRouteMeta {
  const seed = hashRoute(route.id || route.codeTo);
  const num = route.flightNo.replace(/^(?:MR|KE)\s*/i, '');
  const isShort = route.distanceKm < 900;
  const isMedium = route.distanceKm < 3800;
  const isLongHaul = route.distanceKm >= 3800;
  const isInternational = route.region !== '국내';

  // RVSM 반원 순항고도 규칙 (동향: 홀수 FL, 서향: 짝수 FL)
  const dLng = ((route.toLng - route.fromLng + 540) % 360) - 180;
  const eastbound = dLng >= 0;
  const cruiseFLNum = isShort
    ? eastbound
      ? 250
      : 260
    : isMedium
      ? eastbound
        ? 350
        : 340
      : eastbound
        ? 370
        : 360;
  const stepFLNum = cruiseFLNum + 20;

  // 인천국제공항(RKSI) 실제 방향별 표준계기출발절차(SID)
  const sidInfo =
    route.region === '국내' || route.region === '동남아시아' || route.region === '대양주·아프리카'
      ? { sid: 'BULTI 1A', sidEn: 'BULTI 1 Alpha' }
      : eastbound
        ? { sid: 'EGOBA 1A', sidEn: 'EGOBA 1 Alpha' }
        : { sid: 'NOPIK 1A', sidEn: 'NOPIK 1 Alpha' };

  const depRunway = seed % 2 === 0 ? '33L' : '34R';
  const depTowerFreq = depRunway === '33L' ? '118.200' : '118.800';
  const depGate = String(232 + (seed % 34)); // 인천 T2 멀어서 항공 대형기 주기장
  const [atisEn, atisKo] = ATIS_PHONETIC[seed % ATIS_PHONETIC.length];
  const depQnh = 1012 + (seed % 11);
  const profile = profileForRoute(route, seed);

  const destQnh = 1011 + ((seed >> 2) % 12);
  const destInHg = (29.88 + ((seed >> 2) % 30) * 0.01).toFixed(2);
  const destPressureEn = profile.usesInHg ? `altimeter ${destInHg}` : `QNH ${destQnh}`;
  const destPressureKo = profile.usesInHg ? `기압고도계 ${destInHg}인치` : `현지 기압 QNH ${destQnh}`;

  return {
    callsignEn: `Meoreoseo Air ${num}`,
    callsignHeavyEn: `Meoreoseo Air ${num} Heavy`,
    callsignKo: `멀어서 항공 ${num}편`,
    destEn: route.cityToEn,
    destKo: route.cityTo,
    destAirportEn: `${route.cityToEn} (${route.codeTo})`,
    destAirportKo: `${route.cityTo} 공항`,
    depRunway,
    depTowerFreq,
    depGate,
    sid: sidInfo.sid,
    sidEn: sidInfo.sidEn,
    squawk: makeSquawk(seed),
    atisEn,
    atisKo,
    depWind: formatWind(depRunway, seed),
    depQnh,
    destRunway: profile.runway,
    destWind: formatWind(profile.runway, seed + 7),
    destPressureEn,
    destPressureKo,
    cruiseFLNum,
    cruiseFL: `FL${cruiseFLNum}`,
    cruiseFeetKo: `${(cruiseFLNum * 100).toLocaleString()}피트`,
    stepFLNum,
    stepFL: `FL${stepFLNum}`,
    stepFeetKo: `${(stepFLNum * 100).toLocaleString()}피트`,
    isLongHaul,
    isInternational,
    profile,
  };
}

/** 교신 수신 시각을 "2026년 11월 26일 23시 25분 10초" 형식으로 바꾼다. */
export function formatAtcTimestamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}시 ${pad(d.getMinutes())}분 ${pad(d.getSeconds())}초`;
}

export function buildAtcTimeline(
  route: FlightRoute,
  includeTaxiing = true,
  taxiOutEnd = TAXI_OUT_END_PROGRESS,
  taxiInStart = TAXI_IN_START_PROGRESS,
): AtcMessage[] {
  const m = metaForRoute(route);
  const p = m.profile;
  const intercept = interceptHeading(m.destRunway);
  const taxiRouteIcn = m.depRunway === '33L' ? 'Papa, Alpha, Bravo 1' : 'Papa, Charlie, Echo 1';
  const taxiRouteIcnKo =
    m.depRunway === '33L' ? '파파·알파·브라보 1' : '파파·찰리·에코 1';

  const all: AtcMessage[] = [
    // ── 1단계: 비행 전 허가 및 푸시백·텍싱 (인천 T2 실제 절차: Delivery → Ramp → Ground) ──
    {
      id: 'atc-1',
      atProgress: 0.0,
      stage: '1단계 · 비행 전 허가 및 텍싱',
      speaker: '조종사 → 인천 딜리버리 (121.000)',
      en: `Incheon Delivery, ${m.callsignHeavyEn}, stand ${m.depGate}, Boeing 777-300ER, information ${m.atisEn}, request IFR clearance to ${m.destEn}.`,
      ko: `인천 딜리버리, ${m.callsignKo} 헤비, 제2터미널 ${m.depGate}번 주기장, B777-300ER, ATIS ${m.atisKo} 수신했습니다. ${m.destKo}행 계기비행 허가 요청합니다.`,
      isTaxi: true,
    },
    {
      id: 'atc-2',
      atProgress: 0.016,
      stage: '1단계 · 비행 전 허가 및 텍싱',
      speaker: '인천 딜리버리 → 조종사',
      en: `${m.callsignHeavyEn}, cleared to ${m.destAirportEn} via ${m.sidEn} departure, flight planned route. Initial climb 7,000 feet, QNH ${m.depQnh}, squawk ${m.squawk}.`,
      ko: `${m.callsignKo}, ${m.sid} 표준출발절차 및 비행계획 항로로 ${m.destAirportKo}까지 허가합니다. 초기 상승 고도 7,000피트, QNH ${m.depQnh}, 스콱 ${m.squawk}입니다.`,
      isTaxi: true,
    },
    {
      id: 'atc-3',
      atProgress: 0.032,
      stage: '1단계 · 비행 전 허가 및 텍싱',
      speaker: '조종사 → 인천 딜리버리',
      en: `Cleared to ${m.destEn}, ${m.sidEn} departure, initially 7,000, QNH ${m.depQnh}, squawk ${m.squawk}, ${m.callsignHeavyEn}.`,
      ko: `${m.destKo}행 ${m.sid} 출발절차, 초기 고도 7,000피트, QNH ${m.depQnh}, 스콱 ${m.squawk} 복창합니다, ${m.callsignKo}.`,
      isTaxi: true,
    },
    {
      id: 'atc-4',
      atProgress: 0.048,
      stage: '1단계 · 비행 전 허가 및 텍싱',
      speaker: '인천 계류장관제소(Ramp 121.800) → 조종사',
      en: `${m.callsignHeavyEn}, pushback and start-up approved from stand ${m.depGate}, face north. Report ready to taxi.`,
      ko: `${m.callsignKo}, ${m.depGate}번 주기장 푸시백 및 엔진 시동 허가합니다. 기수는 북쪽 방향으로 정렬하시고, 활주 준비 완료 시 호출하십시오.`,
      isTaxi: true,
    },
    {
      id: 'atc-5',
      atProgress: 0.068,
      stage: '1단계 · 비행 전 허가 및 텍싱',
      speaker: '인천 지상관제소(Ground 121.400) → 조종사',
      en: `${m.callsignHeavyEn}, taxi to holding point Runway ${m.depRunway} via ${taxiRouteIcn}, hold short of Runway ${m.depRunway}.`,
      ko: `${m.callsignKo}, ${taxiRouteIcnKo} 유도로를 따라 ${m.depRunway} 활주로 대기지점까지 이동하시고, 활주로 진입 전 정지하십시오.`,
      isTaxi: true,
    },
    {
      id: 'atc-6',
      atProgress: 0.082,
      stage: '1단계 · 비행 전 허가 및 텍싱',
      speaker: '조종사 → 인천 지상관제소',
      en: `Taxi to Runway ${m.depRunway} via ${taxiRouteIcn}, hold short Runway ${m.depRunway}, ${m.callsignHeavyEn}.`,
      ko: `${taxiRouteIcnKo} 유도로 경유 ${m.depRunway} 활주로 대기지점 이동 및 진입 전 정지 복창합니다, ${m.callsignKo}.`,
      isTaxi: true,
    },

    // ── 2단계: 활주로 정렬 및 이륙 ──
    {
      id: 'atc-7',
      atProgress: 0.095,
      stage: '2단계 · 활주로 정렬 및 이륙',
      speaker: '인천 지상관제소 → 조종사',
      en: `${m.callsignHeavyEn}, contact Incheon Tower on ${m.depTowerFreq}.`,
      ko: `${m.callsignKo}, 주파수 ${m.depTowerFreq}번으로 인천 관제탑에 교신하십시오.`,
      isTaxi: true,
    },
    {
      id: 'atc-8',
      atProgress: 0.106,
      stage: '2단계 · 활주로 정렬 및 이륙',
      speaker: '인천 관제탑 → 조종사',
      en: `${m.callsignHeavyEn}, behind the departing A350, Runway ${m.depRunway}, line up and wait, behind.`,
      ko: `${m.callsignKo}, 선행 이륙 중인 A350 항공기 뒤쪽으로 ${m.depRunway} 활주로에 진입해 정렬 후 대기하십시오.`,
      isTaxi: true,
    },
    {
      id: 'atc-9',
      atProgress: 0.118,
      stage: '2단계 · 활주로 정렬 및 이륙',
      speaker: '인천 관제탑 → 조종사',
      en: `${m.callsignHeavyEn}, wind ${m.depWind.dir} degrees at ${m.depWind.kts} knots, Runway ${m.depRunway}, cleared for takeoff.`,
      ko: `${m.callsignKo}, 풍향 ${m.depWind.dir}도 풍속 ${m.depWind.kts}노트, ${m.depRunway} 활주로 이륙을 허가합니다.`,
      highlight: true,
    },
    {
      id: 'atc-10',
      atProgress: 0.132,
      stage: '2단계 · 활주로 정렬 및 이륙',
      speaker: '조종사 → 인천 관제탑',
      en: `Runway ${m.depRunway}, cleared for takeoff, ${m.callsignHeavyEn}.`,
      ko: `${m.depRunway} 활주로 이륙 허가 복창합니다, ${m.callsignKo}.`,
    },
    {
      id: 'atc-11',
      atProgress: 0.148,
      stage: '2단계 · 활주로 정렬 및 이륙',
      speaker: '조종실 내부 · PF / PM',
      en: 'PF: "TO/GA, thrust set." / PM: "80 knots, thrust hold, checked."',
      ko: '이륙 추력(TO/GA) 설정 완료. / 속도 80노트 도달, 계기 정상 확인했습니다.',
    },
    {
      id: 'atc-12',
      atProgress: 0.165,
      stage: '2단계 · 활주로 정렬 및 이륙',
      speaker: '조종실 내부 · PM / PF',
      en: 'PM: "V1, Rotate." ... "Positive rate." / PF: "Gear up."',
      ko: '결심속도 V1, 기수 들기(Rotate). 상승률 확인되었습니다. / 착륙장치 접으십시오.',
      highlight: true,
    },

    // ── 3단계: 초기 상승 및 순항 (전이고도 14,000ft → RVSM 순항 → FIR 이양 → 순항 관제) ──
    {
      id: 'atc-13',
      atProgress: 0.195,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: '인천 관제탑 → 조종사',
      en: `${m.callsignHeavyEn}, airborne at ${m.depRunway}, contact Seoul Departure on 125.150.`,
      ko: `${m.callsignKo}, 이륙 확인했습니다. 125.150번으로 서울 출발관제소에 교신하십시오.`,
    },
    {
      id: 'atc-14',
      atProgress: 0.225,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: '조종사 → 서울 출발관제소 (125.150)',
      en: `Seoul Departure, ${m.callsignHeavyEn}, passing 2,800 feet climbing 7,000, ${m.sidEn} departure.`,
      ko: `서울 출발관제소, ${m.callsignKo} 헤비, 2,800피트 통과하며 ${m.sid} 절차로 7,000피트 상승 중입니다.`,
    },
    {
      id: 'atc-15',
      atProgress: 0.265,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: '서울 출발관제소 → 조종사',
      en: `${m.callsignHeavyEn}, radar contact, climb and maintain FL240, cancel speed restrictions.`,
      ko: `${m.callsignKo}, 레이더 포착했습니다. 고도 24,000피트(FL240)까지 상승 유지하시고 속도 제한을 해제합니다.`,
    },
    {
      id: 'atc-16',
      atProgress: 0.31,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: '조종실 내부 · PF / PM',
      en: 'PM: "Passing 14,000, transition altitude." / PF: "Standard 1013 set, crosschecked."',
      ko: '전이고도 14,000피트 통과합니다. / 표준기압 1013 hPa 설정 및 상호 확인 완료했습니다.',
    },
    {
      id: 'atc-17',
      atProgress: 0.36,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: '서울 출발관제소 → 조종사',
      en: `${m.callsignHeavyEn}, contact Incheon Control on 124.525, have a good flight.`,
      ko: `${m.callsignKo}, 항로 관제를 위해 124.525번 인천 지역관제소로 이양합니다. 안전 비행하십시오.`,
    },
    {
      id: 'atc-18',
      atProgress: 0.42,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: '인천 지역관제소(ACC) → 조종사',
      en: `${m.callsignHeavyEn}, climb and maintain ${m.cruiseFL}, cleared direct ${p.directWaypoint}, maintain Mach 0.84.`,
      ko: `${m.callsignKo}, 순항고도 ${m.cruiseFeetKo}(${m.cruiseFL})까지 상승 유지, ${p.directWaypoint} 지점 직행 허가, 마하 0.84 유지하십시오.`,
    },
    ...(m.isInternational
      ? [
          {
            id: 'atc-19',
            atProgress: 0.51,
            stage: '3단계 · 초기 상승 및 순항' as AtcStage,
            speaker: `인천 지역관제소 → 조종사`,
            en: `${m.callsignHeavyEn}, approaching FIR boundary, contact ${p.controlEn} on ${p.controlFreq}.`,
            ko: `${m.callsignKo}, 비행정보구역(FIR) 경계 접근 중입니다. ${p.controlFreq}번으로 ${p.controlKo}와 교신하십시오.`,
          },
        ]
      : []),
    {
      id: 'atc-20',
      atProgress: m.isInternational ? 0.59 : 0.54,
      stage: '3단계 · 초기 상승 및 순항',
      speaker: m.isLongHaul
        ? `조종사 ↔ ${p.controlKo}`
        : `${p.controlKo} ↔ 조종사`,
      en: m.isLongHaul
        ? `${p.controlEn}, ${m.callsignHeavyEn}, maintaining ${m.cruiseFL}, Mach 0.84, smooth ride. Request step climb to ${m.stepFL} for optimum cruise. / ATC: "Cleared climb and maintain ${m.stepFL}."`
        : `ATC: "${m.callsignHeavyEn}, report ride conditions at ${m.cruiseFL}." / Pilot: "Light chop 20 miles back, now smooth at ${m.cruiseFL}, Mach 0.84, ${m.callsignEn}."`,
      ko: m.isLongHaul
        ? `${p.controlKo}, ${m.callsignKo} 헤비, ${m.cruiseFL}·마하 0.84 기류 양호합니다. 연료 효율을 위해 ${m.stepFL}(${m.stepFeetKo}) 단계 상승 요청합니다. / 관제: "${m.stepFL} 상승 유지 허가합니다."`
        : `관제: "${m.callsignKo}, 현재 ${m.cruiseFL} 기류 상태 보고하십시오." / 조종사: "20마일 전 약한 요동 있었으나 현재 기류 매우 양호합니다, 마하 0.84 유지 중."`,
    },

    // ── 4단계: 강하 및 접근 (TOD 요청 → STAR 강하 → 현지 기압·벡터링 → ILS 허가) ──
    {
      id: 'atc-21',
      atProgress: 0.67,
      stage: '4단계 · 강하 및 접근',
      speaker: `조종사 → ${p.controlKo}`,
      en: `${p.controlEn}, ${m.callsignHeavyEn}, 15 miles prior to top of descent, request descent, information ${m.atisEn} copied.`,
      ko: `${p.controlKo}, ${m.callsignKo} 헤비, 강하 시작 지점(TOD) 15마일 전방입니다. 도착 ATIS ${m.atisKo} 확인했으며 강하 허가 요청합니다.`,
    },
    {
      id: 'atc-22',
      atProgress: 0.72,
      stage: '4단계 · 강하 및 접근',
      speaker: `${p.controlKo} → 조종사`,
      en: `${m.callsignHeavyEn}, descend via ${p.star} arrival, cross ${p.starWaypoint} at FL160, 280 knots or less. Expect ILS Runway ${m.destRunway}.`,
      ko: `${m.callsignKo}, ${p.star} 표준도착절차로 강하하십시오. ${p.starWaypoint} 통과 고도 FL160, 속도 280노트 이하 유지, ${m.destRunway} 활주로 ILS 접근 예상하십시오.`,
    },
    {
      id: 'atc-23',
      atProgress: 0.78,
      stage: '4단계 · 강하 및 접근',
      speaker: `${p.controlKo} → 조종사`,
      en: `${m.callsignHeavyEn}, descend to 7,000 feet, ${m.destPressureEn}, contact ${p.approachEn} on ${p.approachFreq}.`,
      ko: `${m.callsignKo}, 7,000피트로 강하하시고 ${m.destPressureKo} 맞추십시오. ${p.approachFreq}번으로 ${p.approachKo}와 교신하십시오.`,
    },
    {
      id: 'atc-24',
      atProgress: 0.83,
      stage: '4단계 · 강하 및 접근',
      speaker: `${p.approachKo} → 조종사`,
      en: `${m.callsignHeavyEn}, turn ${intercept.turnEn} heading ${intercept.hdg} to intercept localizer, descend and maintain 3,000 feet until established, cleared ILS Runway ${m.destRunway} approach. Reduce speed to 180 knots.`,
      ko: `${m.callsignKo}, 로컬라이저 포착을 위해 기수 ${intercept.hdg}도로 ${intercept.turnKo}, 경로 안착 전까지 3,000피트 유지, ${m.destRunway} 활주로 ILS 접근 허가합니다. 속도 180노트로 감속하십시오.`,
    },

    // ── 5단계: 최종 착륙 및 게이트 이동 ──
    {
      id: 'atc-25',
      atProgress: 0.87,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: `${p.approachKo} → 조종사`,
      en: `${m.callsignHeavyEn}, 8 miles from touchdown, maintain 160 knots to 4 DME, contact ${p.towerEn} on ${p.towerFreq}.`,
      ko: `${m.callsignKo}, 접지점 8마일 전방입니다. 4마일 지점까지 160노트 유지하시고, ${p.towerFreq}번으로 ${p.towerKo}와 교신하십시오.`,
    },
    {
      id: 'atc-26',
      atProgress: 0.895,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: `조종사 → ${p.towerKo} (${p.towerFreq})`,
      en: `${p.towerEn}, ${m.callsignHeavyEn}, established ILS Runway ${m.destRunway}.`,
      ko: `${p.towerKo}, ${m.callsignKo} 헤비, ${m.destRunway} 활주로 ILS 최종 접근 경로에 안착했습니다.`,
    },
    {
      id: 'atc-27',
      atProgress: 0.915,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: `${p.towerKo} → 조종사`,
      en: `${m.callsignHeavyEn}, wind ${m.destWind.dir} degrees at ${m.destWind.kts} knots, Runway ${m.destRunway}, cleared to land.`,
      ko: `${m.callsignKo}, 풍향 ${m.destWind.dir}도 풍속 ${m.destWind.kts}노트, ${m.destRunway} 활주로 착륙을 허가합니다.`,
      highlight: true,
    },
    {
      id: 'atc-28',
      atProgress: 0.935,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: '조종실 내부 · PM / PF',
      en: 'PM: "1,000 feet, stabilized, gear down, flaps 30, landing checklist complete." / PF: "Cleared to land, checked."',
      ko: '고도 1,000피트 접근 안정화, 랜딩기어 전개·플랩 30·착륙 체크리스트 완료. / 착륙 허가 확인했습니다.',
    },
    {
      id: 'atc-29',
      atProgress: 0.956,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: '조종실 내부 · GPWS / PF',
      en: 'GPWS: "Minimums." / PF: "Continue, landing." ... GPWS: "50, 40, 30, 20, 10."',
      ko: '결심고도(Minimums) 도달. / 활주로 시인, 착륙 계속합니다. 50, 40, 30, 20, 10피트.',
    },
    {
      id: 'atc-30',
      atProgress: 0.975,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: '조종실 내부 · 부기장(PM)',
      en: 'Touchdown, speedbrakes up, two green reversers, 60 knots, autobrake disarm.',
      ko: '접지 완료, 스피드브레이크 전개, 양쪽 엔진 역추진 정상, 60노트 감속 완료, 수동 제동 전환.',
      highlight: true,
    },
    {
      id: 'atc-31',
      atProgress: 0.988,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: `${p.towerKo} → 조종사`,
      en: `${m.callsignHeavyEn}, vacate left via ${p.exitTaxiway}, hold short of parallel taxiway, contact ${p.groundEn} on ${p.groundFreq}.`,
      ko: `${m.callsignKo}, ${p.exitTaxiway} 고속탈출유도로로 좌측 이탈 후 ${p.groundFreq}번 ${p.groundKo}로 교신하십시오.`,
      isTaxi: true,
    },
    {
      id: 'atc-32',
      atProgress: 1.0,
      stage: '5단계 · 최종 착륙 및 게이트 이동',
      speaker: `${p.groundKo} → 조종사`,
      en: `${m.callsignHeavyEn}, welcome to ${m.destEn}, taxi to gate ${p.gate} via ${p.taxiRoute}.`,
      ko: `${m.callsignKo}, ${m.destKo} 도착을 환영합니다. ${p.taxiRoute} 유도로를 따라 ${p.gate}번 게이트까지 이동하십시오.`,
      isTaxi: true,
    },
  ];

  const flightSeconds = Math.max(60, route.minutes * 60);
  const takeoffSec = getTakeoffStabilizeSeconds(flightSeconds, includeTaxiing);

  if (includeTaxiing) {
    // 실제 택싱·이륙 안정화·착륙 접근(87%) 구간에 맞춰 각 교신 시각을 정확히 동기화한다.
    const airSpan = Math.max(0.001, taxiInStart - taxiOutEnd);
    const cruiseStart = taxiOutEnd + (takeoffSec / flightSeconds) * airSpan;
    const landingStart = taxiOutEnd + LANDING_APPROACH_AIR_PROGRESS * airSpan;

    return all.map((msg) => {
      const pVal = msg.atProgress;
      let mapped: number;
      if (pVal <= TAXI_OUT_END_PROGRESS) {
        mapped = (pVal / TAXI_OUT_END_PROGRESS) * taxiOutEnd;
      } else if (pVal < CRUISE_START_RAW) {
        const ratio =
          (pVal - TAXI_OUT_END_PROGRESS) / (CRUISE_START_RAW - TAXI_OUT_END_PROGRESS);
        mapped = taxiOutEnd + ratio * (cruiseStart - taxiOutEnd);
      } else if (pVal < LANDING_START_RAW) {
        const ratio = (pVal - CRUISE_START_RAW) / (LANDING_START_RAW - CRUISE_START_RAW);
        mapped = cruiseStart + ratio * (landingStart - cruiseStart);
      } else if (pVal <= TAXI_IN_START_PROGRESS) {
        const ratio =
          (pVal - LANDING_START_RAW) / (TAXI_IN_START_PROGRESS - LANDING_START_RAW);
        mapped = landingStart + ratio * (taxiInStart - landingStart);
      } else {
        const ratio = (pVal - TAXI_IN_START_PROGRESS) / (1 - TAXI_IN_START_PROGRESS);
        mapped = taxiInStart + ratio * (1 - taxiInStart);
      }
      return { ...msg, atProgress: Math.max(0, Math.min(1, mapped)) };
    });
  }

  // 바로 이륙 시: 지상 활주·게이트 교신을 제외하고
  // 이륙·초기 상승(약 75초) → 순항·강하 → 최종 착륙(87%~100%)을 실제 시간 기준으로 매핑한다.
  const airborne = all.filter((msg) => !msg.isTaxi);
  const cruiseStart = Math.min(0.25, takeoffSec / flightSeconds);
  const landingStart = LANDING_APPROACH_AIR_PROGRESS;

  return airborne.map((msg) => {
    const pVal = msg.atProgress;
    let mapped: number;
    if (pVal < CRUISE_START_RAW) {
      const ratio = Math.max(
        0,
        (pVal - TAKEOFF_FIRST_RAW) / (CRUISE_START_RAW - TAKEOFF_FIRST_RAW),
      );
      mapped = ratio * cruiseStart;
    } else if (pVal < LANDING_START_RAW) {
      const ratio = (pVal - CRUISE_START_RAW) / (LANDING_START_RAW - CRUISE_START_RAW);
      mapped = cruiseStart + ratio * (landingStart - cruiseStart);
    } else {
      const ratio =
        (pVal - LANDING_START_RAW) / (TAXI_IN_START_PROGRESS - LANDING_START_RAW);
      mapped = landingStart + ratio * (1 - landingStart);
    }
    return { ...msg, atProgress: Math.max(0, Math.min(1, mapped)) };
  });
}
