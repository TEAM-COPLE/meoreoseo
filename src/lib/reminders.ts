import {
  formatMinutesClock,
  formatMinutesRange,
  formatTimeString,
  type ClockFormat,
} from './clock-format';
import type { Tables } from './database.types';
import { addDays, formatDate, parseISODate, toISODate } from './dates';
import { daysUntil, ddayLabel, examKindLabel, examWhen, isUpcomingExam, type Exam } from './exams';
import type { ReminderTarget } from './reminder-actions';
import { todoStartOf } from './repeat';
import { routineHourMinute, routinesForDate, routineTimeLabel, type Routine } from './routines';
import type { TimetableCourse } from './timetable';
import type { DayForecast } from './weather';
import { describeWeather, formatTemperature } from './weather-format';

/**
 * 알림 계획.
 *
 * 이 파일은 "무엇을 언제 알릴지"만 정한다(휴대폰 기능을 쓰지 않는 순수한 계산).
 * 실제로 휴대폰에 알림을 예약하는 일은 notifications.ts 가 맡는다.
 */

/** 사용자가 고른 알림 설정. 휴대폰마다 따로 저장한다(hooks/use-notification-settings.ts). */
export type NotificationSettings = {
  /** 알림 전체를 켤지 */
  enabled: boolean;
  /** 할 일: 마감일 아침에 알림 */
  todos: boolean;
  /** 일정: 시작 전에 알림 */
  events: boolean;
  /** 습관: 매일 저녁에 알림 */
  habits: boolean;
  /** 오류 알림: 앱에서 오류가 나면 바로 알림으로 알려준다. "알림 받기"와 따로 켜고 끈다. */
  errors: boolean;
  /** 아침 브리핑: 매일 아침 날씨·할 일·일정을 한 번에 요약해서 알림 */
  briefing: boolean;
  /** 아침 브리핑 시각 (시: 0~23, 분: 0~59) */
  briefingHour: number;
  briefingMinute: number;
  /** 하루 루틴: 루틴마다 정한 시각에 알림. "아침 브리핑" 루틴이 있으면 위의 아침 브리핑 대신 그 시각에 보낸다. */
  routines: boolean;
  /** 아침 뉴스: 매일 정한 시각에 "오늘의 이슈 뉴스" 알림. 누르면 뉴스 화면이 열린다. */
  news: boolean;
  newsHour: number;
  newsMinute: number;
  /** 할 일 마감일 알림 시각 */
  todoHour: number;
  todoMinute: number;
  /** 습관 알림 시각 */
  habitHour: number;
  habitMinute: number;
  /** 일정 시작 몇 분 전에 알릴지 */
  eventLeadMinutes: number;
  /** 하루 종일 일정 알림 시각 */
  allDayEventHour: number;
  allDayEventMinute: number;
  /** 대학교 시간표: 매일 지정 시각 오늘 강의 목록 요약 알림 */
  timetableDaily: boolean;
  timetableDailyHour: number;
  timetableDailyMinute: number;
  /** 대학교 시간표: 다음 강의 시작 몇 분/시간 전 알림 */
  timetableBefore: boolean;
  timetableBeforeMinutes: number;
  /** 시험·과제: 7일 전, 3일 전, 하루 전에 정한 시각에 알림 */
  exams: boolean;
  examHour: number;
  examMinute: number;
};

/** 아침 브리핑을 보내는 기본 시각(오전 7시) */
export const BRIEFING_HOUR = 7;
/** 아침 뉴스 알림 기본 시각(오전 7시 10분). 아침 브리핑(7시)과 겹치지 않게 조금 뒤로 둔다. */
export const NEWS_HOUR = 7;
export const NEWS_MINUTE = 10;
/** 아침 뉴스 알림을 며칠 치 미리 예약해 둘지. 앱을 열 때마다 다시 채워진다. */
const NEWS_DAYS_AHEAD = 7;
/** 뉴스 알림을 누르면 열 화면 */
export const NEWS_PATH = '/news';
/** 아침 브리핑을 며칠 치 미리 예약해 둘지. 날씨 예보가 3일치라 3일로 맞춘다. */
const BRIEFING_DAYS_AHEAD = 3;
/** 비 올 확률이 이 값 이상이면 우산을 챙기라고 알려준다. */
const UMBRELLA_CHANCE = 50;
/** 할 일 마감일과 하루 종일 일정을 알리는 기본 시각(오전 9시) */
export const MORNING_HOUR = 9;
/** 습관을 알리는 기본 시각(오후 9시) */
export const HABIT_HOUR = 21;
/** 일정 시작 몇 분 전에 알릴지(기본 10분 전) */
export const EVENT_LEAD_MINUTES = 10;

