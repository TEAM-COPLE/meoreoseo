import type { Route } from './run-track';

/**
 * 달린 길을 지도에 그리는 데 쓰는 값들. 휴대폰(route-map.tsx)과 웹(route-map.web.tsx)이 함께 쓴다.
 *
 * 지도 그림은 OpenFreeMap 에서 받는다. 무료이고 API 키가 없다. 지도를 그리려면 보고 있는 지역의
 * 지도 조각을 받아야 하므로, 그 지역이 어디인지는 OpenFreeMap 에 전해진다. 달린 길 자체는 보내지 않는다.
 */

/** 'dark' 지도는 너무 까매서 길과 건물이 안 보인다. 어두운 화면에는 남색인 'fiord'를 쓴다. */
export const mapStyleUrl = (scheme: 'light' | 'dark') =>
  `https://tiles.openfreemap.org/styles/${scheme === 'dark' ? 'fiord' : 'liberty'}`;

/** 지도를 만든 곳. 지도 데이터의 약관에 따라 늘 보여 줘야 한다. */
export const MAP_CREDIT = '지도 OpenFreeMap © OpenMapTiles, 데이터 OpenStreetMap';

export const ROUTE_COLORS = { edge: '#FFFFFF', start: '#2F9E44', end: '#E03131' } as const;

export type LngLat = [number, number];
export type Bounds = [west: number, south: number, east: number, north: number];

const lngLat = ([lat, lng]: readonly [number, number]): LngLat => [lng, lat];

export function routeLines(route: Route): GeoJSON.Feature<GeoJSON.MultiLineString> {
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: route.map((line) => line.map(lngLat)) },
  };
}

/** 출발한 곳과 도착한(지금 있는) 곳 */
export function routeEnds(route: Route): GeoJSON.FeatureCollection<GeoJSON.Point> {
  const all = route.flat();
  const point = (place: readonly [number, number], color: string) =>
    ({
      type: 'Feature',
      properties: { color },
      geometry: { type: 'Point', coordinates: lngLat(place) },
    }) as const;
  return {
    type: 'FeatureCollection',
    features:
      all.length > 0
        ? [point(all[0], ROUTE_COLORS.start), point(all[all.length - 1], ROUTE_COLORS.end)]
        : [],
  };
}

export function lastPlace(route: Route): LngLat | null {
  const last = route.at(-1)?.at(-1);
  return last ? lngLat(last) : null;
}

/** 적어도 이만큼(도, 약 300m)은 보이게 한다. 조금만 달렸을 때 지도가 너무 확대되지 않는다. */
const MIN_SPAN = 0.003;

/** 길이 모두 들어오는 네모 */
export function routeBounds(route: Route): Bounds | null {
  const all = route.flat();
  if (all.length === 0) return null;
  const stretch = (values: number[]) => {
    const [low, high] = [Math.min(...values), Math.max(...values)];
    const extra = Math.max(0, MIN_SPAN - (high - low)) / 2;
    return [low - extra, high + extra];
  };
  const [south, north] = stretch(all.map((place) => place[0]));
  const [west, east] = stretch(all.map((place) => place[1]));
  return [west, south, east, north];
}
