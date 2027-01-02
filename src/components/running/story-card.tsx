import type { Ref } from 'react';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
  TSpan,
} from 'react-native-svg';

import type { RunSplitJson } from '@/lib/database.types';
import { drawRoute, type Route } from '@/lib/run-track';

/**
 * 인스타그램 스토리에 올릴 그림(1080×1920).
 * 전부 SVG 로 그려서, 화면에 보이는 미리보기가 그대로 PNG 그림이 된다.
 * 스토리의 위아래는 인스타그램의 이름과 답장 칸에 가려지므로 가운데(y 270~1580)에만 그린다.
 */

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

export type StoryStyle = 'night' | 'sunset' | 'clear';

export const STORY_STYLES: readonly { value: StoryStyle; label: string }[] = [
  { value: 'night', label: '밤' },
  { value: 'sunset', label: '노을' },
  { value: 'clear', label: '투명 배경' },
];

/** 색: 배경(위→아래), 길, 흐린 글자 */
const COLORS: Record<StoryStyle, { background: [string, string] | null; line: string; dim: string }> =
  {
    night: { background: ['#0B1026', '#27346F'], line: '#FFD43B', dim: '#B8C1EC' },
    sunset: { background: ['#7A1F5C', '#E4572E'], line: '#FFE8A3', dim: '#FFDCCB' },
    clear: { background: null, line: '#FFD43B', dim: '#FFFFFF' },
  };

const WHITE = '#FFFFFF';
const LEFT = 96;
const INNER = STORY_WIDTH - LEFT * 2;
/** 길 그림이 들어가는 상자의 위쪽과 높이 */
const ART_TOP = 440;
const ART_HEIGHT = 560;

export type StoryData = {
  title: string;
  date: string;
  /** 거리(예: 5.02). 거리를 적지 않았으면 null */
  km: string | null;
  time: string;
  /** 시간 말고 더 보여 줄 것들 (페이스, 칼로리, 심박수) */
  stats: readonly { label: string; value: string }[];
  /** 최고 기록을 세웠을 때의 한 줄 */
  record: string | null;
  route: Route | null;
  splits: readonly RunSplitJson[];
};

export function StoryCard({
  ref,
  data,
  look,
  width,
}: {
  ref?: Ref<Svg>;
  data: StoryData;
  look: StoryStyle;
  /** 미리보기의 너비. 높이는 9:16 으로 따라간다 */
  width: number;
}) {
  const { background, line, dim } = COLORS[look];
  const shadow = background === null;
  const route = data.route ? drawRoute(data.route, INNER, ART_HEIGHT, 24) : null;
  const columns = [{ label: '시간', value: data.time }, ...data.stats].slice(0, 3);
  return (
    <Svg
      ref={ref}
      width={width}
      height={(width * STORY_HEIGHT) / STORY_WIDTH}
      viewBox={`0 0 ${STORY_WIDTH} ${STORY_HEIGHT}`}>
      {background ? (
        <>
          <Defs>
            <LinearGradient id="story-background" x1="0" y1="0" x2="0.35" y2="1">
              <Stop offset="0" stopColor={background[0]} />
              <Stop offset="1" stopColor={background[1]} />
            </LinearGradient>
          </Defs>
          <Rect width={STORY_WIDTH} height={STORY_HEIGHT} fill="url(#story-background)" />
        </>
      ) : null}

      <Label x={LEFT} y={320} size={64} weight="800" color={WHITE} shadow={shadow}>
        {data.title}
      </Label>
      <Label x={LEFT} y={384} size={38} weight="500" color={dim} shadow={shadow}>
        {data.date}
      </Label>

      {route ? (
        <G x={LEFT} y={ART_TOP}>
          {route.paths.map((path, index) => (
            <G key={index} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <Path
                d={path}
                stroke={shadow ? '#000000' : line}
                strokeOpacity={shadow ? 0.3 : 0.18}
                strokeWidth={shadow ? 24 : 40}
              />
              <Path d={path} stroke={line} strokeWidth={14} />
            </G>
          ))}
          <Circle cx={route.start[0]} cy={route.start[1]} r={17} fill={WHITE} />
          <Circle cx={route.end[0]} cy={route.end[1]} r={24} fill={WHITE} />
          <Circle cx={route.end[0]} cy={route.end[1]} r={13} fill="#E03131" />
        </G>
      ) : (
        <SplitBars splits={data.splits} color={line} shadow={shadow} />
      )}

      {data.km ? (
        <Label
          x={LEFT - 8}
          y={1240}
          // 100km 를 넘으면 글자가 넘치므로 줄인다.
          size={data.km.length > 5 ? 200 : 250}
          weight="800"
          color={WHITE}
          shadow={shadow}
          unit="km">
          {data.km}
        </Label>
      ) : null}

      {columns.map((column, index) => (
        <G key={column.label} x={LEFT + (INNER / 3) * index} y={1340}>
          <Label x={0} y={0} size={34} weight="500" color={dim} shadow={shadow}>
            {column.label}
          </Label>
          <Label x={0} y={72} size={62} weight="800" color={WHITE} shadow={shadow}>
            {column.value}
          </Label>
        </G>
      ))}

      {data.record ? (
        <Label x={LEFT} y={1492} size={38} weight="700" color={line} shadow={shadow}>
          {data.record}
        </Label>
      ) : null}
      <Label x={LEFT} y={1572} size={36} weight="700" color={dim} shadow={shadow}>
        멀어서
      </Label>
    </Svg>
  );
}

/** 길이 없는 기록은 구간마다의 빠르기를 막대로 그린다. 높을수록 빠르다. */
function SplitBars({
  splits,
  color,
  shadow,
}: {
  splits: readonly RunSplitJson[];
  color: string;
  shadow: boolean;
}) {
  if (splits.length < 2) return null;
  const speeds = splits.map((split) => split.km / split.seconds);
  const fastest = Math.max(...speeds);
  const step = INNER / splits.length;
  const gap = Math.min(18, step * 0.25);
  return (
    <G x={LEFT} y={ART_TOP}>
      {speeds.map((speed, index) => {
        const height = Math.max(24, (speed / fastest) * (ART_HEIGHT - 40));
        return (
          <Rect
            key={index}
            x={index * step}
            y={ART_HEIGHT - height}
            width={Math.min(140, step - gap)}
            height={height}
            rx={Math.min(16, (step - gap) / 2)}
            fill={color}
            fillOpacity={speed === fastest ? 1 : 0.55}
            stroke="#000000"
            strokeOpacity={shadow ? 0.25 : 0}
            strokeWidth={shadow ? 3 : 0}
          />
        );
      })}
    </G>
  );
}

/** 글자. 배경이 없을 때는 밝은 사진 위에서도 읽히도록 그림자를 깐다. */
function Label({
  x,
  y,
  size,
  weight,
  color,
  shadow,
  unit,
  children,
}: {
  x: number;
  y: number;
  size: number;
  weight: '500' | '700' | '800';
  color: string;
  shadow: boolean;
  unit?: string;
  children: string;
}) {
  const text = (offset: number, fill: string, opacity: number) => (
    <SvgText
      x={x + offset}
      y={y + offset}
      fill={fill}
      fillOpacity={opacity}
      fontSize={size}
      fontWeight={weight}
      fontFamily="sans-serif">
      {children}
      {unit ? <TSpan fontSize={size * 0.34}>{` ${unit}`}</TSpan> : null}
    </SvgText>
  );
  return (
    <>
      {shadow ? text(4, '#000000', 0.45) : null}
      {text(0, color, 1)}
    </>
  );
}
