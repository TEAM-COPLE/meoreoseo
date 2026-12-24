export type WidgetColorScheme = 'light' | 'dark';

export type WidgetPalette = {
  bg: string;
  surface: string;
  headerBg: string;
  checkEmpty: string;
  text: string;
  textSecondary: string;
  tint: string;
  tintSoft: string;
  onTint: string;
  success: string;
  warm: string;
  danger: string;
  dangerSoft: string;
};

export type WidgetThemeProps = {
  /** true이면 OS 다크/라이트 모드에 따라 themeDark / themeLight를 실시간 선택한다 */
  useSystemTheme: boolean;
  themeDark: WidgetPalette;
  themeLight: WidgetPalette;
};

export const DEFAULT_DARK_WIDGET_PALETTE: WidgetPalette = {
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

export const DEFAULT_LIGHT_WIDGET_PALETTE: WidgetPalette = {
  bg: '#FFFFFFFF',
  surface: '#F4F4F5FF',
  headerBg: '#00000000',
  checkEmpty: '#09090B24',
  text: '#09090B',
  textSecondary: '#52525B',
  tint: '#18181B',
  tintSoft: '#E4E4E7FF',
  onTint: '#FFFFFF',
  success: '#0E9F6E',
  warm: '#D97706',
  danger: '#DC263F',
  dangerSoft: '#FEE2E2FF',
};

export const DEFAULT_WIDGET_THEME_PROPS: WidgetThemeProps = {
  useSystemTheme: true,
  themeDark: DEFAULT_DARK_WIDGET_PALETTE,
  themeLight: DEFAULT_LIGHT_WIDGET_PALETTE,
};

export type TodoWidgetItem = {
  id: string;
  title: string;
  dueLabel: string;
  isOverdue: boolean;
  done: boolean;
};

export type TodoWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  dateLabel: string;
  pendingCount: number;
  doneTodayCount: number;
  items: TodoWidgetItem[];
};

export type EventWidgetItem = {
  id: string;
  title: string;
  timeLabel: string;
  isAllDay: boolean;
};

export type EventsWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  dateLabel: string;
  totalCount: number;
  items: EventWidgetItem[];
};

export type NoteWidgetItem = {
  id: string;
  title: string;
  preview: string;
  pinned: boolean;
  updatedLabel: string;
};

export type NotesWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  totalCount: number;
  items: NoteWidgetItem[];
};

export type HabitWidgetItem = {
  id: string;
  name: string;
  done: boolean;
  streak: number;
};

export type HabitsWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  doneCount: number;
  totalCount: number;
  items: HabitWidgetItem[];
};

export type StudyWidgetSubject = {
  name: string;
  durationLabel: string;
};

export type StudyWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  dateLabel: string;
  todayDurationLabel: string;
  goalLabel: string;
  /** 0~1 범위, 일일 목표 미설정 시 -1 (Android Kotlin 브리지가 null 을 허용하지 않음) */
  goalProgress: number;
  isGoalMet: boolean;
  streakDays: number;
  topSubjects: StudyWidgetSubject[];
};

export type WorkoutWidgetItem = {
  id: string;
  title: string;
  categoryLabel: string;
  summary: string;
  metricLabel: string;
};

export type WorkoutsWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  dateLabel: string;
  todayCount: number;
  todayDurationLabel: string;
  todayCaloriesLabel: string;
  weeklyDays: number;
  weeklySummaryLabel: string;
  items: WorkoutWidgetItem[];
};

export type RoutineWidgetItem = {
  id: string;
  title: string;
  timeLabel: string;
  done: boolean;
};

export type RoutinesWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  dateLabel: string;
  doneCount: number;
  totalCount: number;
  items: RoutineWidgetItem[];
};

export type TimetableWidgetItem = {
  id: string;
  name: string;
  startLabel: string;
  endLabel: string;
  timeLabel: string;
  room: string;
  color: string;
  /** 00:00 기준 시작·종료 분 (실시간 진행 중 강조용, 미리보기는 -1) */
  startMin: number;
  endMin: number;
  isOngoing: boolean;
};

export type TimetableWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  todayDate: string;
  dayLabel: string;
  semesterName: string;
  totalCount: number;
  items: TimetableWidgetItem[];
};

export type WeeklyTimetableDay = {
  /** 0=월 .. 6=일 */
  day: number;
  dayLabel: string;
  isToday: boolean;
  items: TimetableWidgetItem[];
};

export type WeeklyTimetableWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  todayDate: string;
  semesterName: string;
  todayDay: number;
  totalCount: number;
  days: WeeklyTimetableDay[];
};

