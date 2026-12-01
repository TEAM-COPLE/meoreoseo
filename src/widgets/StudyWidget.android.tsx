import {
  Box,
  Button,
  Column,
  LinearProgressIndicator,
  Row,
  Spacer,
  Text,
} from '@expo/ui/jetpack-compose';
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

import { INITIAL_STUDY_WIDGET_PROPS, type StudyWidgetProps } from './types';

function StudyWidgetLayout(props: StudyWidgetProps, environment: WidgetEnvironment) {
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
        success: '#4ADE80',
        warm: '#F5A623',
      }
    : {
        bg: '#FFFFFF',
        surface: '#F4F5FA',
        text: '#171626',
        textSecondary: '#6B6C84',
        tint: '#6354EA',
        tintSoft: '#EEECFD',
        success: '#0E9F6E',
        warm: '#D9820B',
      };

  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(18), paddingAll(14)]}>
      {/* 헤더 */}
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/study' } as object)}
            colors={{ containerColor: c.bg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.tint), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 15, fontWeight: '700' }}>
                공부 타이머
              </Text>
              {props.streakDays > 0 ? (
                <Row verticalAlignment="center">
                  <Spacer modifiers={[width(6)]} />
                  <Text color={c.warm} style={{ fontSize: 11, fontWeight: '700' }}>
                    {`🔥 ${props.streakDays}일`}
                  </Text>
                </Row>
              ) : null}
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/study' } as object)}
            colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
            contentPadding={{ start: 9, top: 4, end: 9, bottom: 4 }}
            modifiers={[cornerRadius(99)]}>
            <Box contentAlignment="center">
              <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
                ▶ 시작
              </Text>
            </Box>
          </Button>
        </Box>
      </Box>

      <Spacer modifiers={[height(8)]} />

      {/* 오늘 공부 시간 & 목표 */}
      <Button
        {...({ target: 'open:/study' } as object)}
        colors={{ containerColor: c.surface, contentColor: c.text }}
        contentPadding={{ start: 12, top: 10, end: 12, bottom: 10 }}
        modifiers={[fillMaxWidth(), cornerRadius(12)]}>
        <Column modifiers={[fillMaxWidth()]}>
          <Box modifiers={[fillMaxWidth()]}>
            <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 100, 0)]}>
              <Text
                color={props.isGoalMet ? c.success : c.text}
                maxLines={1}
                overflow="ellipsis"
                style={{ fontSize: 18, fontWeight: '700' }}>
                {props.todayDurationLabel}
              </Text>
            </Box>
            <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
              <Text
                color={props.isGoalMet ? c.success : c.textSecondary}
                style={{ fontSize: 11, fontWeight: '600' }}>
                {props.goalLabel}
              </Text>
            </Box>
          </Box>
          {props.goalProgress >= 0 ? (
            <Column modifiers={[fillMaxWidth()]}>
              <Spacer modifiers={[height(6)]} />
              <LinearProgressIndicator
                progress={props.goalProgress}
                color={props.isGoalMet ? c.success : c.tint}
                trackColor={c.bg}
                modifiers={[fillMaxWidth(), height(6), cornerRadius(99)]}
              />
            </Column>
          ) : null}
        </Column>
      </Button>

      <Spacer modifiers={[height(8)]} />

      {/* 빠른 테마 타이머 실행 */}
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        <Button
          {...({ target: 'open:/study?launch=flight' } as object)}
          colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
          contentPadding={{ start: 9, top: 5, end: 9, bottom: 5 }}
          modifiers={[cornerRadius(99)]}>
          <Box contentAlignment="center">
            <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
              ✈️ 비행기
            </Text>
          </Box>
        </Button>
        <Spacer modifiers={[width(6)]} />
        <Button
          {...({ target: 'open:/study?launch=subway' } as object)}
          colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
          contentPadding={{ start: 9, top: 5, end: 9, bottom: 5 }}
          modifiers={[cornerRadius(99)]}>
          <Box contentAlignment="center">
            <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
              🚇 지하철
            </Text>
          </Box>
        </Button>
        <Spacer modifiers={[width(6)]} />
        <Button
          {...({ target: 'open:/study?launch=space' } as object)}
          colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
          contentPadding={{ start: 9, top: 5, end: 9, bottom: 5 }}
          modifiers={[cornerRadius(99)]}>
          <Box contentAlignment="center">
            <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
              🚀 우주선
            </Text>
          </Box>
        </Button>
      </Row>
    </Column>
  );
}

export default createWidget<StudyWidgetProps>(
  'StudyWidget',
  StudyWidgetLayout,
  INITIAL_STUDY_WIDGET_PROPS,
);
