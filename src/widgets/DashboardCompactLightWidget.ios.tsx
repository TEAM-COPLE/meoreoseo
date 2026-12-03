import { HStack, Spacer, Text } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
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
    <HStack
      spacing={6}
      modifiers={[
        padding({ horizontal: 12, vertical: 10 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://'),
      ]}>
      <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(c.text)]}>오늘</Text>
      <Text
        modifiers={[
          font({ size: 11, weight: 'bold' }),
          foregroundStyle(c.tint),
          padding({ horizontal: 7, vertical: 3 }),
          background(c.tintSoft),
          cornerRadius(99),
        ]}>
        {`할 일 ${props.todoPendingCount}`}
      </Text>
      <Text
        modifiers={[
          font({ size: 11, weight: 'bold' }),
          foregroundStyle(c.warm),
          padding({ horizontal: 7, vertical: 3 }),
          background(c.surface),
          cornerRadius(99),
        ]}>
        {`일정 ${props.eventCount}`}
      </Text>
      <Text
        modifiers={[
          font({ size: 11, weight: 'bold' }),
          foregroundStyle(c.success),
          padding({ horizontal: 7, vertical: 3 }),
          background(c.surface),
          cornerRadius(99),
        ]}>
        {`루틴 ${props.routineDoneCount}/${props.routineTotalCount}`}
      </Text>
      <Spacer />
      <Text
        modifiers={[
          font({ size: 11, weight: 'semibold' }),
          foregroundStyle(c.textSecondary),
          lineLimit(1),
        ]}>
        {props.studyDurationLabel}
      </Text>
    </HStack>
  );
}

export default createWidget<DashboardWidgetProps>(
  'DashboardCompactLightWidget',
  DashboardCompactLightWidgetLayout,
  INITIAL_DASHBOARD_WIDGET_PROPS,
);