export type DashboardWidgetProps = WidgetThemeProps & {
  colorScheme: WidgetColorScheme;
  dateLabel: string;
  routineDoneCount: number;
  routineTotalCount: number;
  routines: RoutineWidgetItem[];
  todoPendingCount: number;
  todos: { id: string; title: string; done: boolean }[];
  eventCount: number;
  events: { id: string; title: string; timeLabel: string }[];
  studyDurationLabel: string;
  studyGoalLabel: string;
  studyGoalProgress: number;
  studyIsGoalMet: boolean;
  studyStreakDays: number;
  habitDoneCount: number;
  habitTotalCount: number;
  habits: { id: string; name: string; done: boolean; streak: number }[];
  /** 메모가 없으면 id 가 빈 문자열('') */
  latestNote: { id: string; title: string; preview: string; pinned: boolean };
};

/**
 * 위젯 추가 화면(갤러리) 미리보기와 첫 실행 전에 표시되는 기본값.
 * 앱이 실행되어 동기화되면 즉시 실제 사용자 데이터와 위젯 설정으로 교체된다.
 */
export const INITIAL_TODO_WIDGET_PROPS: TodoWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  dateLabel: '오늘',
  pendingCount: 3,
  doneTodayCount: 1,
  items: [
    { id: 'preview-1', title: '장보기 (우유, 계란)', dueLabel: '오늘', isOverdue: false, done: false },
    { id: 'preview-2', title: '회의 자료 정리하기', dueLabel: '오늘', isOverdue: false, done: false },
    { id: 'preview-3', title: '운동 30분', dueLabel: '', isOverdue: false, done: true },
  ],
};

export const INITIAL_EVENTS_WIDGET_PROPS: EventsWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  dateLabel: '오늘 일정',
  totalCount: 2,
  items: [
    { id: 'preview-1', title: '팀 주간 미팅', timeLabel: '10:00 – 11:00', isAllDay: false },
    { id: 'preview-2', title: '치과 예약', timeLabel: '15:30', isAllDay: false },
  ],
};

export const INITIAL_NOTES_WIDGET_PROPS: NotesWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  totalCount: 2,
  items: [
    {
      id: 'preview-1',
      title: '이번 주 목표',
      preview: '매일 물 2L 마시기, 책 20페이지 읽기',
      pinned: true,
      updatedLabel: '오늘',
    },
    {
      id: 'preview-2',
      title: '아이디어 메모',
      preview: '주말 나들이 준비물 체크리스트',
      pinned: false,
      updatedLabel: '어제',
    },
  ],
};

export const INITIAL_HABITS_WIDGET_PROPS: HabitsWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  doneCount: 2,
  totalCount: 3,
  items: [
    { id: 'preview-1', name: '아침 스트레칭', done: true, streak: 7 },
    { id: 'preview-2', name: '물 1L 마시기', done: true, streak: 12 },
    { id: 'preview-3', name: '영단어 10개', done: false, streak: 4 },
  ],
};

export const INITIAL_ROUTINES_WIDGET_PROPS: RoutinesWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  dateLabel: '오늘',
  doneCount: 2,
  totalCount: 4,
  items: [
    { id: 'preview-1', title: '기상 · 물 한 잔', timeLabel: '07:00', done: true },
    { id: 'preview-2', title: '오전 집중 공부', timeLabel: '09:00', done: true },
    { id: 'preview-3', title: '점심 산책 20분', timeLabel: '13:00', done: false },
    { id: 'preview-4', title: '하루 정리 · 독서', timeLabel: '22:00', done: false },
  ],
};

export const INITIAL_TIMETABLE_WIDGET_PROPS: TimetableWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  todayDate: '',
  dayLabel: '화요일',
  semesterName: '2026년 2학기',
  totalCount: 3,
  items: [
    {
      id: 'preview-1',
      name: '인터랙션 디자인',
      startLabel: '09:00',
      endLabel: '10:30',
      timeLabel: '09:00 – 10:30',
      room: '조형관 302',
      color: '#4C6EF5',
      startMin: -1,
      endMin: -1,
      isOngoing: false,
    },
    {
      id: 'preview-2',
      name: '알고리즘',
      startLabel: '13:00',
      endLabel: '14:30',
      timeLabel: '13:00 – 14:30',
      room: '공학관 410',
      color: '#0CA678',
      startMin: -1,
      endMin: -1,
      isOngoing: false,
    },
    {
      id: 'preview-3',
      name: '데이터 시각화',
      startLabel: '15:00',
      endLabel: '16:30',
      timeLabel: '15:00 – 16:30',
      room: '창의관 205',
      color: '#F76707',
      startMin: -1,
      endMin: -1,
      isOngoing: false,
    },
  ],
};