/** 시험·과제를 알리는 기본 시각(오후 6시). 학교가 끝나고 공부를 시작하기 좋은 때로 둔다. */
export const EXAM_HOUR = 18;
/** 시험·과제를 며칠 전에 알릴지 */
const EXAM_LEAD_DAYS: readonly number[] = [7, 3, 1];
/** 아침 브리핑에는 이 날수 안으로 다가온 시험·과제만 넣는다. */
const EXAM_BRIEFING_DAYS = 7;

export const DEFAULT_SETTINGS: NotificationSettings = {
  enabled: false,
  todos: true,
  events: true,
  habits: true,
  errors: true,
  briefing: true,
  briefingHour: BRIEFING_HOUR,
  briefingMinute: 0,
  routines: true,
  news: true,
  newsHour: NEWS_HOUR,
  newsMinute: NEWS_MINUTE,
  todoHour: MORNING_HOUR,
  todoMinute: 0,
  habitHour: HABIT_HOUR,
  habitMinute: 0,
  eventLeadMinutes: EVENT_LEAD_MINUTES,
  allDayEventHour: MORNING_HOUR,
  allDayEventMinute: 0,
  timetableDaily: true,
  timetableDailyHour: 8,
  timetableDailyMinute: 0,
  timetableBefore: true,
  timetableBeforeMinutes: 60,
  exams: true,
  examHour: EXAM_HOUR,
  examMinute: 0,
};
/** 일정을 며칠 뒤까지 미리 예약해 둘지 */
export const EVENT_DAYS_AHEAD = 30;
/** 습관 알림을 며칠 치 미리 예약해 둘지. 앱을 열 때마다 다시 채워진다. */
const HABIT_DAYS_AHEAD = 14;
/** 한 번에 예약하는 알림의 최대 개수. 가까운 것부터 채운다. */
const MAX_REMINDERS = 60;
/** 루틴 알림을 며칠 치 미리 예약해 둘지. 앱을 열 때마다 다시 채워진다. */
const ROUTINE_DAYS_AHEAD = 7;
/** 루틴 알림의 최대 개수. 다른 알림(위의 60개)과 따로 센다. */
const MAX_ROUTINE_REMINDERS = 100;
/** 시간표 강의 알림을 며칠 치 미리 예약해 둘지 */
const TIMETABLE_DAYS_AHEAD = 7;
/** 시간표 강의 알림의 최대 개수 */
const MAX_TIMETABLE_REMINDERS = 80;
/** 시험·과제 알림의 최대 개수 */
const MAX_EXAM_REMINDERS = 30;
/** 시험·과제 알림을 누르면 열 화면 */
export const EXAMS_PATH = '/study?section=exams';

/** 예약할 알림 하나 */
export type Reminder = {
  at: Date;
  title: string;
  body: string;
  /** 알림을 누르면 열 앱 화면 주소(예: '/news'). 없으면 앱만 열린다. */
  url?: string;
  /** 알림이 가리키는 것. 있으면 알림에 "완료", "10분 뒤 다시" 버튼이 붙는다. */
  target?: ReminderTarget;
};

export type ReminderData = {
  todos: Pick<Tables<'todos'>, 'id' | 'title' | 'due_date' | 'start_date' | 'done'>[];
  events: Pick<Tables<'events'>, 'title' | 'event_date' | 'start_time'>[];
  habits: Pick<Tables<'habits'>, 'id' | 'name'>[];
  /** 오늘 이미 체크한 습관의 id */
  habitsDoneToday: ReadonlySet<string>;
  /** 날씨 예보. 아직 못 받았거나 실패했으면 비워 두고, 브리핑에서 날씨 줄만 뺀다. */
  forecast?: { city: string; days: DayForecast[] } | null;
  /** 하루 루틴. 아직 못 받았으면 비워 둔다. */
  routines?: Pick<Routine, 'id' | 'title' | 'time_of_day' | 'weekdays' | 'kind' | 'notify' | 'created_at'>[];
  /** 오늘 이미 완료한 루틴의 id. 오늘 완료한 루틴은 알리지 않는다. */
  routinesDoneToday?: ReadonlySet<string>;
  /** 활성 학기의 대학교 시간표 과목 목록 */
  timetableCourses?: Pick<TimetableCourse, 'name' | 'room' | 'slots'>[];
  /** 시험·과제. 아직 못 받았으면 비워 둔다. */
  exams?: ReminderExam[];
};

