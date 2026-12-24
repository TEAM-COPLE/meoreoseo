import { Box, Button, Column, LazyColumn, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  padding,
  paddingAll,
  size,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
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

  const activeDays = props.days.filter((d) => d.items.length > 0);

  return (
    <Column modifiers={[fillMaxSize(), background(c.bg), cornerRadius(20), paddingAll(12)]}>
      <Box modifiers={[fillMaxWidth()]}>
        <Box contentAlignment="centerStart" modifiers={[fillMaxWidth(), padding(0, 0, 70, 0)]}>
          <Button
            {...({ target: 'open:/study?section=timetable' } as object)}
            colors={{ containerColor: c.headerBg, contentColor: c.text }}
            contentPadding={{ start: 0, top: 0, end: 0, bottom: 0 }}>
            <Row verticalAlignment="center">
              <Box modifiers={[size(8, 8), background(c.tint), cornerRadius(99)]} />
              <Spacer modifiers={[width(6)]} />
              <Text color={c.text} style={{ fontSize: 14, fontWeight: '700' }}>
                주간 시간표
              </Text>
              <Spacer modifiers={[width(6)]} />
              <Box modifiers={[background(c.tintSoft), cornerRadius(99), padding(7, 2, 7, 2)]}>
                <Text color={c.tint} style={{ fontSize: 10, fontWeight: '600' }}>
                  {`${props.semesterName} · ${props.totalCount}개`}
                </Text>
              </Box>
            </Row>
          </Button>
        </Box>
        <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
          <Button
            {...({ target: 'open:/study?section=timetable' } as object)}
            colors={{ containerColor: c.tintSoft, contentColor: c.tint }}
            contentPadding={{ start: 8, top: 4, end: 8, bottom: 4 }}
            modifiers={[cornerRadius(8)]}>
            <Box contentAlignment="center">
              <Text color={c.tint} style={{ fontSize: 11, fontWeight: '700' }}>
                전체 보기
              </Text>
            </Box>
          </Button>
        </Box>
      </Box>

      <Spacer modifiers={[height(8)]} />

      {activeDays.length === 0 ? (
        <Button
          {...({ target: 'open:/study?section=timetable' } as object)}
          colors={{ containerColor: c.surface, contentColor: c.textSecondary }}
          contentPadding={{ start: 12, top: 12, end: 12, bottom: 12 }}
          modifiers={[fillMaxSize(), cornerRadius(12)]}>
          <Box contentAlignment="center" modifiers={[fillMaxSize()]}>
            <Text color={c.textSecondary} style={{ fontSize: 12, fontWeight: '500' }}>
              등록된 주간 시간표가 없어요 · 눌러서 추가
            </Text>
          </Box>
        </Button>
      ) : (
        <LazyColumn modifiers={[fillMaxSize()]}>
          {activeDays.map((dayEntry, dIdx) => (
            <Column
              key={`day-${dayEntry.day}`}
              modifiers={[fillMaxWidth(), padding(0, dIdx > 0 ? 7 : 0, 0, 0)]}>
              <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
                <Box
                  modifiers={[
                    background(dayEntry.isToday ? c.tint : c.tintSoft),
                    cornerRadius(6),
                    padding(6, 2, 6, 2),
                  ]}>
                  <Text
                    color={dayEntry.isToday ? c.onTint : c.tint}
                    style={{ fontSize: 10, fontWeight: '700' }}>
                    {dayEntry.isToday ? `${dayEntry.dayLabel}요일 · 오늘` : `${dayEntry.dayLabel}요일`}
                  </Text>
                </Box>
                <Spacer modifiers={[width(6)]} />
                <Text color={c.textSecondary} style={{ fontSize: 10, fontWeight: '500' }}>
                  {`${dayEntry.items.length}개`}
                </Text>
              </Row>

              <Spacer modifiers={[height(4)]} />

              {dayEntry.items.map((item, idx) => {
                const hasRange = item.startMin >= 0 && item.endMin > item.startMin;
                const ongoing =
                  dayEntry.isToday &&
                  (hasRange
                    ? Boolean(props.todayDate) &&
                      props.todayDate === liveDate &&
                      liveMin >= item.startMin &&
                      liveMin < item.endMin
                    : Boolean(item.isOngoing));
                const cardBg = ongoing ? ongoingBg : c.surface;
                const titleColor = ongoing ? ongoingText : c.text;
                const subColor = ongoing ? ongoingSubText : c.textSecondary;
                const timeColor = ongoing ? ongoingText : c.tint;

                return (
                  <Column
                    key={item.id}
                    modifiers={[fillMaxWidth(), padding(0, idx > 0 ? 4 : 0, 0, 0)]}>
                    <Button
                      {...({ target: 'open:/study?section=timetable' } as object)}
                      colors={{ containerColor: cardBg, contentColor: titleColor }}
                      contentPadding={{ start: 9, top: 6, end: 9, bottom: 6 }}
                      modifiers={[fillMaxWidth(), cornerRadius(9)]}>
                      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
                        <Box modifiers={[size(4, 28), background(item.color), cornerRadius(99)]} />
                        <Spacer modifiers={[width(8)]} />
                        <Column modifiers={[fillMaxWidth()]}>
                          <Box modifiers={[fillMaxWidth()]}>
                            <Box
                              contentAlignment="centerStart"
                              modifiers={[
                                fillMaxWidth(),
                                padding(0, 0, ongoing ? 54 : item.room ? 72 : 0, 0),
                              ]}>
                              <Text
                                color={titleColor}
                                maxLines={1}
                                overflow="ellipsis"
                                style={{ fontSize: 12, fontWeight: '700' }}>
                                {item.name}
                              </Text>
                            </Box>
                            {ongoing ? (
                              <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
                                <Box
                                  modifiers={[
                                    background(ongoingBadgeBg),
                                    cornerRadius(99),
                                    padding(6, 1, 6, 1),
                                  ]}>
                                  <Text
                                    color={ongoingBadgeText}
                                    style={{ fontSize: 9, fontWeight: '700' }}>
                                    진행 중
                                  </Text>
                                </Box>
                              </Box>
                            ) : item.room ? (
                              <Box contentAlignment="centerEnd" modifiers={[fillMaxWidth()]}>
                                <Text
                                  color={subColor}
                                  maxLines={1}
                                  overflow="ellipsis"
                                  style={{ fontSize: 10, fontWeight: '500' }}>
                                  {item.room}
                                </Text>
                              </Box>
                            ) : null}
                          </Box>
                          <Spacer modifiers={[height(2)]} />
                          <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
                            <Text
                              color={timeColor}
                              maxLines={1}
                              style={{ fontSize: 10, fontWeight: '600' }}>
                              {item.timeLabel || `${item.startLabel} – ${item.endLabel}`}
                            </Text>
                            {ongoing && item.room ? (
                              <Row verticalAlignment="center">
                                <Spacer modifiers={[width(5)]} />
                                <Text
                                  color={subColor}
                                  maxLines={1}
                                  overflow="ellipsis"
                                  style={{ fontSize: 10, fontWeight: '500' }}>
                                  {`· ${item.room}`}
                                </Text>
                              </Row>
                            ) : null}
                          </Row>
                        </Column>
                      </Row>
                    </Button>
                  </Column>
                );
              })}
            </Column>
          ))}
        </LazyColumn>
      )}
    </Column>
  );
}

export default createWidget<WeeklyTimetableWidgetProps>(
  'WeeklyTimetableWidget',
  WeeklyTimetableWidgetLayout,
  INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS,
);
