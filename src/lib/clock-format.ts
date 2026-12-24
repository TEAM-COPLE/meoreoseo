import AsyncStorage from '@react-native-async-storage/async-storage';

export type ClockFormat = '12h' | '24h';

export const DEFAULT_CLOCK_FORMAT: ClockFormat = '12h';

const STORAGE_KEY = 'meoreoseo:clock_format_v1';
const LEGACY_TIMETABLE_KEY = 'meoreoseo:timetable_clock_format_v1';

let currentFormat: ClockFormat = DEFAULT_CLOCK_FORMAT;
let hydrated = false;
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

function normalizeFormat(raw: unknown): ClockFormat | null {
  if (raw === '12h' || raw === '12') return '12h';
  if (raw === '24h' || raw === '24') return '24h';
  return null;
}

export function getClockFormatSnapshot(): ClockFormat {
  return currentFormat;
}

export function subscribeClockFormat(listener: () => void): () => void {
  listeners.add(listener);
  if (!hydrated) {
    void hydrateClockFormat();
  }
  return () => {
    listeners.delete(listener);
  };
}

export async function hydrateClockFormat(): Promise<ClockFormat> {
  if (hydrated) return currentFormat;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = normalizeFormat(raw);
    if (parsed) {
      if (parsed !== currentFormat) {
        currentFormat = parsed;
        notify();
      }
      return currentFormat;
    }
    // 기존 시간표 전용 12/24시간 설정이 있으면 자연스럽게 이어받는다.
    const legacy = normalizeFormat(await AsyncStorage.getItem(LEGACY_TIMETABLE_KEY));
    if (legacy) {
      currentFormat = legacy;
      notify();
      await AsyncStorage.setItem(STORAGE_KEY, legacy).catch(() => {});
    }
  } catch {
    // 저장소 읽기 실패 시 기본값 유지
  }
  return currentFormat;
}

export async function saveClockFormat(next: ClockFormat): Promise<ClockFormat> {
  const normalized: ClockFormat = next === '24h' ? '24h' : '12h';
  currentFormat = normalized;
  hydrated = true;
  notify();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, normalized);
  } catch {
    // 무시
  }
  return normalized;
}

/** (hour: 0..23, minute: 0..59) → 12시간제 '오후 2:30' / 24시간제 '14:30' */
export function formatClockTime(
  hour: number,
  minute: number,
  format: ClockFormat = currentFormat,
): string {
  const safeH = Number.isFinite(hour) ? hour : 0;
  const safeM = Number.isFinite(minute) ? minute : 0;
  const safeHour = ((Math.floor(safeH) % 24) + 24) % 24;
  const safeMinute = Math.max(0, Math.min(59, Math.floor(safeM)));
  const mm = String(safeMinute).padStart(2, '0');
  if (format === '24h') {
    return `${String(safeHour).padStart(2, '0')}:${mm}`;
  }
  const period = safeHour < 12 ? '오전' : '오후';
  const h12 = safeHour % 12 === 0 ? 12 : safeHour % 12;
  return `${period} ${h12}:${mm}`;
}

/** 00:00 기준 분(0..1440) → 12시간제 '오전 9:00' / 24시간제 '09:00' */
export function formatMinutesClock(
  totalMinutes: number,
  format: ClockFormat = currentFormat,
): string {
  const safe = Number.isFinite(totalMinutes)
    ? Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)))
    : 0;
  if (safe === 24 * 60) {
    return format === '24h' ? '24:00' : '오전 12:00';
  }
  return formatClockTime(Math.floor(safe / 60), safe % 60, format);
}

/** 두 분(startMin, endMin)을 범위 문자열로 만든다. */
export function formatMinutesRange(
  startMin: number,
  endMin: number,
  format: ClockFormat = currentFormat,
  separator = ' – ',
): string {
  return `${formatMinutesClock(startMin, format)}${separator}${formatMinutesClock(endMin, format)}`;
}

/** 'HH:MM' 또는 'HH:MM:SS' 문자열 → 설정된 12/24시간제 표기 */
export function formatTimeString(
  time: string | null | undefined,
  format: ClockFormat = currentFormat,
): string {
  if (!time) return '';
  const match = /^(\d{1,2}):(\d{2})/.exec(time.trim());
  if (!match) return time.slice(0, 5);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (
    !Number.isFinite(h) ||
    !Number.isFinite(m) ||
    h < 0 ||
    h > 24 ||
    m < 0 ||
    m > 59 ||
    (h === 24 && m > 0)
  ) {
    return time.slice(0, 5);
  }
  if (h === 24 && m === 0) {
    return format === '24h' ? '24:00' : '오전 12:00';
  }
  return formatClockTime(h, m, format);
}

/** 날씨 시간별 예보용 시 표기. 12시간제: '오전 12시', '오후 3시' / 24시간제: '0시', '15시' */
export function formatClockHour(
  hour24: number,
  format: ClockFormat = currentFormat,
): string {
  const safeHour = ((Math.floor(hour24) % 24) + 24) % 24;
  if (format === '24h') return `${safeHour}시`;
  const period = safeHour < 12 ? '오전' : '오후';
  const h12 = safeHour % 12 === 0 ? 12 : safeHour % 12;
  return `${period} ${h12}시`;
}

/** 시간표 세로 시간 축용 숫자 표기. 12시간제: '12', '1'..'11' / 24시간제: '0'..'23' */
export function formatTimetableAxisHour(
  hour24: number,
  format: ClockFormat = currentFormat,
): string {
  const safeHour = ((Math.floor(hour24) % 24) + 24) % 24;
  if (format === '24h') return String(safeHour);
  const h12 = safeHour % 12;
  return String(h12 === 0 ? 12 : h12);
}

/** ISO 시각 문자열에서 시:분만 설정된 12/24시간제로 표기 */
export function formatIsoTimeOfDay(
  iso: string,
  format: ClockFormat = currentFormat,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return formatClockTime(date.getHours(), date.getMinutes(), format);
}

/** ISO 시각 문자열을 '11월 18일 오후 2:00' 또는 '11월 18일 14:00' 형식으로 표기 */
export function formatMonthDayClock(
  iso: string,
  format: ClockFormat = currentFormat,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${formatClockTime(
    date.getHours(),
    date.getMinutes(),
    format,
  )}`;
}