/** 알림에 쓸 시험·과제 정보. subjectName 은 연결한 과목 이름이다. */
export type ReminderExam = Pick<
  Exam,
  'kind' | 'title' | 'due_date' | 'due_time' | 'memo' | 'done'
> & { subjectName?: string | null };

/** 과목 이름을 앞에 붙인 시험 이름. 이름에 이미 과목이 들어 있으면 그대로 쓴다. */
function examName(exam: ReminderExam): string {
  const subject = exam.subjectName;
  return subject && !exam.title.includes(subject) ? `${subject} ${exam.title}` : exam.title;
}

/** 브리핑 알림의 날씨 한 줄. 예: "🌧️ 광명 5°/9° 비 · 비 60% ☂️ 우산 챙기세요" */
function weatherLine(city: string, day: DayForecast): string {
  const { icon, label } = describeWeather(day.code, true);
  let line = `${icon} ${city} ${formatTemperature(day.low)}/${formatTemperature(day.high)} ${label}`;
  if (day.rainChance !== null && day.rainChance > 0) line += ` · 비 ${day.rainChance}%`;
  if (day.rainChance !== null && day.rainChance >= UMBRELLA_CHANCE) line += ' ☂️ 우산 챙기세요';
  return line;
}

/** 그날 아침 브리핑 알림의 내용을 만든다. */
function briefingFor(
  date: string,
  data: ReminderData,
  hour: number,
  minute: number,
  title = '좋은 아침이에요',
  extraLine?: string,
  clockFormat?: ClockFormat,
): Reminder {
  const lines: string[] = [];

  const day = data.forecast?.days.find((item) => item.date === date);
  if (data.forecast && day) lines.push(weatherLine(data.forecast.city, day));

  // 그날 하고 있어야 할 할 일: 시작일(없으면 마감일)이 그날이거나 지난 것. 마감이 지났으면 밀린 일이다.
  const todos = data.todos.filter((todo) => {
    const start = todoStartOf(todo);
    return !todo.done && start !== null && start <= date;
  });
  if (todos.length > 0) {
    const overdue = todos.filter((todo) => todo.due_date !== null && todo.due_date < date).length;
    lines.push(`✅ 할 일 ${todos.length}개${overdue > 0 ? ` (밀린 일 ${overdue}개)` : ''}`);
  }

  // 그날 일정. 하루 종일 일정을 먼저, 그다음 시작 시간 순서로 첫 일정을 보여준다.
  const events = data.events
    .filter((event) => event.event_date === date)
    .sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
  if (events.length > 0) {
    const first = events[0];
    const when = first.start_time ? `${formatTimeString(first.start_time, clockFormat)} ` : '';
    const more = events.length > 1 ? ` 외 ${events.length - 1}개` : '';
    lines.push(`📅 ${when}${first.title}${more}`);
  }

  // 일주일 안으로 다가온 시험·과제. 가장 가까운 것 하나를 보여준다.
  const exams = (data.exams ?? [])
    .filter((exam) => {
      const days = daysUntil(exam.due_date, date);
      return !exam.done && days >= 0 && days <= EXAM_BRIEFING_DAYS;
    })
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const examLine =
    exams.length > 0
      ? `🎯 ${ddayLabel(daysUntil(exams[0].due_date, date))} ${examName(exams[0])}${
          exams.length > 1 ? ` 외 ${exams.length - 1}개` : ''
        }`
      : null;
  if (examLine) lines.push(examLine);

  if (todos.length === 0 && events.length === 0 && !examLine) lines.push('오늘은 예정된 할 일과 일정이 없어요.');
  if (extraLine) lines.push(extraLine);

  return {
    at: at(date, hour, minute),
    title: `${title} · ${formatDate(date)}`,
    body: lines.join('\n'),
  };
}

