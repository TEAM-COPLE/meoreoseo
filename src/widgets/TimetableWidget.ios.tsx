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

import { INITIAL_TIMETABLE_WIDGET_PROPS, type TimetableWidgetProps } from './types';

function TimetableWidgetLayout(props: TimetableWidgetProps, environment: WidgetEnvironment) {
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

  const isLightPalette = c.text === '#09090B';
  const ongoingBg = isLightPalette ? '#09090B' : '#FFFFFF';
  const ongoingText = isLightPalette ? '#FFFFFF' : '#09090B';
  const ongoingSubText = isLightPalette ? '#D4D4D8' : '#3F3F46';
  const ongoingBadgeBg = isLightPalette ? '#FFFFFF' : '#09090B';
  const ongoingBadgeText = isLightPalette ? '#09090B' : '#FFFFFF';

  const nowDate = environment?.date ? new Date(environment.date) : new Date();
  const liveDate = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const liveMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  const isSmall = environment.widgetFamily === 'systemSmall';
  const maxItems =
    environment.widgetFamily === 'systemLarge' ? 6 : isSmall ? 2 : 3;

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ all: 14 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://study?section=timetable'),
      ]}>
      <HStack spacing={6}>
        <Link destination="meoreoseo://study?section=timetable">
          <HStack spacing={6}>
            <Text modifiers={[font({ size: isSmall ? 13 : 15, weight: 'bold' }), foregroundStyle(c.text)]}>
              오늘 시간표
            </Text>
            <Text
              modifiers={[
                font({ size: 10, weight: 'semibold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 7, vertical: 2 }),
                background(c.tintSoft),
                cornerRadius(99),
              ]}>
              {isSmall ? props.dayLabel : `${props.dayLabel} · ${props.totalCount}개`}
            </Text>
          </HStack>
        </Link>
        <Spacer />
        {!isSmall ? (
          <Link destination="meoreoseo://study?section=timetable">
            <Text
              modifiers={[
                font({ size: 11, weight: 'bold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 8, vertical: 4 }),
                background(c.tintSoft),
                cornerRadius(8),
              ]}>
              전체 보기
            </Text>
          </Link>
        ) : null}
      </HStack>

      {props.items.length === 0 ? (
        <VStack
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
            background(c.surface),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(c.textSecondary)]}>
            {`${props.dayLabel} 수업이 없어요`}
          </Text>
        </VStack>
      ) : (
        <VStack alignment="leading" spacing={6}>
          {props.items.slice(0, maxItems).map((item) => {
            const hasRange = item.startMin >= 0 && item.endMin > item.startMin;
            const ongoing = hasRange
              ? Boolean(props.todayDate) &&
                props.todayDate === liveDate &&
                liveMin >= item.startMin &&
                liveMin < item.endMin
              : Boolean(item.isOngoing);
            const cardBg = ongoing ? ongoingBg : c.surface;
            const titleColor = ongoing ? ongoingText : c.text;
            const subColor = ongoing ? ongoingSubText : c.textSecondary;
            const timeColor = ongoing ? ongoingText : c.tint;

            return (
              <HStack
                key={item.id}
                spacing={8}
                modifiers={[
                  padding({ horizontal: 10, vertical: 7 }),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                  background(cardBg),
                  cornerRadius(10),
                ]}>
                <Text modifiers={[font({ size: 10, weight: 'bold' }), foregroundStyle(item.color)]}>
                  ●
                </Text>
                <VStack alignment="leading" spacing={2}>
                  <HStack spacing={6}>
                    <Text
                      modifiers={[
                        font({ size: 12, weight: ongoing ? 'bold' : 'semibold' }),
                        foregroundStyle(titleColor),
                        lineLimit(1),
                      ]}>
                      {item.name}
                    </Text>
                    <Spacer />
                    {ongoing ? (
                      <Text
                        modifiers={[
                          font({ size: 9, weight: 'bold' }),
                          foregroundStyle(ongoingBadgeText),
                          padding({ horizontal: 6, vertical: 1 }),
                          background(ongoingBadgeBg),
                          cornerRadius(99),
                        ]}>
                        진행 중
                      </Text>
                    ) : !isSmall && item.room ? (
                      <Text
                        modifiers={[
                          font({ size: 10 }),
                          foregroundStyle(subColor),
                          lineLimit(1),
                        ]}>
                        {item.room}
                      </Text>
                    ) : null}
                  </HStack>
                  <HStack spacing={5}>
                    <Text
                      modifiers={[
                        font({ size: 11, weight: 'semibold' }),
                        foregroundStyle(timeColor),
                        lineLimit(1),
                      ]}>
                      {item.timeLabel || `${item.startLabel} – ${item.endLabel}`}
                    </Text>
                    {(isSmall || ongoing) && item.room ? (
                      <Text
                        modifiers={[
                          font({ size: 10 }),
                          foregroundStyle(subColor),
                          lineLimit(1),
                        ]}>
                        {`· ${item.room}`}
                      </Text>
                    ) : null}
                  </HStack>
                </VStack>
              </HStack>
            );
          })}
        </VStack>
      )}
    </VStack>
  );
}

export default createWidget<TimetableWidgetProps>(
  'TimetableWidget',
  TimetableWidgetLayout,
  INITIAL_TIMETABLE_WIDGET_PROPS,
);
