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

import { INITIAL_HABITS_WIDGET_PROPS, type HabitsWidgetProps } from './types';

function HabitsLightWidgetLayout(props: HabitsWidgetProps, environment: WidgetEnvironment) {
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

  const maxItems = environment.widgetFamily === 'systemLarge' ? 5 : 3;

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ all: 14 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://habits'),
      ]}>
      <HStack spacing={6}>
        <Link destination="meoreoseo://habits">
          <HStack spacing={6}>
            <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(c.text)]}>
              습관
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
        <Link destination="meoreoseo://habits?add=1">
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
            등록된 습관이 없어요
          </Text>
        </VStack>
      ) : (
        <VStack alignment="leading" spacing={6}>
          {props.items.slice(0, maxItems).map((item) => (
            <Button
              key={item.id}
              target={`toggle-habit:${item.id}`}
              onPress={() => {
                const nextDone = !item.done;
                const nextItems = props.items.map((h) =>
                  h.id === item.id
                    ? {
                        ...h,
                        done: nextDone,
                        streak: nextDone ? h.streak + 1 : Math.max(0, h.streak - 1),
                      }
                    : h,
                );
                return {
                  doneCount: Math.max(0, props.doneCount + (nextDone ? 1 : -1)),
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
                  {item.done ? '✓' : '○'}
                </Text>
                <Text
                  modifiers={[
                    font({ size: 13, weight: 'medium' }),
                    foregroundStyle(item.done ? c.textSecondary : c.text),
                    strikethrough({ isActive: item.done, pattern: 'solid' }),
                  ]}>
                  {item.name}
                </Text>
                <Spacer />
                {item.streak > 0 ? (
                  <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(c.warm)]}>
                    {`🔥 ${item.streak}일`}
                  </Text>
                ) : null}
              </HStack>
            </Button>
          ))}
        </VStack>
      )}
    </VStack>
  );
}

export default createWidget<HabitsWidgetProps>(
  'HabitsLightWidget',
  HabitsLightWidgetLayout,
  INITIAL_HABITS_WIDGET_PROPS,
);
