import { useCallback, useSyncExternalStore } from 'react';

import {
  getClockFormatSnapshot,
  saveClockFormat,
  subscribeClockFormat,
  type ClockFormat,
} from '@/lib/clock-format';

export function useClockFormat() {
  const format = useSyncExternalStore(
    subscribeClockFormat,
    getClockFormatSnapshot,
    getClockFormatSnapshot,
  );

  const setFormat = useCallback((next: ClockFormat) => {
    void saveClockFormat(next);
  }, []);

  return {
    format,
    is12Hour: format === '12h',
    is24Hour: format === '24h',
    setFormat,
  };
}
