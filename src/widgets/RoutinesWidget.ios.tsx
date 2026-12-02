import { Button, HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  padding,
  strikethrough,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import { INITIAL_ROUTINES_WIDGET_PROPS, type RoutinesWidgetProps } from './types';

function RoutinesWidgetLayout(props: RoutinesWidgetProps, environment: WidgetEnvironment) {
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
        warm: '#F5A623',
        success: '#4ADE80',
      }
    : {
        bg: '#FFFFFF',
        surface: '#F4F5FA',
        text: '#171626',
        textSecondary: '#6B6C84',
        tint: '#6354EA',
        tintSoft: '#EEECFD',
        warm: '#D9820B',
        success: '#0E9F6E',
      };

  const maxItems = environment.widgetFamily === 'systemLarge' ? 6 : 3;

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ all: 14 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://routines'),
      ]}>
      <HStack spacing={6}>
        <Link destination="meoreoseo://routines">
          <HStack spacing={6}>
            <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(c.text)]}>
              하루 루틴
            </Text>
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
          </HStack>
        </Link>
        <Spacer />
        <Link destination="meoreoseo://routines?add=1">
          <Text
            modifiers={[
              font({ size: 11, weight: 'bold' }),
              foregroundStyle(c.tint),
              padding({ horizontal: 9, vertical: 4 }),
              background(c.tintSoft),
              cornerRadius(99),
            ]}>
            + 추가
          </Text>
        </Link>
      </HStack>

      {props.items.length === 0 ? (
        <VStack
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
            background(c.surface),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 13 }), foregroundStyle(c.textSecondary)]}>
            오늘 루틴이 없어요
          </Text>
        </VStack>
      ) : (
        <VStack alignment="leading" spacing={6}>
          {props.items.slice(0, maxItems).map((item) => (
            <Button
              key={item.id}
              target={`toggle-routine:${item.id}`}
              onPress={() => {
                const nextItems = props.items.map((r) =>
                  r.id === item.id ? { ...r, done: !r.done } : r,
                );
                const delta = item.done ? -1 : 1;
                return {
                  doneCount: Math.max(0, props.doneCount + delta),
                  items: nextItems,
                };
              }}
              modifiers={[buttonStyle('plain')]}>
              <HStack
                spacing={8}
                modifiers={[
                  padding({ horizontal: 10, vertical: 7 }),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                  background(c.surface),
                  cornerRadius(10),
                ]}>
                <Text
                  modifiers={[
                    font({ size: 13, weight: 'bold' }),
                    foregroundStyle(item.done ? c.success : c.textSecondary),
                  ]}>
                  {item.done ? '☑' : '☐'}
                </Text>
                <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(c.tint)]}>
                  {item.timeLabel}
                </Text>
                <Text
                  modifiers={[
                    font({ size: 13, weight: 'medium' }),
                    foregroundStyle(item.done ? c.textSecondary : c.text),
                    strikethrough({ isActive: item.done, pattern: 'solid' }),
                  ]}>
                  {item.title}
                </Text>
                <Spacer />
              </HStack>
            </Button>
          ))}
        </VStack>
      )}
    </VStack>
  );
}

export default createWidget<RoutinesWidgetProps>(
  'RoutinesWidget',
  RoutinesWidgetLayout,
  INITIAL_ROUTINES_WIDGET_PROPS,
);
