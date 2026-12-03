import { HStack, Link, Spacer, Text } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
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
    <HStack
      spacing={6}
      modifiers={[
        padding({ horizontal: 14, vertical: 10 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://study'),
      ]}>
      <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>공부</Text>
      <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>
        {props.todayDurationLabel}
      </Text>
      {pct ? (
        <Text
          modifiers={[
            font({ size: 11, weight: 'semibold' }),
            foregroundStyle(c.tint),
            padding({ horizontal: 7, vertical: 2 }),
            background(c.tintSoft),
            cornerRadius(99),
          ]}>
          {pct}
        </Text>
      ) : null}
      {props.streakDays > 0 ? (
        <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.warm)]}>
          {`${props.streakDays}일`}
        </Text>
      ) : null}
      <Spacer />
      <Link destination="meoreoseo://study?launch=timer">
        <Text
          modifiers={[
            font({ size: 11, weight: 'bold' }),
            foregroundStyle(c.tint),
            padding({ horizontal: 9, vertical: 4 }),
            background(c.tintSoft),
            cornerRadius(99),
          ]}>
          ▶ 시작
        </Text>
      </Link>
    </HStack>
  );
}

export default createWidget<StudyWidgetProps>(
  'StudyCompactLightWidget',
  StudyCompactLightWidgetLayout,
  INITIAL_STUDY_WIDGET_PROPS,
);
