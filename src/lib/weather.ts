import { Platform } from 'react-native';

import { hasSupabaseConfig, supabasePublishableKey, supabaseUrl } from './supabase';

/**
 * 날씨 정보.
 * - 국내 지역 날씨: 기상청 단기예보. 기상청 API 키를 숨기려고 Supabase 서버 함수(kma-weather)를 거친다.
 *   (코드: supabase/functions/kma-weather/index.ts)
 * - 해외 지역 날씨, 그리고 기상청이 안 될 때의 예비: Open-Meteo(https://open-meteo.com). API 키가 필요 없다.
 * - 지역 검색: OpenStreetMap 의 Nominatim(https://nominatim.org). 한글 지명을 잘 찾는다.
 * 위치 권한을 묻지 않도록, 사용자가 고르거나 직접 입력한 지역의 좌표로 날씨를 물어본다.
 */

export type City = {
  /** 구분용 이름. 기본 도시는 'seoul' 같은 영문, 직접 찾은 지역은 'osm:...' 이다. */
  id: string;
  /** 화면에 보이는 이름 */
  name: string;
  latitude: number;
  longitude: number;
  /** 검색 결과에서 같은 이름을 구분하기 위한 상세 주소 (예: "부산광역시, 대한민국") */
  detail?: string;
};

/** 아직 지역을 고르지 않았을 때 보여줄 곳 (서울시청 근처) */
export const DEFAULT_CITY: City = {
  id: 'seoul',
  name: '서울',
  latitude: 37.5665,
  longitude: 126.978,
};

/** 정해진 시간 안에 답이 없으면 실패로 보는 fetch */
async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 10_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** 지역 검색 API 가 돌려주는 값 중 여기서 쓰는 부분 */
type PlaceResult = {
  osm_type: string;
  osm_id: number;
  name: string;
  display_name: string;
  lat: string;
  lon: string;
};

/** 검색 결과 하나를 City 로 바꾼다. 상세 주소는 이름을 뺀 나머지 앞부분만 짧게 남긴다. */
function toCity(place: PlaceResult): City {
  const parts = place.display_name.split(', ').filter((part) => !/^\d+$/.test(part));
  const name = place.name || parts[0];
  const detail = parts
    .filter((part) => part !== name)
    .slice(0, 3)
    .join(', ');
  return {
    id: `osm:${place.osm_type}${place.osm_id}`,
    name,
    latitude: Number(place.lat),
    longitude: Number(place.lon),
    detail,
  };
}

