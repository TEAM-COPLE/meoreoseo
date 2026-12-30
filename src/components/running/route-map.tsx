import type * as MapLibreModule from '@maplibre/maplibre-react-native';
import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, TurboModuleRegistry } from 'react-native';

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

function load(): typeof MapLibreModule | null {
  // 예전 앱처럼 지도가 들어 있지 않은 환경. 없는데 불러오면 앱이 꺼지므로 먼저 확인한다.
  if (Platform.OS === 'web' || !TurboModuleRegistry.get('MLRNMapViewModule')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@maplibre/maplibre-react-native') as typeof MapLibreModule;
  } catch {
    return null;
  }
}

const MapLibre = load();

export const mapSupported = MapLibre !== null;

export type RouteMapProps = {
  route: Route;
  color: string;
  /** 지금 있는 곳을 따라간다. 아니면 길 전체를 보여 준다 */
  follow?: boolean;
  /** 손가락으로 움직이고 확대할 수 있는지 */
  interactive?: boolean;
  onFail: () => void;
};

/** 달린 길을 지도 위에 그린다. (휴대폰) 웹에서는 route-map.web.tsx 가 쓰인다. */
export function RouteMap(props: RouteMapProps) {
  return MapLibre ? <NativeRouteMap {...props} library={MapLibre} /> : null;
}

function NativeRouteMap({
  library: { Camera, GeoJSONSource, Layer, Map },
  route,
  color,
  follow = false,
  interactive = false,
  onFail,
}: RouteMapProps & { library: typeof MapLibreModule }) {
  const { resolvedScheme } = useThemeMode();
  const camera = useRef<MapLibreModule.CameraRef>(null);
  const ready = useRef(false);
  const center = lastPlace(route);
  const bounds = routeBounds(route);
  const [lng, lat] = center ?? [];

  useEffect(() => {
    if (!follow || !ready.current || lng === undefined || lat === undefined) return;
    camera.current?.easeTo({ center: [lng, lat], duration: 800 });
  }, [follow, lng, lat]);

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyleUrl(resolvedScheme)}
      // 스크롤되는 화면과 창 안에서도 자리가 어긋나지 않는 방식
      androidView="texture"
      dragPan={interactive}
      touchZoom={interactive}
      doubleTapZoom={interactive}
      doubleTapHoldZoom={interactive}
      touchRotate={false}
      touchPitch={false}
      compass={false}
      logo={false}
      attribution={false}
      onDidFinishLoadingMap={() => {
        ready.current = true;
      }}
      onDidFailLoadingMap={onFail}>
      <Camera
        ref={camera}
        initialViewState={
          follow && center
            ? { center, zoom: 15.5 }
            : bounds
              ? { bounds, padding: { top: 36, right: 36, bottom: 36, left: 36 } }
              : undefined
        }
      />
      <GeoJSONSource id="route" data={routeLines(route)}>
        <Layer
          id="route-edge"
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': ROUTE_COLORS.edge, 'line-width': 8 }}
        />
        <Layer
          id="route-line"
          type="line"
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': color, 'line-width': 5 }}
        />
      </GeoJSONSource>
      <GeoJSONSource id="route-ends" data={routeEnds(route)}>
        <Layer
          id="route-ends-dot"
          type="circle"
          paint={{
            'circle-color': ['get', 'color'],
            'circle-radius': 7,
            'circle-stroke-color': ROUTE_COLORS.edge,
            'circle-stroke-width': 3,
          }}
        />
      </GeoJSONSource>
    </Map>
  );
}
