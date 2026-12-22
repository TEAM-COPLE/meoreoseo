import { Box, Button, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  padding,
  paddingAll,
  size,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { INITIAL_DASHBOARD_WIDGET_PROPS, type DashboardWidgetProps } from './types';

function DashboardMediumWidgetLayout(
  props: DashboardWidgetProps,
  environment: WidgetEnvironment,
) {
  'widget';

  const fallback = {
    bg: '#0A0A0BFF',
    surface: '#18181DFF',
    headerBg: '#00000000',
    checkEmpty: '#FFFFFF33',
    text: '#FFFFFF',
    textSecondary: '#A1A1AA',
    tint: '#F4F4F5',
    tintSoft: '#27272EFF',
    onTint: '#09090B',
    success: '#4ADE80',
    warm: '#FCD34D',
    danger: '#FF7B89',
    dangerSoft: '#3B151BFF',
  };
  const c =
    (props.useSystemTheme && environment?.colorScheme === 'light'
      ? props.themeLight
      : props.themeDark) ?? fallback;

  const firstTodo = props.todos.find((t) => !t.done) ?? props.todos[0] ?? null;
  const firstEvent = props.events[0] ?? null;

  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), paddingAll(12)]}>
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/' } as object)}
            colors={{ containerColor: c.headerBg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.tint), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                멀어서 · 오늘
              </Text>
              <Spacer modifiers={[width(6)]} />
              <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                <Text color={c.tint} style={{ fontSize: 10, fontWeight: '700' }}>
                  {`루틴 ${props.routineDoneCount}/${props.routineTotalCount} · 공부 ${props.studyDurationLabel}`}
                </Text>
              </Box>
            </Row>
          </Button>
        </Box>
      </Box>

      <Spacer modifiers={[height(8)]} />

      <Button
        {...({ target: 'open:/todos' } as object)}
        colors={{ containerColor: c.surface, contentColor: c.text }}
        contentPadding={{ start: 10, top: 6, end: 10, bottom: 6 }}
        modifiers={[fillMaxWidth(), cornerRadius(10)]}>
        <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
            {`할 일 (${props.todoPendingCount})`}
          </Text>
          <Spacer modifiers={[width(8)]} />
          <Text
            color={firstTodo ? c.text : c.textSecondary}
            maxLines={1}
            overflow="ellipsis"
            style={{ fontSize: 12, fontWeight: '500' }}>
            {firstTodo ? firstTodo.title : '남은 할 일이 없어요'}
          </Text>
        </Row>
      </Button>

      <Spacer modifiers={[height(6)]} />

      <Button
        {...({ target: 'open:/calendar' } as object)}
        colors={{ containerColor: c.surface, contentColor: c.text }}
        contentPadding={{ start: 10, top: 6, end: 10, bottom: 6 }}
        modifiers={[fillMaxWidth(), cornerRadius(10)]}>
        <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
          <Text color={c.warm} style={{ fontSize: 11, fontWeight: '700' }}>
            {`일정 (${props.eventCount})`}
          </Text>
          <Spacer modifiers={[width(8)]} />
          <Text
            color={firstEvent ? c.text : c.textSecondary}
            maxLines={1}
            overflow="ellipsis"
            style={{ fontSize: 12, fontWeight: '500' }}>
            {firstEvent ? `${firstEvent.timeLabel} ${firstEvent.title}` : '오늘 일정이 없어요'}
          </Text>
        </Row>
      </Button>
    </Column>
  );
}

export default createWidget<DashboardWidgetProps>(
  'DashboardMediumWidget',
  DashboardMediumWidgetLayout,
  INITIAL_DASHBOARD_WIDGET_PROPS,
);
