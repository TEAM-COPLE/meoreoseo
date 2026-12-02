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

import { INITIAL_ROUTINES_WIDGET_PROPS, type RoutinesWidgetProps } from './types';

function RoutinesWidgetLayout(props: RoutinesWidgetProps, environment: WidgetEnvironment) {
  'widget';

  const isDark = (environment.colorScheme ?? props.colorScheme) === 'dark';
  const c = isDark
    ? {
        bg: '#1F1E2E',
        surface: '#2B2A40',
        text: '#F5F5FA',
        textSecondary: '#8F8FA8',
        tint: '#9B8AFB',
        tintSoft: '#282447',
        warm: '#F5A623',
        success: '#4ADE80',
      }
    : {
        bg: '#FFFFFF',
        surface: '#F4F5FA',
        text: '#171626',
        textSecondary: '#6B6C84',
        tint: '#6354EA',
        tintSoft: '#EEECFD',
        warm: '#D9820B',
        success: '#0E9F6E',
      };

  const nextItem = props.items.find((r) => !r.done) ?? props.items[0] ?? null;

  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(18), paddingAll(12)]}>
      {/* 상단 바: 4x1에서도 루틴 진행률·다음 루틴·추가 버튼이 한눈에 보이도록 배치 */}
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 58, 0)]}>
          <Button
            {...({ target: 'open:/routines' } as object)}
            colors={{ containerColor: c.bg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.warm), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                하루 루틴
              </Text>
              <Spacer modifiers={[width(6)]} />
              <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                <Text color={c.tint} style={{ fontSize: 11, fontWeight: '600' }}>
                  {`${props.doneCount}/${props.totalCount}`}
                </Text>
              </Box>
              {nextItem ? (
                <Row verticalAlignment="center">
                  <Spacer modifiers={[width(6)]} />
                  <Text
                    color={c.textSecondary}
                    maxLines={1}
                    overflow="ellipsis"
                    style={{ fontSize: 11, fontWeight: '500' }}>
                    {`${nextItem.timeLabel} ${nextItem.title}`}
                  </Text>
                </Row>
              ) : null}
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/routines?add=1' } as object)}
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

      <Spacer modifiers={[height(8)]} />

      {props.items.length === 0 ? (
        <Button
          {...({ target: 'open:/routines?add=1' } as object)}
          colors={{ containerColor: c.surface, contentColor: c.textSecondary }}
          contentPadding={{ start: 12, top: 10, end: 12, bottom: 10 }}
          modifiers={[fillMaxSize(), cornerRadius(12)]}>
          <Box contentAlignment="center" modifiers={[fillMaxSize()]}>
            <Text color={c.textSecondary} style={{ fontSize: 12, fontWeight: '500' }}>
              오늘 루틴이 없어요 · 눌러서 추가
            </Text>
          </Box>
        </Button>
      ) : (
        <Column modifiers={[fillMaxWidth()]}>
          {props.items.slice(0, 4).map((item, idx) => (
            <Column key={item.id} modifiers={[fillMaxWidth()]}>
              {idx > 0 ? <Spacer modifiers={[height(5)]} /> : null}
              <Button
                {...({
                  target: `toggle-routine:${item.id}`,
                  onClick: () => {
                    const nextItems = props.items.map((r) =>
                      r.id === item.id ? { ...r, done: !r.done } : r,
                    );
                    const delta = item.done ? -1 : 1;
                    return {
                      doneCount: Math.max(0, props.doneCount + delta),
                      items: nextItems,
                    };
                  },
                } as object)}
                colors={{ containerColor: c.surface, contentColor: c.text }}
                contentPadding={{ start: 10, top: 7, end: 10, bottom: 7 }}
                modifiers={[fillMaxWidth(), cornerRadius(10)]}>
                <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
                  <Box
                    contentAlignment="center"
                    modifiers={[
                      size(18, 18),
                      background(item.done ? c.success : c.bg),
                      cornerRadius(6),
                    ]}>
                    <Text
                      color={item.done ? '#FFFFFF' : c.textSecondary}
                      style={{ fontSize: 11, fontWeight: '700' }}>
                      {item.done ? '✓' : ''}
                    </Text>
                  </Box>
                  <Spacer modifiers={[width(8)]} />
                  <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
                    {item.timeLabel}
                  </Text>
                  <Spacer modifiers={[width(6)]} />
                  <Text
                    color={item.done ? c.textSecondary : c.text}
                    maxLines={1}
                    overflow="ellipsis"
                    style={{
                      fontSize: 12,
                      fontWeight: '500',
                      textDecoration: item.done ? 'lineThrough' : 'none',
                    }}>
                    {item.title}
                  </Text>
                </Row>
              </Button>
            </Column>
          ))}
        </Column>
      )}
    </Column>
  );
}

export default createWidget<RoutinesWidgetProps>(
  'RoutinesWidget',
  RoutinesWidgetLayout,
  INITIAL_ROUTINES_WIDGET_PROPS,
);
