import 'maplibre-gl/dist/maplibre-gl.css';

import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';

import { useThemeMode } from '@/hooks/use-theme';
import {
  lastPlace,
  mapStyleUrl,
  ROUTE_COLORS,
  routeBounds,
  routeEnds,
  routeLines,
} from '@/lib/route-map';
import type { Route } from '@/lib/run-track';

import type { RouteMapProps } from './route-map';

export const mapSupported = true;

/** 달린 길을 지도 위에 그린다. (웹) 휴대폰 앱에서는 route-map.tsx 가 쓰인다. */
export function RouteMap({
  route,
  color,
  follow = false,
  interactive = false,
  onFail,
}: RouteMapProps) {
  const { resolvedScheme } = useThemeMode();
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  /** 지도를 만들 때의 길. 그 뒤로 바뀐 것은 아래의 효과가 넣는다 */
  const first = useRef<Route>(route);
  const fail = useRef(onFail);

  useEffect(() => {
    fail.current = onFail;
  }, [onFail]);

  useEffect(() => {
    let stale = false;
    let made: MapLibreMap | null = null;
    // 지도 코드는 커서, 지도를 처음 볼 때만 받는다.
    void import('maplibre-gl')
      .then(({ default: maplibre }) => {
        if (stale || !box.current) return;
        const center = lastPlace(first.current);
        const bounds = routeBounds(first.current);
        const created = new maplibre.Map({
          container: box.current,
          style: mapStyleUrl(resolvedScheme),
          interactive,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          ...(follow && center
            ? { center, zoom: 15.5 }
            : bounds
              ? { bounds, fitBoundsOptions: { padding: 36 } }
              : null),
        });
        made = created;
        created.touchZoomRotate.disableRotation();
        let styled = false;
        created.on('error', () => {
          // 지도 조각 몇 개를 못 받은 것은 괜찮다. 지도 자체를 못 불러왔을 때만 알린다.
          if (!styled) fail.current();
        });
        created.once('style.load', () => {
          styled = true;
          created.addSource('route', { type: 'geojson', data: routeLines(first.current) });
          created.addSource('route-ends', { type: 'geojson', data: routeEnds(first.current) });
          const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
          created.addLayer({
            id: 'route-edge',
            type: 'line',
            source: 'route',
            layout: round,
            paint: { 'line-color': ROUTE_COLORS.edge, 'line-width': 8 },
          });
          created.addLayer({
            id: 'route-line',
            type: 'line',
            source: 'route',
            layout: round,
            paint: { 'line-color': color, 'line-width': 5 },
          });
          created.addLayer({
            id: 'route-ends-dot',
            type: 'circle',
            source: 'route-ends',
            paint: {
              'circle-color': ['get', 'color'],
              'circle-radius': 7,
              'circle-stroke-color': ROUTE_COLORS.edge,
              'circle-stroke-width': 3,
            },
          });
          setMap(created);
        });
      })
      // 그래픽 기능(WebGL)을 꺼 둔 브라우저나 인터넷이 없을 때다.
      .catch(() => fail.current());
    return () => {
      stale = true;
      made?.remove();
      setMap(null);
    };
  }, [resolvedScheme, color, follow, interactive]);

  useEffect(() => {
    first.current = route;
    if (!map) return;
    map.getSource<GeoJSONSource>('route')?.setData(routeLines(route));
    map.getSource<GeoJSONSource>('route-ends')?.setData(routeEnds(route));
    const center = lastPlace(route);
    if (follow && center) map.easeTo({ center, duration: 800 });
  }, [map, route, follow]);

  return <div ref={box} style={{ position: 'absolute', inset: 0 }} />;
}