async function requestPlaces(query: string, onlySettlements: boolean): Promise<PlaceResult[]> {
  const params = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '5',
    countrycodes: 'kr',
    'accept-language': 'ko',
  });
  // 도시·구·동 같은 "사람 사는 곳"만 먼저 찾는다. 산이나 공원이 먼저 나오지 않게 한다.
  if (onlySettlements) params.set('featureType', 'settlement');

  const response = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?${params}`, {
    // 검색 서비스 이용 규칙상 어떤 앱인지 밝혀야 한다. 브라우저는 이 값을 직접 정하므로 앱에서만 보낸다.
    headers: Platform.OS === 'web' ? undefined : { 'User-Agent': 'meoreoseo-weather/1.0' },
  });
  if (!response.ok) throw new Error(`지역을 찾지 못했습니다 (${response.status})`);
  return response.json();
}

const PLACE_CACHE_MS = 5 * 60 * 1000;
const placeSearchCache = new Map<string, { expires: number; results: City[] }>();
const inFlightWeather = new Map<string, Promise<Weather>>();

/**
 * 사용자가 입력한 국내 지역 이름(예: "해운대", "판교", "강남구")으로 지역을 찾는다. 최대 5개.
 * 기상청 단기예보 범위에 맞춰 대한민국(KR) 지역으로 한정한다.
 * 검색 서비스 규칙상 글자를 칠 때마다가 아니라 "검색"을 눌렀을 때만 부른다.
 */
export async function searchPlaces(query: string): Promise<City[]> {
  const text = query.trim();
  if (!text) return [];
  const cacheKey = text.toLowerCase();
  const cached = placeSearchCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) {
    return cached.results;
  }

  let places = await requestPlaces(text, true);
  // 동네 단위로 못 찾으면 대한민국 내에서 조건 없이 한 번 더 찾는다.
  if (places.length === 0) places = await requestPlaces(text, false);
  const results = places
    .map(toCity)
    .filter((city) => Number.isFinite(city.latitude) && Number.isFinite(city.longitude) && isInKorea(city));

  if (placeSearchCache.size >= 30) placeSearchCache.clear();
  placeSearchCache.set(cacheKey, { expires: Date.now() + PLACE_CACHE_MS, results });
  return results;
}

export type Weather = {
  /** 지금 기온 (°C) */
  temperature: number;
  /** 체감 기온 (°C) */
  feelsLike: number;
  /** 오늘 최고·최저 기온 (°C) */
  high: number;
  low: number;
  /** 오늘 비·눈이 올 확률 중 가장 높은 값 (%) */
  rainChance: number | null;
  /** 날씨 종류 번호 (WMO 기준). describeWeather 로 글자와 그림으로 바꾼다. */
  code: number;
  /** 낮이면 true. 맑은 밤에는 해 대신 달을 보여준다. */
  isDay: boolean;
  /** 앞으로 최대 12시간의 시간별 예보 */
  hourly: HourForecast[];
  /** 오늘부터 며칠간(최대 3일)의 날씨 예보. 아침 브리핑 알림과 예보 카드에 쓴다. */
  days: DayForecast[];
};

/** 시간별 날씨 예보 */
export type HourForecast = {
  /** 'YYYY-MM-DD' */
  date: string;
  /** 0 ~ 23 (시) */
  hour: number;
  temperature: number;
  rainChance: number | null;
  /** 날씨 종류 번호 (WMO 기준) */
  code: number;
  isDay: boolean;
};

/** 하루 날씨 예보 */
export type DayForecast = {
  /** 'YYYY-MM-DD' */
  date: string;
  high: number;
  low: number;
  rainChance: number | null;
  /** 그날 낮의 대표 날씨 번호 (WMO 기준) */
  code: number;
};

/** 날씨 API 가 돌려주는 값 중 여기서 쓰는 부분 */
type ForecastResponse = {
  current: {
    time?: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    is_day: number;
  };
  hourly?: {
    time: string[];
    temperature_2m: number[];
    weather_code: number[];
    precipitation_probability: (number | null)[];
    is_day: number[];
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[];
  };
};

/** 기상청 예보가 있는 곳인지 (대한민국 육지·섬과 가까운 바다를 감싸는 네모 범위) */
export function isInKorea(city: City): boolean {
  return (
    city.latitude >= 32.9 &&
    city.latitude <= 38.7 &&
    city.longitude >= 124.0 &&
    city.longitude <= 132.0
  );
}

/**
 * 기상청 날씨를 서버 함수(kma-weather)로 받아 온다. 15초 안에 답이 없으면 실패로 본다.
 * 로그인 세션(JWT) 없이 공개용 apikey 헤더만으로 호출하므로 오프라인 모드에서도 기상청 날씨를 사용할 수 있다.
 */
async function fetchKmaWeather(city: City): Promise<Weather> {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('기상청 날씨: 서버 설정이 없습니다');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/kma-weather`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: supabasePublishableKey,
      },
      body: JSON.stringify({ latitude: city.latitude, longitude: city.longitude }),
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      const msg = body && typeof body.error === 'string' ? body.error : `HTTP ${response.status}`;
      throw new Error(`기상청 날씨: ${msg}`);
    }
    const data = body as Weather | null;
    if (!data || !Number.isFinite(data.temperature)) {
      throw new Error('기상청 날씨: 받은 값이 비어 있습니다');
    }
    // 예전 서버 함수는 시간별(hourly)·며칠 치 예보(days)를 주지 않을 수 있다.
    return {
      ...data,
      hourly: Array.isArray(data.hourly) ? data.hourly : [],
      days: Array.isArray(data.days) ? data.days : [],
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 인터넷 미연결·네트워크 실패로 날씨를 불러오지 못했는지 판별한다. */
export function isOfflineWeatherError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!(error instanceof Error)) return false;
  if (error.name === 'AbortError') return true;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('network_offline') ||
    msg.includes('failed to fetch') ||
    msg.includes('network request failed') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('internet') ||
    msg.includes('offline')
  );
}

