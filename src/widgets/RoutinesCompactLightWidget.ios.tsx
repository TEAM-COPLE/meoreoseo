import { HStack, Link, Spacer, Text } from '@expo/ui/swift-ui';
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

import { INITIAL_ROUTINES_WIDGET_PROPS, type RoutinesWidgetProps } from './types';

function RoutinesCompactLightWidgetLayout(props: RoutinesWidgetProps) {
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

  const nextItem = props.items.find((r) => !r.done) ?? props.items[0] ?? null;

  return (
    <HStack
      spacing={6}
      modifiers={[
        padding({ horizontal: 14, vertical: 10 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://routines'),
      ]}>
      <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>루틴</Text>
      <Text
        modifiers={[
          font({ size: 11, weight: 'semibold' }),
          foregroundStyle(c.tint),
          padding({ horizontal: 7, vertical: 2 }),
          background(c.tintSoft),
          cornerRadius(99),
        ]}>
        {`${props.doneCount}/${props.totalCount}`}
      </Text>
      <Text
        modifiers={[
          font({ size: 12, weight: 'medium' }),
          foregroundStyle(c.textSecondary),
          lineLimit(1),
        ]}>
        {nextItem ? `${nextItem.timeLabel} ${nextItem.title}` : '오늘 루틴 없음'}
      </Text>
      <Spacer />
      <Link destination="meoreoseo://routines?add=1">
        <Text
          modifiers={[
            font({ size: 11, weight: 'bold' }),
            foregroundStyle(c.tint),
            padding({ horizontal: 8, vertical: 4 }),
            background(c.tintSoft),
            cornerRadius(99),
          ]}>
          + 추가
        </Text>
      </Link>
    </HStack>
  );
}

export default createWidget<RoutinesWidgetProps>(
  'RoutinesCompactLightWidget',
  RoutinesCompactLightWidgetLayout,
  INITIAL_ROUTINES_WIDGET_PROPS,
);