/** 'YYYY-MM-DD' 날짜의 몇 시 몇 분을 Date 로 만든다. */
function at(isoDate: string, hour: number, minute = 0): Date {
  const date = parseISODate(isoDate);
  date.setHours(hour, minute, 0, 0);
  return date;
}

/**
 * 지금 시점에서 예약해야 할 알림 목록을 만든다. 이미 지난 시각의 알림은 넣지 않는다.
 * @param now 현재 시각. 시험할 때 바꿔 넣을 수 있도록 밖에서 받는다.
 */
export function buildReminders(
  settings: NotificationSettings,
  data: ReminderData,
  now: Date = new Date(),
  clockFormat?: ClockFormat,
): Reminder[] {
  if (!settings.enabled) return [];

  const briefingHour = settings.briefingHour ?? BRIEFING_HOUR;
  const briefingMinute = settings.briefingMinute ?? 0;
  const todoHour = settings.todoHour ?? MORNING_HOUR;
  const todoMinute = settings.todoMinute ?? 0;
  const habitHour = settings.habitHour ?? HABIT_HOUR;
  const habitMinute = settings.habitMinute ?? 0;
  const leadMinutes = settings.eventLeadMinutes ?? EVENT_LEAD_MINUTES;
  const allDayHour = settings.allDayEventHour ?? MORNING_HOUR;
  const allDayMinute = settings.allDayEventMinute ?? 0;

  const reminders: Reminder[] = [];
  const today = toISODate(now);

  if (settings.todos) {
    for (const todo of data.todos) {
      if (todo.done || !todo.due_date) continue;
      reminders.push({
        at: at(todo.due_date, todoHour, todoMinute),
        title: '오늘 마감인 할 일',
        body: todo.title,
        target: { kind: 'todo', id: todo.id },
      });
    }
  }

  if (settings.events) {
    for (const event of data.events) {
      if (event.start_time) {
        const [hour, minute] = event.start_time.split(':').map(Number);
        const start = at(event.event_date, hour, minute);
        reminders.push({
          at: new Date(start.getTime() - leadMinutes * 60_000),
          title: event.title,
          body: `${formatTimeString(event.start_time, clockFormat)}에 시작합니다.`,
        });
      } else {
        reminders.push({
          at: at(event.event_date, allDayHour, allDayMinute),
          title: event.title,
          body: '오늘 하루 종일 일정입니다.',
        });
      }
    }
  }

  // 그날 "아침 브리핑" 루틴(알림 켜짐)이 있으면, 설정의 아침 브리핑 대신 루틴 시각에 보낸다(두 번 오지 않게).
  // 날짜마다 따로 본다. 예: 브리핑 루틴이 평일에만 있으면 주말에는 설정의 아침 브리핑이 온다.
  const hasRoutineBriefing = (date: string) =>
    settings.routines &&
    routinesForDate(data.routines ?? [], date).some(
      (routine) => routine.kind === 'briefing' && routine.notify,
    );

  if (settings.briefing) {
    for (let offset = 0; offset < BRIEFING_DAYS_AHEAD; offset++) {
      const date = addDays(today, offset);
      if (hasRoutineBriefing(date)) continue;
      reminders.push(
        briefingFor(date, data, briefingHour, briefingMinute, undefined, undefined, clockFormat),
      );
    }
  }

  if (settings.news) {
    // 뉴스 제목은 미리 알 수 없으므로(알림은 휴대폰이 미리 예약해 둔다), 알림을 누르면 그때 최신 뉴스를 보여 준다.
    const newsHour = settings.newsHour ?? NEWS_HOUR;
    const newsMinute = settings.newsMinute ?? NEWS_MINUTE;
    for (let offset = 0; offset < NEWS_DAYS_AHEAD; offset++) {
      reminders.push({
        at: at(addDays(today, offset), newsHour, newsMinute),
        title: '📰 오늘의 이슈 뉴스',
        body: '지금 가장 많이 보는 주요 뉴스를 확인해 보세요.',
        url: NEWS_PATH,
      });
    }
  }

  if (settings.habits) {
    const remaining = data.habits.filter((habit) => !data.habitsDoneToday.has(habit.id));
    for (let offset = 0; offset < HABIT_DAYS_AHEAD; offset++) {
      const date = addDays(today, offset);
      const open = offset === 0 ? remaining : data.habits;
      // 습관이 없거나, 오늘 습관을 이미 다 체크했다면 알리지 않는다.
      if (open.length === 0) continue;
      // 하나뿐이면 이름을 적고 "완료" 버튼도 붙인다. 여러 개면 무엇을 끝냈는지 알 수 없다.
      const only = open.length === 1 ? open[0] : null;
      reminders.push({
        at: at(date, habitHour, habitMinute),
        title: '오늘의 습관',
        body: only
          ? `아직 체크하지 않은 습관: ${only.name}`
          : offset === 0
            ? `아직 체크하지 않은 습관이 ${open.length}개 있습니다.`
            : '오늘 습관을 체크해 보세요.',
        target: { kind: 'habit', id: only?.id ?? null, date },
      });
    }
  }

  const upcoming = (list: Reminder[], max: number) =>
    list
      .filter((reminder) => reminder.at.getTime() > now.getTime())
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .slice(0, max);

  const routineReminders = settings.routines
    ? buildRoutineReminders(data, today, clockFormat)
    : [];
  const timetableReminders = buildTimetableReminders(
    settings,
    data.timetableCourses ?? [],
    today,
    clockFormat,
  );
  const examReminders =
    (settings.exams ?? true)
      ? buildExamReminders(settings, data.exams ?? [], today, clockFormat)
      : [];
  return [
    ...upcoming(reminders, MAX_REMINDERS),
    ...upcoming(routineReminders, MAX_ROUTINE_REMINDERS),
    ...upcoming(timetableReminders, MAX_TIMETABLE_REMINDERS),
    ...upcoming(examReminders, MAX_EXAM_REMINDERS),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/**
 * 시험·과제 알림: 7일 전, 3일 전, 하루 전.
 * 시험 기간에는 같은 날 알릴 것이 여러 개일 수 있어서, 하루에 알림 하나로 묶는다.
 */
function buildExamReminders(
  settings: NotificationSettings,
  exams: readonly ReminderExam[],
  today: string,
  clockFormat?: ClockFormat,
): Reminder[] {
  const byDay = new Map<string, { exam: ReminderExam; lead: number }[]>();
  for (const exam of exams) {
    if (!isUpcomingExam(exam, today)) continue;
    for (const lead of EXAM_LEAD_DAYS) {
      const day = addDays(exam.due_date, -lead);
      if (day < today) continue;
      byDay.set(day, [...(byDay.get(day) ?? []), { exam, lead }]);
    }
  }

  return [...byDay].map(([day, items]) => {
    items.sort((a, b) => a.lead - b.lead);
    const fireAt = at(day, settings.examHour ?? EXAM_HOUR, settings.examMinute ?? 0);
    if (items.length === 1) {
      const { exam, lead } = items[0];
      const memo = exam.memo?.replace(/\s+/g, ' ').trim();
      return {
        at: fireAt,
        title: `🎯 ${ddayLabel(lead)} ${examName(exam)}`,
        body: [`${examKindLabel(exam.kind)} · ${examWhen(exam, clockFormat)}`, memo]
          .filter(Boolean)
          .join('\n'),
        url: EXAMS_PATH,
      };
    }
    return {
      at: fireAt,
      title: `🎯 다가오는 시험·과제 ${items.length}개`,
      body: items.map(({ exam, lead }) => `${ddayLabel(lead)} ${examName(exam)}`).join('\n'),
      url: EXAMS_PATH,
    };
  });
}

function formatLectureLeadText(minutes: number): string {
  if (minutes <= 0) return '곧 시작';
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60}시간 전`;
  if (minutes > 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}시간 ${m}분 전`;
  }
  return `${minutes}분 전`;
}

