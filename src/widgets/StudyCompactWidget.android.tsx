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

function StudyCompactWidgetLayout(props: StudyWidgetProps) {
  'widget';

  const c = {
    bg: '#0E0E11',
    surface: '#1A1A20',
    text: '#FFFFFF',
    textSecondary: '#8E8E9A',
    tint: '#FFFFFF',
    tintSoft: '#24242C',
    onTint: '#0E0E11',
    success: '#4ADE80',
    warm: '#FBBF24',
    danger: '#FF6B78',
    dangerSoft: '#2B1418',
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
  'StudyCompactWidget',
  StudyCompactWidgetLayout,
  INITIAL_STUDY_WIDGET_PROPS,
);
