import type { RunSplitJson } from './database.types';

/**
 * 달리면서 받은 위치(GPS)로 거리·페이스·구간 기록을 계산한다.
 * 화면이나 휴대폰 기능을 쓰지 않는 순수한 계산만 있다. 위치를 받아 오는 일은 run-location.ts 가 맡는다.
 */

/** 휴대폰이 알려 준 위치 하나 */
export type Fix = {
  lat: number;
  lng: number;
  /** 잰 시각(1970년부터의 밀리초) */
  at: number;
  /** 오차(m). 모르면 null */
  accuracy: number | null;
};

/** 지나간 자리: [위도, 경도, 그때까지 달린 시간(초)] */
export type TrackPoint = readonly [lat: number, lng: number, seconds: number];

export type RunTrack = {
  /** 이어 달린 길들. 잠깐 멈췄다가 다시 달리면 새 길이 시작된다 */
  segments: readonly (readonly TrackPoint[])[];
  /** 달린 거리(km) */
  km: number;
};

export const EMPTY_TRACK: RunTrack = { segments: [], km: 0 };

/** 오차가 이보다 크면(m) 건물 안이거나 위성을 못 찾은 것이라 믿지 않는다. */
const MAX_ACCURACY = 35;
/** 이보다 빠르면(m/초) 위치가 튄 것이다. 100m 세계 기록이 초속 10.4m 정도다. */
const MAX_SPEED = 11;
/** 이만큼은 움직여야(m) 달린 것으로 센다. 가만히 서 있어도 위치가 조금씩 흔들리기 때문이다. */
const MIN_STEP = 4;
const MAX_MIN_STEP = 12;

const EARTH_RADIUS = 6371008.8;
const toRadians = (degree: number) => (degree * Math.PI) / 180;