/**
 * 대학교 시간표 강의 알림:
 * 1) 매일 사용자가 지정한 시각에 오늘 있는 강의 목록 요약 알림
 * 2) 각 강의 시작 N시간/분 전 알림
 */
function buildTimetableReminders(
  settings: NotificationSettings,
  courses: readonly Pick<TimetableCourse, 'name' | 'room' | 'slots'>[],
  today: string,
  clockFormat?: ClockFormat,
): Reminder[] {
  const dailyOn = settings.timetableDaily ?? true;
  const beforeOn = settings.timetableBefore ?? true;
  if ((!dailyOn && !beforeOn) || courses.length === 0) return [];

  const dailyHour = settings.timetableDailyHour ?? 8;
  const dailyMinute = settings.timetableDailyMinute ?? 0;
  const beforeMinutes = Math.max(0, settings.timetableBeforeMinutes ?? 60);
  const leadText = formatLectureLeadText(beforeMinutes);

  const reminders: Reminder[] = [];

  for (let offset = 0; offset < TIMETABLE_DAYS_AHEAD; offset++) {
    const date = addDays(today, offset);
    // TimetableSlot.day: 0=월 .. 6=일 (JS getDay(): 0=일 .. 6=토)
    const jsDay = parseISODate(date).getDay();
    const ttDay = (jsDay + 6) % 7;

    const dayLectures = courses
      .flatMap((course) =>
        course.slots
          .filter((slot) => slot.day === ttDay)
          .map((slot) => ({ course, slot })),
      )
      .sort((a, b) => a.slot.startMin - b.slot.startMin);

    if (dayLectures.length === 0) continue;

    if (dailyOn) {
      const lines = dayLectures.map(({ course, slot }) => {
        const roomPart = course.room ? ` (${course.room})` : '';
        return `${formatMinutesClock(slot.startMin, clockFormat)} ${course.name}${roomPart}`;
      });
      reminders.push({
        at: at(date, dailyHour, dailyMinute),
        title: `📚 오늘의 강의 (${dayLectures.length}개)`,
        body: lines.join('\n'),
      });
    }

    if (beforeOn) {
      for (const { course, slot } of dayLectures) {
        const startHour = Math.floor(slot.startMin / 60);
        const startMin = slot.startMin % 60;
        const startAt = at(date, startHour, startMin);
        const fireAt = new Date(startAt.getTime() - beforeMinutes * 60_000);
        const roomPart = course.room ? ` · ${course.room}` : '';
        reminders.push({
          at: fireAt,
          title: `🎓 ${course.name} (${leadText})`,
          body: `${formatMinutesRange(slot.startMin, slot.endMin, clockFormat, '~')}${roomPart} 강의가 곧 시작해요.`,
        });
      }
    }
  }

  return reminders;
}

