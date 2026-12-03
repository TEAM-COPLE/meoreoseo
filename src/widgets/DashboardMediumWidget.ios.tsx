import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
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

function DashboardMediumWidgetLayout(
  props: DashboardWidgetProps
) {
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

  const firstTodo = props.todos.find((t) => !t.done) ?? props.todos[0] ?? null;
  const firstEvent = props.events[0] ?? null;

  return (
    <VStack
      alignment="leading"
      spacing={7}
      modifiers={[
        padding({ all: 12 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://'),
      ]}>
      <HStack spacing={6}>
        <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle(c.text)]}>
          멀어서 · 오늘
        </Text>
        <Spacer />
        <Text
          modifiers={[
            font({ size: 10, weight: 'bold' }),
            foregroundStyle(c.tint),
            padding({ horizontal: 7, vertical: 2 }),
            background(c.tintSoft),
            cornerRadius(99),
          ]}>
          {`루틴 ${props.routineDoneCount}/${props.routineTotalCount} · 공부 ${props.studyDurationLabel}`}
        </Text>
      </HStack>

      <Link destination="meoreoseo://todos">
        <HStack
          spacing={8}
          modifiers={[
            padding({ horizontal: 10, vertical: 7 }),
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            background(c.surface),
            cornerRadius(10),
          ]}>
          <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.tint)]}>
            {`할 일 (${props.todoPendingCount})`}
          </Text>
          <Text
            modifiers={[
              font({ size: 12, weight: 'medium' }),
              foregroundStyle(firstTodo ? c.text : c.textSecondary),
              lineLimit(1),
            ]}>
            {firstTodo ? firstTodo.title : '남은 할 일이 없어요'}
          </Text>
        </HStack>
      </Link>

      <Link destination="meoreoseo://calendar">
        <HStack
          spacing={8}
          modifiers={[
            padding({ horizontal: 10, vertical: 7 }),
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            background(c.surface),
            cornerRadius(10),
          ]}>
          <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.warm)]}>
            {`일정 (${props.eventCount})`}
          </Text>
          <Text
            modifiers={[
              font({ size: 12, weight: 'medium' }),
              foregroundStyle(firstEvent ? c.text : c.textSecondary),
              lineLimit(1),
            ]}>
            {firstEvent ? `${firstEvent.timeLabel} ${firstEvent.title}` : '오늘 일정이 없어요'}
          </Text>
        </HStack>
      </Link>
    </VStack>
  );
}

export default createWidget<DashboardWidgetProps>(
  'DashboardMediumWidget',
  DashboardMediumWidgetLayout,
  INITIAL_DASHBOARD_WIDGET_PROPS,
);