/** 두 자리 사이의 거리(m) */
export function metersBetween(
  a: readonly [number, number, ...unknown[]],
  b: readonly [number, number, ...unknown[]],
): number {
  const dLat = toRadians(b[0] - a[0]);
  const dLng = toRadians(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a[0])) * Math.cos(toRadians(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 새 길을 시작한다. 달리기를 시작하거나 멈췄다가 다시 달릴 때 부른다. */
export function openSegment(track: RunTrack): RunTrack {
  const last = track.segments.at(-1);
  return last && last.length === 0 ? track : { ...track, segments: [...track.segments, []] };
}

/**
 * 위치 하나를 보탠다. 믿을 수 없거나 거의 움직이지 않았으면 그대로 돌려준다.
 * @param seconds 그 위치를 잰 때까지 달린 시간(초)
 */
export function addFix(track: RunTrack, fix: Fix, seconds: number): RunTrack {
  if (fix.accuracy !== null && fix.accuracy > MAX_ACCURACY) return track;
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return track;
  const opened = track.segments.length > 0 ? track : openSegment(track);
  const segment = opened.segments[opened.segments.length - 1];
  const point: TrackPoint = [fix.lat, fix.lng, seconds];
  const before = segment.at(-1);
  let km = opened.km;
  if (before) {
    const elapsed = seconds - before[2];
    if (elapsed <= 0) return track;
    const meters = metersBetween(before, point);
    // 오차가 클수록 더 많이 움직여야 센다.
    const step = Math.min(MAX_MIN_STEP, Math.max(MIN_STEP, (fix.accuracy ?? 0) / 2));
    if (meters < step) return track;
    if (meters / elapsed > MAX_SPEED) {
      if (segment.length > 1) return track;
      // 위성을 막 잡았을 때는 첫 위치가 엉뚱한 일이 많다. 거리에 넣지 않고 여기서 다시 시작한다.
      return { ...opened, segments: [...opened.segments.slice(0, -1), [point]] };
    }
    km += meters / 1000;
  }
  return { segments: [...opened.segments.slice(0, -1), [...segment, point]], km };
}

/** 요즘 페이스를 구할 때 돌아보는 시간(초) */
const PACE_WINDOW = 30;

/** 방금 전 30초쯤의 페이스(초/km). 거의 멈춰 있으면 null */
export function currentPace(track: RunTrack, seconds: number): number | null {
  const segment = track.segments.at(-1) ?? [];
  let meters = 0;
  let from = segment.length - 1;
  while (from > 0 && segment[from][2] > seconds - PACE_WINDOW) {
    meters += metersBetween(segment[from - 1], segment[from]);
    from -= 1;
  }
  if (from < 0 || meters < 20) return null;
  // 마지막 위치를 받은 뒤 흐른 시간도 넣어야, 멈춰 섰을 때 페이스가 느려진다.
  const pace = (seconds - segment[from][2]) / (meters / 1000);
  return pace < 1800 ? pace : null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

/** 1km 마다의 구간 기록. 남은 거리는 마지막 줄에 넣는다. */
export function kilometerMarks(track: RunTrack, totalSeconds: number): RunSplitJson[] {
  /** 1km, 2km, … 를 지난 때(초) */
  const marks: number[] = [];
  let km = 0;
  for (const segment of track.segments) {
    for (let i = 1; i < segment.length; i += 1) {
      const step = metersBetween(segment[i - 1], segment[i]) / 1000;
      // 한 번에 1km 넘게 건너뛰는 일도 있을 수 있어서(터널) 되풀이한다.
      while (step > 0 && km + step >= marks.length + 1) {
        const ratio = (marks.length + 1 - km) / step;
        marks.push(segment[i - 1][2] + (segment[i][2] - segment[i - 1][2]) * ratio);
      }
      km += step;
    }
  }
  const rounded = marks.map(Math.round);
  const splits = rounded.map((mark, index) => ({
    km: 1,
    seconds: Math.max(1, mark - (rounded[index - 1] ?? 0)),
  }));
  const rest = round2(km - marks.length);
  const restSeconds = Math.round(totalSeconds) - (rounded.at(-1) ?? 0);
  // 몇 미터만 남은 줄은 페이스가 들쭉날쭉해서 보여 주지 않는다.
  if (rest >= 0.05 && restSeconds > 0) splits.push({ km: rest, seconds: restSeconds });
  return splits;
}

// ───────────────────────── 달린 길 ─────────────────────────

/** 저장하고 그리는 데 쓰는 길: [위도, 경도] 들의 목록들 */
export type Route = readonly (readonly (readonly [number, number])[])[];

/** 점 p 가 a–b 를 잇는 선에서 떨어진 거리(m). 가까운 거리라서 평평하다고 본다. */
function offLine(p: TrackPoint, a: TrackPoint, b: TrackPoint): number {
  const scale = Math.cos(toRadians(a[0]));
  const unit = toRadians(1) * EARTH_RADIUS;
  const [px, py] = [(p[1] - a[1]) * scale * unit, (p[0] - a[0]) * unit];
  const [bx, by] = [(b[1] - a[1]) * scale * unit, (b[0] - a[0]) * unit];
  const length = bx * bx + by * by;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / length));
  return Math.hypot(px - t * bx, py - t * by);
}

/** 모양이 그대로 보일 만큼만 남기고 점을 줄인다. (더글러스-포이커 방법) */
function simplify(points: readonly TrackPoint[], tolerance: number): TrackPoint[] {
  if (points.length <= 2) return [...points];
  const keep = new Set([0, points.length - 1]);
  const ranges: [number, number][] = [[0, points.length - 1]];
  for (let range = ranges.pop(); range; range = ranges.pop()) {
    const [from, to] = range;
    let far = -1;
    let farthest = tolerance;
    for (let i = from + 1; i < to; i += 1) {
      const off = offLine(points[i], points[from], points[to]);
      if (off > farthest) {
        farthest = off;
        far = i;
      }
    }
    if (far > 0) {
      keep.add(far);
      ranges.push([from, far], [far, to]);
    }
  }
  return points.filter((_, index) => keep.has(index));
}

const round5 = (value: number) => Math.round(value * 1e5) / 1e5;

export function routeOf(track: RunTrack): Route {
  return track.segments
    .map((segment) =>
      simplify(segment, 3).map((point) => [round5(point[0]), round5(point[1])] as const),
    )
    .filter((segment) => segment.length > 1);
}

export type RouteDrawing = {
  /** 이어진 길마다의 SVG 선 */
  paths: string[];
  start: readonly [number, number];
  end: readonly [number, number];
};

/** 달린 길을 width×height 상자 한가운데에 꽉 차게 그린다. 북쪽이 위다. 그릴 것이 없으면 null */
export function drawRoute(
  route: Route,
  width: number,
  height: number,
  padding = 0,
): RouteDrawing | null {
  const all = route.flat();
  if (all.length < 2) return null;
  const lats = all.map((point) => point[0]);
  const lngs = all.map((point) => point[1]);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  // 적도에서 멀수록 경도 1도의 폭이 좁아진다.
  const squeeze = Math.cos(toRadians((south + north) / 2));
  const spanX = (east - west) * squeeze;
  const spanY = north - south;
  if (spanX === 0 && spanY === 0) return null;
  const scale = Math.min(
    spanX > 0 ? (width - padding * 2) / spanX : Infinity,
    spanY > 0 ? (height - padding * 2) / spanY : Infinity,
  );
  const left = (width - spanX * scale) / 2;
  const top = (height - spanY * scale) / 2;
  const place = ([lat, lng]: readonly [number, number]) =>
    [
      Math.round((left + (lng - west) * squeeze * scale) * 10) / 10,
      Math.round((top + (north - lat) * scale) * 10) / 10,
    ] as const;
  return {
    paths: route
      .filter((segment) => segment.length > 1)
      .map((segment) => `M${segment.map((point) => place(point).join(' ')).join('L')}`),
    start: place(all[0]),
    end: place(all[all.length - 1]),
  };
}
