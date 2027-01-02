import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useChartColor } from '@/components/gym/charts';
import { useTheme } from '@/hooks/use-theme';
import { drawRoute, type Route } from '@/lib/run-track';

/** 달린 길을 선으로 그린다. 지도는 없고 모양만 보여 준다. 초록 점이 출발, 빨간 점이 도착이다. */
export function RouteLine({ route, height = 200 }: { route: Route; height?: number }) {
  const theme = useTheme();
  const color = useChartColor();
  const [width, setWidth] = useState(0);
  const drawing = width > 0 ? drawRoute(route, width, height, 14) : null;
  return (
    <View
      accessible
      accessibilityLabel="달린 길 그림"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ height }}>
      {drawing ? (
        <Svg width={width} height={height}>
          {drawing.paths.map((path, index) => (
            <Path
              key={index}
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          <Circle
            cx={drawing.start[0]}
            cy={drawing.start[1]}
            r={6}
            fill={theme.success}
            stroke={theme.backgroundElement}
            strokeWidth={2}
          />
          <Circle
            cx={drawing.end[0]}
            cy={drawing.end[1]}
            r={6}
            fill={theme.danger}
            stroke={theme.backgroundElement}
            strokeWidth={2}
          />
        </Svg>
      ) : null}
    </View>
  );
}
