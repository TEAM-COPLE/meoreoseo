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

import { INITIAL_EVENTS_WIDGET_PROPS, type EventsWidgetProps } from './types';

function EventsCompactWidgetLayout(props: EventsWidgetProps) {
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

  const firstEvent = props.items[0] ?? null;

  return (
    <HStack
      spacing={6}
      modifiers={[
        padding({ horizontal: 14, vertical: 10 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://calendar'),
      ]}>
      <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>일정</Text>
      <Text
        modifiers={[
          font({ size: 11, weight: 'semibold' }),
          foregroundStyle(c.tint),
          padding({ horizontal: 7, vertical: 2 }),
          background(c.tintSoft),
          cornerRadius(99),
        ]}>
        {`${props.totalCount}건`}
      </Text>
      <Text
        modifiers={[
          font({ size: 12, weight: 'medium' }),
          foregroundStyle(c.textSecondary),
          lineLimit(1),
        ]}>
        {firstEvent
          ? `${firstEvent.isAllDay ? '종일' : firstEvent.timeLabel.split(' – ')[0]} ${firstEvent.title}`
          : '오늘 일정이 없어요'}
      </Text>
      <Spacer />
      <Link destination="meoreoseo://calendar?add=1">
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

export default createWidget<EventsWidgetProps>(
  'EventsCompactWidget',
  EventsCompactWidgetLayout,
  INITIAL_EVENTS_WIDGET_PROPS,
);
