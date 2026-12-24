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

import {
  INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS,
  type WeeklyTimetableWidgetProps,
} from './types';

function WeeklyTimetableWidgetLayout(
  props: WeeklyTimetableWidgetProps,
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

  const isLightPalette = c.text === '#09090B';
  const ongoingBg = isLightPalette ? '#09090B' : '#FFFFFF';
  const ongoingText = isLightPalette ? '#FFFFFF' : '#09090B';
  const ongoingSubText = isLightPalette ? '#D4D4D8' : '#3F3F46';
  const ongoingBadgeBg = isLightPalette ? '#FFFFFF' : '#09090B';
  const ongoingBadgeText = isLightPalette ? '#09090B' : '#FFFFFF';

  const nowDate = environment?.date ? new Date(environment.date) : new Date();
  const liveDate = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;
  const liveMin = nowDate.getHours() * 60 + nowDate.getMinutes();

  const isLarge = environment.widgetFamily === 'systemLarge';
  const maxRows = isLarge ? 6 : 3;

  // 요일 순서대로 평탄화하되, 표시 가능한 행 수보다 많으면 오늘 요일부터 우선 보여준다.
  const activeDays = props.days.filter((d) => d.items.length > 0);
  const flatRows: {
    key: string;
    dayLabel: string;
    isToday: boolean;
    name: string;
    timeLabel: string;
    room: string;
    color: string;
    ongoing: boolean;
  }[] = [];

  for (let i = 0; i < activeDays.length; i += 1) {
    const dayEntry = activeDays[i];
    for (let j = 0; j < dayEntry.items.length; j += 1) {
      const item = dayEntry.items[j];
      const hasRange = item.startMin >= 0 && item.endMin > item.startMin;
      const ongoing =
        dayEntry.isToday &&
        (hasRange
          ? Boolean(props.todayDate) &&
            props.todayDate === liveDate &&
            liveMin >= item.startMin &&
            liveMin < item.endMin
          : Boolean(item.isOngoing));
      flatRows.push({
        key: `${dayEntry.day}-${item.id}`,
        dayLabel: dayEntry.dayLabel,
        isToday: dayEntry.isToday,
        name: item.name,
        timeLabel: item.timeLabel || `${item.startLabel} – ${item.endLabel}`,
        room: item.room,
        color: item.color,
        ongoing,
      });
    }
  }

  let visibleRows = flatRows;
  if (flatRows.length > maxRows) {
    const todayStart = flatRows.findIndex((r) => r.isToday);
    if (todayStart > 0) {
      visibleRows = [...flatRows.slice(todayStart), ...flatRows.slice(0, todayStart)].slice(
        0,
        maxRows,
      );
    } else {
      visibleRows = flatRows.slice(0, maxRows);
    }
  }

  return (
    <VStack
      alignment="leading"
      spacing={7}
      modifiers={[
        padding({ all: 13 }),
        frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' }),
        containerBackground(c.bg, 'widget'),
        widgetURL('meoreoseo://study?section=timetable'),
      ]}>
      <HStack spacing={6}>
        <Link destination="meoreoseo://study?section=timetable">
          <HStack spacing={6}>
            <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(c.text)]}>
              주간 시간표
            </Text>
            <Text
              modifiers={[
                font({ size: 10, weight: 'semibold' }),
                foregroundStyle(c.tint),
                padding({ horizontal: 7, vertical: 2 }),
                background(c.tintSoft),
                cornerRadius(99),
              ]}>
              {`${props.semesterName} · ${props.totalCount}개`}
            </Text>
          </HStack>
        </Link>
        <Spacer />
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
      </HStack>

      {visibleRows.length === 0 ? (
        <VStack
          modifiers={[
            frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'center' }),
            background(c.surface),
            cornerRadius(12),
          ]}>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(c.textSecondary)]}>
            등록된 주간 시간표가 없어요
          </Text>
        </VStack>
      ) : (
        <VStack alignment="leading" spacing={5}>
          {visibleRows.map((row) => {
            const cardBg = row.ongoing ? ongoingBg : c.surface;
            const titleColor = row.ongoing ? ongoingText : c.text;
            const subColor = row.ongoing ? ongoingSubText : c.textSecondary;
            const timeColor = row.ongoing ? ongoingText : c.tint;
            const dayBg = row.ongoing ? ongoingBadgeBg : row.isToday ? c.tint : c.tintSoft;
            const dayColor = row.ongoing ? ongoingBadgeText : row.isToday ? c.onTint : c.tint;

            return (
              <HStack
                key={row.key}
                spacing={7}
                modifiers={[
                  padding({ horizontal: 9, vertical: 6 }),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                  background(cardBg),
                  cornerRadius(9),
                ]}>
                <Text
                  modifiers={[
                    font({ size: 10, weight: 'bold' }),
                    foregroundStyle(dayColor),
                    padding({ horizontal: 6, vertical: 3 }),
                    background(dayBg),
                    cornerRadius(6),
                  ]}>
                  {row.dayLabel}
                </Text>
                <Text modifiers={[font({ size: 9, weight: 'bold' }), foregroundStyle(row.color)]}>
                  ●
                </Text>
                <VStack alignment="leading" spacing={1}>
                  <HStack spacing={6}>
                    <Text
                      modifiers={[
                        font({ size: 12, weight: row.ongoing ? 'bold' : 'semibold' }),
                        foregroundStyle(titleColor),
                        lineLimit(1),
                      ]}>
                      {row.name}
                    </Text>
                    <Spacer />
                    {row.ongoing ? (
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
                    ) : row.room ? (
                      <Text
                        modifiers={[
                          font({ size: 10 }),
                          foregroundStyle(subColor),
                          lineLimit(1),
                        ]}>
                        {row.room}
                      </Text>
                    ) : null}
                  </HStack>
                  <HStack spacing={5}>
                    <Text
                      modifiers={[
                        font({ size: 10, weight: 'semibold' }),
                        foregroundStyle(timeColor),
                        lineLimit(1),
                      ]}>
                      {row.timeLabel}
                    </Text>
                    {row.ongoing && row.room ? (
                      <Text
                        modifiers={[
                          font({ size: 10 }),
                          foregroundStyle(subColor),
                          lineLimit(1),
                        ]}>
                        {`· ${row.room}`}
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

export default createWidget<WeeklyTimetableWidgetProps>(
  'WeeklyTimetableWidget',
  WeeklyTimetableWidgetLayout,
  INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS,
);
