import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { FlightGlobeMapStyle } from '@/components/study/flight-globe-html';
import type { FlightRoute } from '@/components/study/flight-routes';

const MAP_STYLE_KEY = 'meoreoseo:flight_map_style_v1';
const PASSPORT_KEY = 'meoreoseo:flight_passport_v1';

export type FlightStamp = {
  routeId: string;
  codeTo: string;
  cityTo: string;
  country: string;
  distanceKm: number;
  count: number;
  lastArrivedAt: string;
};

export type FlightPassportData = {
  totalFlights: number;
  totalKm: number;
  totalSeconds: number;
  stamps: Record<string, FlightStamp>;
};

const EMPTY_PASSPORT: FlightPassportData = {
  totalFlights: 0,
  totalKm: 0,
  totalSeconds: 0,
  stamps: {},
};

const mapStyleListeners = new Set<(style: FlightGlobeMapStyle) => void>();
let cachedMapStyle: FlightGlobeMapStyle = 'dark';
let mapStyleLoaded = false;

export function useFlightMapStyle(): [
  FlightGlobeMapStyle,
  (next: FlightGlobeMapStyle | ((prev: FlightGlobeMapStyle) => FlightGlobeMapStyle)) => void,
] {
  const [style, setStyleState] = useState<FlightGlobeMapStyle>(cachedMapStyle);

  useEffect(() => {
    mapStyleListeners.add(setStyleState);
    if (!mapStyleLoaded) {
      mapStyleLoaded = true;
      AsyncStorage.getItem(MAP_STYLE_KEY)
        .then((raw) => {
          if (raw === 'dark' || raw === 'satellite') {
            cachedMapStyle = raw;
            mapStyleListeners.forEach((fn) => fn(raw));
          }
        })
        .catch(() => {});
    }
    return () => {
      mapStyleListeners.delete(setStyleState);
    };
  }, []);

  const setStyle = useCallback(
    (next: FlightGlobeMapStyle | ((prev: FlightGlobeMapStyle) => FlightGlobeMapStyle)) => {
      const resolved = typeof next === 'function' ? next(cachedMapStyle) : next;
      cachedMapStyle = resolved;
      mapStyleListeners.forEach((fn) => fn(resolved));
      AsyncStorage.setItem(MAP_STYLE_KEY, resolved).catch(() => {});
    },
    [],
  );

  return [style, setStyle];
}

const passportListeners = new Set<(data: FlightPassportData) => void>();
let cachedPassport: FlightPassportData = EMPTY_PASSPORT;
let passportLoaded = false;

function parsePassport(raw: string | null): FlightPassportData {
  if (!raw) return EMPTY_PASSPORT;
  try {
    const parsed = JSON.parse(raw) as Partial<FlightPassportData>;
    return {
      totalFlights: typeof parsed.totalFlights === 'number' ? parsed.totalFlights : 0,
      totalKm: typeof parsed.totalKm === 'number' ? parsed.totalKm : 0,
      totalSeconds: typeof parsed.totalSeconds === 'number' ? parsed.totalSeconds : 0,
      stamps: parsed.stamps && typeof parsed.stamps === 'object' ? parsed.stamps : {},
    };
  } catch {
    return EMPTY_PASSPORT;
  }
}

export function useFlightPassport() {
  const [passport, setPassport] = useState<FlightPassportData>(cachedPassport);

  useEffect(() => {
    passportListeners.add(setPassport);
    if (!passportLoaded) {
      passportLoaded = true;
      AsyncStorage.getItem(PASSPORT_KEY)
        .then((raw) => {
          cachedPassport = parsePassport(raw);
          passportListeners.forEach((fn) => fn(cachedPassport));
        })
        .catch(() => {});
    }
    return () => {
      passportListeners.delete(setPassport);
    };
  }, []);

  const recordFlight = useCallback((route: FlightRoute, durationSeconds: number) => {
    const prev = cachedPassport;
    const existing = prev.stamps[route.id];
    const nowIso = new Date().toISOString();
    const nextStamp: FlightStamp = {
      routeId: route.id,
      codeTo: route.codeTo,
      cityTo: route.cityTo,
      country: route.country,
      distanceKm: route.distanceKm,
      count: (existing?.count ?? 0) + 1,
      lastArrivedAt: nowIso,
    };
    const next: FlightPassportData = {
      totalFlights: prev.totalFlights + 1,
      totalKm: prev.totalKm + route.distanceKm,
      totalSeconds: prev.totalSeconds + Math.max(0, Math.round(durationSeconds)),
      stamps: {
        ...prev.stamps,
        [route.id]: nextStamp,
      },
    };
    cachedPassport = next;
    passportListeners.forEach((fn) => fn(next));
    AsyncStorage.setItem(PASSPORT_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  return { passport, recordFlight };
}
