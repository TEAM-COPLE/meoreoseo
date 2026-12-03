import { Box, Button, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  padding,
  size,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import { INITIAL_DASHBOARD_WIDGET_PROPS, type DashboardWidgetProps } from './types';

function DashboardCompactLightWidgetLayout(
  props: DashboardWidgetProps
) {
  'widget';

  const c = {
    bg: '#FFFFFF',
    surface: '#F4F4F7',
    text: '#111114',
    textSecondary: '#6E6E7A',
    tint: '#111114',
    tintSoft: '#EFEFF4',
    onTint: '#FFFFFF',
    success: '#0E9F6E',
    warm: '#D97706',
    danger: '#DC263F',
    dangerSoft: '#FFF0F2',
  };

  return (
    <Box
      contentAlignment="center"
      modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), padding(10, 8, 10, 8)]}>
      <Button
        {...({ target: 'open:/' } as object)}
        colors={{ containerColor: c.bg, contentColor: c.text }}
        contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}
        modifiers={[fillMaxWidth()]}>
        <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          <Box modifiers={[size(8, 8), background(c.tint), cornerRadius(99)]} />
          <Spacer modifiers={[width(6)]} />
          <Text color={c.text} style={{ fontSize: 13, fontWeight: '700' }}>
            오늘
          </Text>
          <Spacer modifiers={[width(8)]} />
          <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 3, 7, 3)]}>
            <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
              {`할 일 ${props.todoPendingCount}`}
            </Text>
          </Box>
          <Spacer modifiers={[width(5)]} />
          <Box modifiers={[background(c.surface), cornerRadius(99), padding(7, 3, 7, 3)]}>
            <Text color={c.warm} style={{ fontSize: 11, fontWeight: '700' }}>
              {`일정 ${props.eventCount}`}
            </Text>
          </Box>
          <Spacer modifiers={[width(5)]} />
          <Box modifiers={[background(c.surface), cornerRadius(99), padding(7, 3, 7, 3)]}>
            <Text color={c.success} style={{ fontSize: 11, fontWeight: '700' }}>
              {`루틴 ${props.routineDoneCount}/${props.routineTotalCount}`}
            </Text>
          </Box>
          <Spacer modifiers={[width(5)]} />
          <Text
            color={c.textSecondary}
            maxLines={1}
            overflow="ellipsis"
            style={{ fontSize: 11, fontWeight: '600' }}>
            {props.studyDurationLabel}
          </Text>
        </Row>
      </Button>
    </Box>
  );
}

export default createWidget<DashboardWidgetProps>(
  'DashboardCompactLightWidget',
  DashboardCompactLightWidgetLayout,
  INITIAL_DASHBOARD_WIDGET_PROPS,
);