/**
 * 고른 지역의 지금 날씨와 오늘 최고·최저 기온을 가져온다.
 * 국내는 기상청, 해외는 Open-Meteo. 기상청이 실패하면 Open-Meteo 로 한 번 더 시도한다.
 */
export async function fetchWeather(city: City): Promise<Weather> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('NETWORK_OFFLINE');
  }
  const key = `${city.id}:${city.latitude.toFixed(4)}:${city.longitude.toFixed(4)}`;
  const existing = inFlightWeather.get(key);
  if (existing) return existing;

  const task = (async () => {
    if (!isInKorea(city) || !hasSupabaseConfig) {
      return await fetchOpenMeteoWeather(city);
    }
    try {
      const kma = await fetchKmaWeather(city);
      if (kma.hourly.length > 0) return kma;
      // 서버 함수(kma-weather) 재배포 전이라 hourly 가 비어 있으면 Open-Meteo 시간별 예보로 보충한다.
      try {
        const fallback = await fetchOpenMeteoWeather(city);
        return { ...kma, hourly: fallback.hourly };
      } catch {
        return kma;
      }
    } catch (kmaError) {
      console.warn('[날씨] 기상청 실패, Open-Meteo 로 다시 시도', kmaError);
      return await fetchOpenMeteoWeather(city);
    }
  })();

  inFlightWeather.set(key, task);
  try {
    return await task;
  } finally {
    inFlightWeather.delete(key);
  }
}

/** Open-Meteo 에서 날씨를 받아 온다. 10초 안에 답이 없으면 실패로 본다. */
async function fetchOpenMeteoWeather(city: City): Promise<Weather> {
  const params = new URLSearchParams({
    latitude: String(city.latitude),
    longitude: String(city.longitude),
    current: 'temperature_2m,apparent_temperature,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone: 'Asia/Seoul',
    forecast_days: '3',
  });

  const response = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!response.ok) throw new Error(`날씨를 불러오지 못했습니다 (${response.status})`);
  const data: ForecastResponse = await response.json();

  const currentHourPrefix = data.current.time ? data.current.time.slice(0, 13) : '';
  const hourly: HourForecast[] = [];
  if (data.hourly?.time) {
    for (let i = 0; i < data.hourly.time.length && hourly.length < 12; i++) {
      const slot = data.hourly.time[i]; // 'YYYY-MM-DDTHH:00'
      if (currentHourPrefix && slot.slice(0, 13) <= currentHourPrefix) continue;
      const date = slot.slice(0, 10);
      const hour = Number(slot.slice(11, 13));
      const temperature = data.hourly.temperature_2m[i];
      if (!Number.isFinite(hour) || !Number.isFinite(temperature)) continue;
      hourly.push({
        date,
        hour,
        temperature,
        rainChance: data.hourly.precipitation_probability?.[i] ?? null,
        code: data.hourly.weather_code[i] ?? 0,
        isDay: (data.hourly.is_day?.[i] ?? (hour >= 6 && hour < 19 ? 1 : 0)) === 1,
      });
    }
  }

  return {
    temperature: data.current.temperature_2m,
    feelsLike: data.current.apparent_temperature,
    high: data.daily.temperature_2m_max[0],
    low: data.daily.temperature_2m_min[0],
    rainChance: data.daily.precipitation_probability_max[0] ?? null,
    code: data.current.weather_code,
    isDay: data.current.is_day === 1,
    hourly,
    days: data.daily.time.map((date, i) => ({
      date,
      high: data.daily.temperature_2m_max[i],
      low: data.daily.temperature_2m_min[i],
      rainChance: data.daily.precipitation_probability_max[i] ?? null,
      code: data.daily.weather_code[i],
    })),
  };
}

// 글자로 바꾸는 도우미는 weather-format.ts 에 있다. 예전처럼 여기서도 가져다 쓸 수 있게 다시 내보낸다.
export { describeWeather, formatTemperature } from './weather-format';
