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

import { INITIAL_WORKOUTS_WIDGET_PROPS, type WorkoutsWidgetProps } from './types';

function WorkoutsWidgetLayout(props: WorkoutsWidgetProps, environment: WidgetEnvironment) {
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

  const isSmall = environment.widgetFamily === 'systemSmall';
  const maxItems =
    environment.widgetFamily === 'systemLarge' ? 5 : isSmall ? 1 : 2;

  const badgeText =
    props.todayCount > 0
      ? props.todayCaloriesLabel
        ? `${props.todayDurationLabel} · ${props.todayCaloriesLabel}`
        : props.todayDurationLabel
      : props.weeklyDays > 0
        ? `주 ${props.weeklyDays}일`
        : '기록 없음';

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ all: 14 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://workouts'),
      ]}>
      <HStack spacing={6}>
        <Link destination="meoreoseo://workouts">
          <HStack spacing={6}>
            <Text modifiers={[font({ size: isSmall ? 13 : 15, weight: 'bold' }), foregroundStyle(c.text)]}>
              운동
            </Text>
            <Text
              modifiers={[
                font({ size: 10, weight: 'semibold' }),
                foregroundStyle(props.todayCount > 0 ? c.success : c.tint),
                padding({ horizontal: 7, vertical: 2 }),
                background(c.tintSoft),
                cornerRadius(99),
                lineLimit(1),
              ]}>
              {badgeText}
            </Text>
          </HStack>
        </Link>
        <Spacer />
        {!isSmall ? (
          <Link destination="meoreoseo://workouts?add=1">
            <Text
              modifiers={[
                font({ size: 11, weight: 'bold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 8, vertical: 4 }),
                background(c.tintSoft),
                cornerRadius(8),
              ]}>
              + 기록
            </Text>
          </Link>
        ) : null}
      </HStack>

      {props.items.length === 0 ? (
        <VStack
          alignment="leading"
          spacing={4}
          modifiers={[
            padding({ all: 10 }),
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' }),
            background(c.surface),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(c.text), lineLimit(1)]}>
            {props.weeklySummaryLabel}
          </Text>
          <Text modifiers={[font({ size: 11 }), foregroundStyle(c.textSecondary), lineLimit(2)]}>
            오늘 운동이 아직 없어요. 눌러서 기록해 보세요.
          </Text>
        </VStack>
      ) : (
        <VStack alignment="leading" spacing={6}>
          {props.items.slice(0, maxItems).map((item) => (
            <HStack
              key={item.id}
              spacing={8}
              modifiers={[
                padding({ horizontal: 10, vertical: 7 }),
                frame({ maxWidth: Infinity, alignment: 'leading' }),
                background(c.surface),
                cornerRadius(10),
              ]}>
              {!isSmall ? (
                <Text
                  modifiers={[
                    font({ size: 10, weight: 'bold' }),
                    foregroundStyle(c.tint),
                    padding({ horizontal: 6, vertical: 2 }),
                    background(c.tintSoft),
                    cornerRadius(6),
                  ]}>
                  {item.categoryLabel}
                </Text>
              ) : null}
              <VStack alignment="leading" spacing={2}>
                <HStack spacing={6}>
                  <Text
                    modifiers={[
                      font({ size: 12, weight: 'semibold' }),
                      foregroundStyle(c.text),
                      lineLimit(1),
                    ]}>
                    {item.title}
                  </Text>
                  <Spacer />
                  {item.metricLabel ? (
                    <Text
                      modifiers={[
                        font({ size: 11, weight: 'bold' }),
                        foregroundStyle(c.success),
                        lineLimit(1),
                      ]}>
                      {item.metricLabel}
                    </Text>
                  ) : null}
                </HStack>
                <Text
                  modifiers={[
                    font({ size: 10 }),
                    foregroundStyle(c.textSecondary),
                    lineLimit(1),
                  ]}>
                  {item.summary}
                </Text>
              </VStack>
            </HStack>
          ))}
          {!isSmall ? (
            <Text modifiers={[font({ size: 10, weight: 'medium' }), foregroundStyle(c.textSecondary), lineLimit(1)]}>
              {props.weeklySummaryLabel}
            </Text>
          ) : null}
        </VStack>
      )}
    </VStack>
  );
}

export default createWidget<WorkoutsWidgetProps>(
  'WorkoutsWidget',
  WorkoutsWidgetLayout,
  INITIAL_WORKOUTS_WIDGET_PROPS,
);
