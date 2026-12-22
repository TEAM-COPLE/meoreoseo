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
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { INITIAL_DASHBOARD_WIDGET_PROPS, type DashboardWidgetProps } from './types';

function DashboardMediumWidgetLayout(
  props: DashboardWidgetProps,
  environment: WidgetEnvironment,
) {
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
