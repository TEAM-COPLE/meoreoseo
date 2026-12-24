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

import { INITIAL_WORKOUTS_WIDGET_PROPS, type WorkoutsWidgetProps } from './types';

function WorkoutsWidgetLayout(props: WorkoutsWidgetProps, environment: WidgetEnvironment) {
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

  const badgeText =
    props.todayCount > 0
      ? props.todayCaloriesLabel
        ? `${props.todayDurationLabel} · ${props.todayCaloriesLabel}`
        : props.todayDurationLabel
      : props.weeklyDays > 0
        ? `이번 주 ${props.weeklyDays}일`
        : '오늘 기록 없음';

  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), paddingAll(12)]}>
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 58, 0)]}>
          <Button
            {...({ target: 'open:/workouts' } as object)}
            colors={{ containerColor: c.headerBg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.success), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                운동
              </Text>
              <Spacer modifiers={[width(6)]} />
              <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                <Text
                  color={props.todayCount > 0 ? c.success : c.tint}
                  maxLines={1}
                  overflow="ellipsis"
                  style={{ fontSize: 11, fontWeight: '700' }}>
                  {badgeText}
                </Text>
              </Box>
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/workouts?add=1' } as object)}
            colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
            contentPadding={{ start: 8, top: 4, end: 8, bottom: 4 }}
            modifiers={[cornerRadius(8)]}>
            <Box contentAlignment="center">
              <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
                + 기록
              </Text>
            </Box>
          </Button>
        </Box>
      </Box>

      <Spacer modifiers={[height(8)]} />

      {props.items.length === 0 ? (
        <Button
          {...({ target: 'open:/workouts?add=1' } as object)}
          colors={{ containerColor: c.surface, contentColor: c.textSecondary }}
          contentPadding={{ start: 12, top: 10, end: 12, bottom: 10 }}
          modifiers={[fillMaxSize(), cornerRadius(12)]}>
          <Column modifiers={[fillMaxWidth()]}>
            <Text color={c.text} style={{ fontSize: 13, fontWeight: '700' }}>
              {props.weeklySummaryLabel}
            </Text>
            <Spacer modifiers={[height(3)]} />
            <Text color={c.textSecondary} style={{ fontSize: 11, fontWeight: '500' }}>
              오늘 운동이 아직 없어요 · 눌러서 기록
            </Text>
          </Column>
        </Button>
      ) : (
        <Column modifiers={[fillMaxWidth()]}>
          {props.items.slice(0, 3).map((item, idx) => (
            <Column key={item.id} modifiers={[fillMaxWidth()]}>
              {idx > 0 ? <Spacer modifiers={[height(5)]} /> : null}
              <Button
                {...({ target: 'open:/workouts' } as object)}
                colors={{ containerColor: c.surface, contentColor: c.text }}
                contentPadding={{ start: 10, top: 7, end: 10, bottom: 7 }}
                modifiers={[fillMaxWidth(), cornerRadius(10)]}>
                <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
                  <Box modifiers={[background(c.tintSoft), cornerRadius(6), padding(6, 2, 6, 2)]}>
                    <Text color={c.tint} style={{ fontSize: 10, fontWeight: '700' }}>
                      {item.categoryLabel}
                    </Text>
                  </Box>
                  <Spacer modifiers={[width(8)]} />
                  <Column modifiers={[fillMaxWidth()]}>
                    <Box modifiers={[fillMaxWidth()]}>
                      <Box
                        contentAlignment="centerStart"
                        modifiers={[
                          fillMaxWidth(),
                          padding(0, 0, item.metricLabel ? 62 : 0, 0),
                        ]}>
                        <Text
                          color={c.text}
                          maxLines={1}
                          overflow="ellipsis"
                          style={{ fontSize: 12, fontWeight: '700' }}>
                          {item.title}
                        </Text>
                      </Box>
                      {item.metricLabel ? (
                        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
                          <Text
                            color={c.success}
                            maxLines={1}
                            style={{ fontSize: 11, fontWeight: '700' }}>
                            {item.metricLabel}
                          </Text>
                        </Box>
                      ) : null}
                    </Box>
                    <Spacer modifiers={[height(1)]} />
                    <Text
                      color={c.textSecondary}
                      maxLines={1}
                      overflow="ellipsis"
                      style={{ fontSize: 10, fontWeight: '500' }}>
                      {item.summary}
                    </Text>
                  </Column>
                </Row>
              </Button>
            </Column>
          ))}
        </Column>
      )}
    </Column>
  );
}

export default createWidget<WorkoutsWidgetProps>(
  'WorkoutsWidget',
  WorkoutsWidgetLayout,
  INITIAL_WORKOUTS_WIDGET_PROPS,
);