/** 하루 루틴 알림. 오늘부터 며칠 치, 루틴마다 정한 요일·시각에 하나씩 만든다. */
function buildRoutineReminders(
  data: ReminderData,
  today: string,
  clockFormat?: ClockFormat,
): Reminder[] {
  const all = data.routines ?? [];
  const reminders: Reminder[] = [];

  for (let offset = 0; offset < ROUTINE_DAYS_AHEAD; offset++) {
    const date = addDays(today, offset);
    const dayList = routinesForDate(all, date);

    dayList.forEach((routine, index) => {
      if (!routine.notify) return;
      // 오늘 이미 완료한 루틴은 알리지 않는다.
      if (offset === 0 && data.routinesDoneToday?.has(routine.id)) return;

      const { hour, minute } = routineHourMinute(routine);
      const next = dayList[index + 1];
      const nextLine = next
        ? `다음 루틴: ${routineTimeLabel(next, clockFormat)} ${next.title}`
        : undefined;

      if (routine.kind === 'briefing') {
        // 날씨 예보가 며칠 치뿐이라, 브리핑은 아침 브리핑과 같은 날수만큼만 미리 만든다.
        if (offset >= BRIEFING_DAYS_AHEAD) return;
        reminders.push({
          ...briefingFor(date, data, hour, minute, `☀️ ${routine.title}`, nextLine, clockFormat),
          target: { kind: 'routine', id: routine.id, date },
        });
        return;
      }

      reminders.push({
        at: at(date, hour, minute),
        title: `⏰ ${routineTimeLabel(routine, clockFormat)} ${routine.title}`,
        body: ['지금 시작할 시간이에요.', nextLine].filter(Boolean).join('\n'),
        target: { kind: 'routine', id: routine.id, date },
      });
    });
  }
  return reminders;
}
