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

import { INITIAL_STUDY_WIDGET_PROPS, type StudyWidgetProps } from './types';

function StudyCompactLightWidgetLayout(props: StudyWidgetProps) {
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

  const pct =
    props.goalProgress >= 0 ? `${Math.round(Math.min(1, props.goalProgress) * 100)}%` : null;

  return (
    <Box
      contentAlignment="center"
      modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), padding(12, 8, 12, 8)]}>
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 62, 0)]}>
          <Button
            {...({ target: 'open:/study' } as object)}
            colors={{ containerColor: c.bg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.tint), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                공부
              </Text>
              <Spacer modifiers={[width(8)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                {props.todayDurationLabel}
              </Text>
              {pct ? (
                <Row verticalAlignment="center">
                  <Spacer modifiers={[width(6)]} />
                  <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                    <Text color={c.tint} style={{ fontSize: 11, fontWeight: '600' }}>
                      {pct}
                    </Text>
                  </Box>
                </Row>
              ) : null}
              {props.streakDays > 0 ? (
                <Row verticalAlignment="center">
                  <Spacer modifiers={[width(6)]} />
                  <Text color={c.warm} style={{ fontSize: 11, fontWeight: '700' }}>
                    {`${props.streakDays}일`}
                  </Text>
                </Row>
              ) : null}
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/study?launch=timer' } as object)}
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
    </Box>
  );
}

export default createWidget<StudyWidgetProps>(
  'StudyCompactLightWidget',
  StudyCompactLightWidgetLayout,
  INITIAL_STUDY_WIDGET_PROPS,
);