export const INITIAL_WEEKLY_TIMETABLE_WIDGET_PROPS: WeeklyTimetableWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  todayDate: '',
  semesterName: '2026년 2학기',
  todayDay: 1,
  totalCount: 6,
  days: [
    {
      day: 0,
      dayLabel: '월',
      isToday: false,
      items: [
        {
          id: 'wk-mon-1',
          name: '인터랙션 디자인',
          startLabel: '09:00',
          endLabel: '10:30',
          timeLabel: '09:00 – 10:30',
          room: '조형관 302',
          color: '#4C6EF5',
          startMin: -1,
          endMin: -1,
          isOngoing: false,
        },
        {
          id: 'wk-mon-2',
          name: '알고리즘',
          startLabel: '13:00',
          endLabel: '14:30',
          timeLabel: '13:00 – 14:30',
          room: '공학관 410',
          color: '#0CA678',
          startMin: -1,
          endMin: -1,
          isOngoing: false,
        },
      ],
    },
    {
      day: 1,
      dayLabel: '화',
      isToday: true,
      items: [
        {
          id: 'wk-tue-1',
          name: '데이터 시각화',
          startLabel: '10:30',
          endLabel: '12:00',
          timeLabel: '10:30 – 12:00',
          room: '창의관 205',
          color: '#F76707',
          startMin: -1,
          endMin: -1,
          isOngoing: false,
        },
      ],
    },
    {
      day: 2,
      dayLabel: '수',
      isToday: false,
      items: [
        {
          id: 'wk-wed-1',
          name: '인터랙션 디자인',
          startLabel: '09:00',
          endLabel: '10:30',
          timeLabel: '09:00 – 10:30',
          room: '조형관 302',
          color: '#4C6EF5',
          startMin: -1,
          endMin: -1,
          isOngoing: false,
        },
      ],
    },
    {
      day: 3,
      dayLabel: '목',
      isToday: false,
      items: [
        {
          id: 'wk-thu-1',
          name: '운영체제',
          startLabel: '14:00',
          endLabel: '15:30',
          timeLabel: '14:00 – 15:30',
          room: '공학관 301',
          color: '#7048E8',
          startMin: -1,
          endMin: -1,
          isOngoing: false,
        },
      ],
    },
    {
      day: 4,
      dayLabel: '금',
      isToday: false,
      items: [
        {
          id: 'wk-fri-1',
          name: '캡스톤 디자인',
          startLabel: '10:00',
          endLabel: '12:00',
          timeLabel: '10:00 – 12:00',
          room: '창의관 102',
          color: '#37B24D',
          startMin: -1,
          endMin: -1,
          isOngoing: false,
        },
      ],
    },
  ],
};

export const INITIAL_DASHBOARD_WIDGET_PROPS: DashboardWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  dateLabel: '오늘',
  routineDoneCount: 2,
  routineTotalCount: 4,
  routines: [
    { id: 'preview-1', title: '기상 · 물 한 잔', timeLabel: '07:00', done: true },
    { id: 'preview-2', title: '오전 집중 공부', timeLabel: '09:00', done: false },
  ],
  todoPendingCount: 2,
  todos: [
    { id: 'preview-1', title: '장보기 (우유, 계란)', done: false },
    { id: 'preview-2', title: '회의 자료 정리', done: false },
  ],
  eventCount: 2,
  events: [
    { id: 'preview-1', title: '팀 주간 미팅', timeLabel: '10:00' },
    { id: 'preview-2', title: '치과 예약', timeLabel: '15:30' },
  ],
  studyDurationLabel: '2시간 15분',
  studyGoalLabel: '목표 3시간 · 75%',
  studyGoalProgress: 0.75,
  studyIsGoalMet: false,
  studyStreakDays: 6,
  habitDoneCount: 2,
  habitTotalCount: 3,
  habits: [
    { id: 'preview-1', name: '아침 스트레칭', done: true, streak: 7 },
    { id: 'preview-2', name: '물 1L 마시기', done: false, streak: 4 },
  ],
  latestNote: {
    id: 'preview-1',
    title: '이번 주 목표',
    preview: '매일 물 2L 마시기, 책 20페이지 읽기',
    pinned: true,
  },
};

export const INITIAL_STUDY_WIDGET_PROPS: StudyWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  dateLabel: '오늘',
  todayDurationLabel: '2시간 15분',
  goalLabel: '목표 3시간 · 75%',
  goalProgress: 0.75,
  isGoalMet: false,
  streakDays: 6,
  topSubjects: [
    { name: '영어 독해', durationLabel: '1시간 10분' },
    { name: '알고리즘', durationLabel: '45분' },
    { name: '한국사', durationLabel: '20분' },
  ],
};

export const INITIAL_WORKOUTS_WIDGET_PROPS: WorkoutsWidgetProps = {
  ...DEFAULT_WIDGET_THEME_PROPS,
  colorScheme: 'dark',
  dateLabel: '오늘',
  todayCount: 2,
  todayDurationLabel: '50분',
  todayCaloriesLabel: '360 kcal',
  weeklyDays: 3,
  weeklySummaryLabel: '이번 주 3일 · 2시간 15분',
  items: [
    {
      id: 'preview-1',
      title: '벤치프레스',
      categoryLabel: '근력',
      summary: '4세트 · 총 2,400kg · 보통',
      metricLabel: '140 kcal',
    },
    {
      id: 'preview-2',
      title: '러닝',
      categoryLabel: '유산소',
      summary: '30분 · 5km · 보통',
      metricLabel: '220 kcal',
    },
  ],
};
