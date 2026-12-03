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

import { INITIAL_TODO_WIDGET_PROPS, type TodoWidgetProps } from './types';

function TodoCompactLightWidgetLayout(props: TodoWidgetProps) {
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

  const nextTodo = props.items.find((t) => !t.done) ?? props.items[0] ?? null;

  return (
    <Box
      contentAlignment="center"
      modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), padding(12, 8, 12, 8)]}>
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 58, 0)]}>
          <Button
            {...({ target: 'open:/todos' } as object)}
            colors={{ containerColor: c.bg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.tint), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                할 일
              </Text>
              <Spacer modifiers={[width(6)]} />
              <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                <Text color={c.tint} style={{ fontSize: 11, fontWeight: '600' }}>
                  {`${props.pendingCount}개`}
                </Text>
              </Box>
              <Spacer modifiers={[width(8)]} />
              <Text
                color={c.textSecondary}
                maxLines={1}
                overflow="ellipsis"
                style={{ fontSize: 12, fontWeight: '500' }}>
                {nextTodo ? nextTodo.title : '남은 할 일이 없어요'}
              </Text>
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/todos?add=1' } as object)}
            colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
            contentPadding={{ start: 8, top: 4, end: 8, bottom: 4 }}
            modifiers={[cornerRadius(99)]}>
            <Box contentAlignment="center">
              <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
                + 추가
              </Text>
            </Box>
          </Button>
        </Box>
      </Box>
    </Box>
  );
}

export default createWidget<TodoWidgetProps>(
  'TodoCompactLightWidget',
  TodoCompactLightWidgetLayout,
  INITIAL_TODO_WIDGET_PROPS,
);
