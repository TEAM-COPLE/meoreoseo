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

import { INITIAL_HABITS_WIDGET_PROPS, type HabitsWidgetProps } from './types';

function HabitsWidgetLayout(props: HabitsWidgetProps, environment: WidgetEnvironment) {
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

  const nextHabit = props.items.find((h) => !h.done) ?? props.items[0] ?? null;

  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), paddingAll(12)]}>
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 58, 0)]}>
          <Button
            {...({ target: 'open:/habits' } as object)}
            colors={{ containerColor: c.headerBg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.success), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                습관
              </Text>
              <Spacer modifiers={[width(6)]} />
              <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                <Text color={c.tint} style={{ fontSize: 11, fontWeight: '600' }}>
                  {`${props.doneCount}/${props.totalCount}`}
                </Text>
              </Box>
              {nextHabit ? (
                <Row verticalAlignment="center">
                  <Spacer modifiers={[width(6)]} />
                  <Text
                    color={c.textSecondary}
                    maxLines={1}
                    overflow="ellipsis"
                    style={{ fontSize: 11, fontWeight: '500' }}>
                    {nextHabit.name}
                  </Text>
                </Row>
              ) : null}
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/habits?add=1' } as object)}
            colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
            contentPadding={{ start: 8, top: 4, end: 8, bottom: 4 }}
            modifiers={[cornerRadius(8)]}>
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
          {...({ target: 'open:/habits?add=1' } as object)}
          colors={{ containerColor: c.surface, contentColor: c.textSecondary }}
          contentPadding={{ start: 12, top: 12, end: 12, bottom: 12 }}
          modifiers={[fillMaxSize(), cornerRadius(12)]}>
          <Box contentAlignment="center" modifiers={[fillMaxSize()]}>
            <Text color={c.textSecondary} style={{ fontSize: 13, fontWeight: '500' }}>
              등록된 습관이 없어요 · 눌러서 추가
            </Text>
          </Box>
        </Button>
      ) : (
        <Column modifiers={[fillMaxWidth()]}>
          {props.items.slice(0, 4).map((item, idx) => (
            <Column key={item.id} modifiers={[fillMaxWidth()]}>
              {idx > 0 ? <Spacer modifiers={[height(6)]} /> : null}
              <Button
                {...({
                  target: `toggle-habit:${item.id}`,
                  onClick: () => {
                    const nextItems = props.items.map((h) => {
                      if (h.id !== item.id) return h;
                      const nextDone = !h.done;
                      return {
                        ...h,
                        done: nextDone,
                        streak: nextDone ? h.streak + 1 : Math.max(0, h.streak - 1),
                      };
                    });
                    const delta = item.done ? -1 : 1;
                    return {
                      doneCount: Math.max(0, props.doneCount + delta),
                      items: nextItems,
                    };
                  },
                } as object)}
                colors={{ containerColor: c.surface, contentColor: c.text }}
                contentPadding={{ start: 10, top: 8, end: 10, bottom: 8 }}
                modifiers={[fillMaxWidth(), cornerRadius(10)]}>
                <Box modifiers={[fillMaxWidth()]}>
                  <Box
                    contentAlignment="centerStart"
                    modifiers={[fillMaxWidth(), padding(0, 0, item.streak > 0 ? 52 : 0, 0)]}>
                    <Row verticalAlignment="center">
                      <Box
                        contentAlignment="center"
                        modifiers={[
                          size(18, 18),
                          background(item.done ? c.success : c.checkEmpty),
                          cornerRadius(99),
                        ]}>
                        <Text
                          color={item.done ? c.onTint : c.textSecondary}
                          style={{ fontSize: 11, fontWeight: '700' }}>
                          {item.done ? '✓' : ''}
                        </Text>
                      </Box>
                      <Spacer modifiers={[width(8)]} />
                      <Text
                        color={item.done ? c.textSecondary : c.text}
                        maxLines={1}
                        overflow="ellipsis"
                        style={{
                          fontSize: 13,
                          fontWeight: '500',
                          textDecoration: item.done ? 'lineThrough' : 'none',
                        }}>
                        {item.name}
                      </Text>
                    </Row>
                  </Box>
                  {item.streak > 0 ? (
                    <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
                      <Text color={c.warm} style={{ fontSize: 11, fontWeight: '600' }}>
                        {`🔥 ${item.streak}일`}
                      </Text>
                    </Box>
                  ) : null}
                </Box>
              </Button>
            </Column>
          ))}
        </Column>
      )}
    </Column>
  );
}

export default createWidget<HabitsWidgetProps>(
  'HabitsWidget',
  HabitsWidgetLayout,
  INITIAL_HABITS_WIDGET_PROPS,
);
