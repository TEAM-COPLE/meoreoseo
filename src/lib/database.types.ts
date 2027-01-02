/**
 * Supabase 데이터베이스의 테이블 모양을 TypeScript 타입으로 옮긴 파일.
 * supabase/migrations 의 구조를 바꾸면 이 파일도 다시 만들어야 한다.
 * (Supabase CLI: `npx supabase gen types typescript --project-id <프로젝트 ID>`)
 */

type Table<Row, Optional extends keyof Row> = {
  Row: Row;
  Insert: Omit<Row, Optional> & Partial<Pick<Row, Optional>>;
  Update: Partial<Row>;
  Relationships: [];
};

type TodoRow = {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  due_date: string | null;
  /** 시작일. 시작일 ~ 마감일 기간이 달력에 보인다 (없으면 마감일 하루) */
  start_date: string | null;
  priority: number;
  done: boolean;
  done_at: string | null;
  created_at: string;
  /** 반복 방법: 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' (반복 안 하면 null) */
  repeat: string | null;
  /** 반복의 기준 날짜 */
  repeat_start: string | null;
  /** 이 할 일을 자동으로 만든 이전 할 일의 id */
  previous_id: string | null;
  /** 붙인 태그의 id (없으면 null) */
  tag_id: string | null;
};

type EventRow = {
  id: string;
  user_id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  memo: string | null;
  created_at: string;
  /** 반복 방법 (반복 안 하면 null) */
  repeat: string | null;
  /** 반복이 끝나는 날 (없으면 계속) */
  repeat_until: string | null;
  /** 붙인 태그의 id (없으면 null) */
  tag_id: string | null;
  /** 일정 개별 색상 (#RRGGBB, 미지정이면 null) */
  color: string | null;
  /** 반복 중 빠진 날짜들 (구글 캘린더에서 그날만 지운 경우 등) */
  excluded_dates: string[];
  /** 구글 캘린더 쪽 같은 일정의 id (서버만 바꾼다) */
  google_event_id: string | null;
  /** 그 일정이 들어 있는 구글 캘린더의 id (서버만 바꾼다) */
  google_calendar_id: string | null;
  /** 남이 만든 회의 초대처럼 구글에서만 고칠 수 있는 일정인지 (서버만 바꾼다) */
  google_readonly: boolean;
  /** 아직 구글에 보내지 않은 변경이 있는지 (서버만 바꾼다) */
  google_dirty: boolean;
  /** 앱에서 고칠 때마다 1씩 늘어나는 번호 (서버만 바꾼다) */
  local_version: number;
  /** 구글에서 받은 원래 모양 중 멀어서가 담지 못하는 정보 (서버만 바꾼다) */
  google_original: unknown;
};

/** 할 일·일정에 붙이는 색상 태그 */
type TagRow = {
  id: string;
  user_id: string;
  name: string;
  /** 색 이름 (예: 'red', 'blue'). 실제 색은 src/lib/tags.ts 에 있다. */
  color: string;
  created_at: string;
};

type HabitRow = {
  id: string;
  user_id: string;
  name: string;
  archived: boolean;
  created_at: string;
};

type HabitLogRow = {
  id: string;
  user_id: string;
  habit_id: string;
  log_date: string;
  created_at: string;
};

/** 하루 루틴 한 항목. 예: 06:10 샤워 */
type RoutineRow = {
  id: string;
  user_id: string;
  title: string;
  /** 하는 시각 'HH:MM:SS' */
  time_of_day: string;
  /** 하는 요일들 (0=일 … 6=토) */
  weekdays: number[];
  /** 'normal'(보통) 또는 'briefing'(아침 브리핑: 알림에 할 일·일정·날씨 요약을 담는다) */
  kind: string;
  /** 그 시각에 휴대폰 알림을 보낼지 */
  notify: boolean;
  created_at: string;
};

/** 루틴을 완료한 날짜 기록 */
type RoutineLogRow = {
  id: string;
  user_id: string;
  routine_id: string;
  log_date: string;
  created_at: string;
};

type NoteRow = {
  id: string;
  user_id: string;
  title: string;
  body: string;
  pinned: boolean;
  /** 연결된 공부 과목 id (없으면 null) */
  subject_id: string | null;
  created_at: string;
  updated_at: string;
};

type UserSettingsRow = {
  user_id: string;
  weather_place_id: string | null;
  weather_name: string | null;
  weather_detail: string | null;
  weather_latitude: number | null;
  weather_longitude: number | null;
  updated_at: string;
};

type ErrorLogRow = {
  id: string;
  user_id: string;
  created_at: string;
  source: string;
  message: string;
  detail: string | null;
  platform: string;
  app_version: string | null;
};

type StudyProfileRow = {
  user_id: string;
  /** 공부 화면에서 다른 사람에게 보이는 이름 (2~12자) */
  nickname: string;
  /** 한 줄 다짐 (40자까지) */
  status_message: string;
  /** 하루 목표 공부 시간(분) */
  daily_goal_minutes: number;
  /** 전체 랭킹에 참여하는지 */
  public_ranking: boolean;
  created_at: string;
  updated_at: string;
};

type StudySubjectRow = {
  id: string;
  user_id: string;
  name: string;
  /** 태그와 같은 색 이름 (lib/tags.ts 의 TAG_COLORS) */
  color: string;
  sort: number;
  created_at: string;
};

type StudySessionRow = {
  id: string;
  user_id: string;
  subject_id: string | null;
  /** 어느 날의 공부로 칠지 'YYYY-MM-DD' */
  study_date: string;
  started_at: string;
  ended_at: string;
  seconds: number;
  created_at: string;
};

/** 과목 하나의 성적. 중학교·고등학교·대학교가 같은 표를 쓴다. */
type GradeCourseRow = {
  id: string;
  user_id: string;
  level: 'middle' | 'high' | 'college';
  /** 학기 이름. 예: '1학년 1학기', '2026년 2학기' */
  semester: string;
  name: string;
  /** general: 보통, major: 대학 전공, arts: 중학교 체육·예술 */
  kind: 'general' | 'major' | 'arts';
  credits: number;
  /** 비어 있으면 아직 성적을 적지 않은 과목 */
  grade: string | null;
  /** 원점수 (적고 싶을 때만) */
  score: number | null;
  /** 시간표나 예전 학점 계산기에서 가져온 과목이면 그 과목의 id */
  source_id: string | null;
  created_at: string;
};

/** 성적 화면 설정. 사람마다 한 줄 */
type GradeSettingsRow = {
  user_id: string;
  /** 마지막으로 고른 학생 구분. 아직 안 골랐으면 null */
  level: 'middle' | 'high' | 'college' | null;
  gpa_scale: '4.5' | '4.3';
  updated_at: string;
};

type StudyLiveRow = {
  user_id: string;
  subject_name: string | null;
  started_at: string;
  updated_at: string;
};

type StudyGroupRow = {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  owner_id: string;
  created_at: string;
};

type StudyGroupMemberRow = {
  group_id: string;
  user_id: string;
  joined_at: string;
};

type StudyRelayCourseRow = {
  id: string;
  user_id: string;
  name: string;
  steps: unknown;
  auto_advance: boolean;
  created_at: string;
  updated_at: string;
};

type TimetableSemesterRow = {
  id: string;
  user_id: string;
  name: string;
  is_active: boolean;
  start_hour: number;
  end_hour: number;
  show_weekend: boolean;
  created_at: string;
  updated_at: string;
};

type TimetableCourseRow = {
  id: string;
  user_id: string;
  semester_id: string;
  subject_id: string | null;
  name: string;
  professor: string;
  room: string;
  credits: number;
  color: string;
  slots: unknown;
  memo: string;
  created_at: string;
  updated_at: string;
};

/** 시험이나 과제 한 건 */
type ExamRow = {
  id: string;
  user_id: string;
  kind: 'exam' | 'assignment';
  title: string;
  /** 연결한 공부 과목의 id (없으면 null) */
  subject_id: string | null;
  /** 시험 보는 날 또는 과제 마감일 */
  due_date: string;
  due_time: string | null;
  /** 시험 범위나 과제 내용 */
  memo: string | null;
  /** 끝냈는지 */
  done: boolean;
  created_at: string;
};

/** 러닝의 구간 하나. 예: 1km 를 5분 30초에 */
export type RunSplitJson = { km: number; seconds: number };

/**
 * 러닝을 자세히 적은 내용 (workouts.run). 적지 않은 칸은 아예 빼고 저장한다.
 * 거리는 여기가 아니라 workouts.distance_km 에 있다.
 * 다른 기기(예: 워치)에서 러닝을 저장할 때도 이 모양을 그대로 쓴다.
 */
export type RunJson = {
  /** 달린 시간(초). workouts.duration_minutes 에는 이 값을 분으로 반올림해 함께 남긴다 */
  seconds: number;
  /** 편하게 · 길게 · 템포 · 인터벌 · 대회 · 회복 */
  kind?: 'easy' | 'long' | 'tempo' | 'interval' | 'race' | 'recovery';
  /** 야외 · 러닝머신 · 트랙 */
  place?: 'outdoor' | 'treadmill' | 'track';
  /** 구간 기록. 달린 순서대로 */
  splits?: RunSplitJson[];
  /** 평균·최고 심박수 (1분에 몇 번) */
  avgHr?: number;
  maxHr?: number;
  /** 케이던스: 1분 동안의 걸음 수 (양발 합쳐서) */
  cadence?: number;
  /** 오른 높이의 합(m) */
  climb?: number;
  /** 신은 신발 이름 */
  shoe?: string;
};

/** 운동 기록 한 건. 예: 벤치프레스 3세트, 러닝 30분 */
type WorkoutRow = {
  id: string;
  user_id: string;
  workout_date: string;
  category: 'strength' | 'cardio' | 'sports' | 'other';
  /** 운동 종류 이름표 (lib/workouts.ts 의 ACTIVITIES). 직접 쓴 운동은 'custom' */
  activity: string;
  title: string;
  intensity: 'light' | 'moderate' | 'vigorous';
  duration_minutes: number | null;
  distance_km: number | null;
  /** 근력 운동의 세트 목록 (맨몸이면 weight 가 null) */
  sets: { weight: number | null; reps: number }[];
  /** 기록할 때의 몸무게 */
  weight_kg: number | null;
  /** 직접 적은 칼로리. 비어 있으면 앱이 계산한다 */
  calories: number | null;
  memo: string | null;
  created_at: string;
  /** 헬스장에서 한 종목과 세트. 헬스 기록이 아니면 null */
  exercises: GymExerciseJson[] | null;
  /** 시작하고 끝낸 시각. 실시간으로 재거나 삼성 헬스에서 가져온 운동에 있고, 나중에 적었으면 null */
  started_at: string | null;
  ended_at: string | null;
  /** 어떤 헬스 루틴으로 한 운동인지 */
  routine_id: string | null;
  /** 러닝을 자세히 적은 내용. 러닝이 아니거나 예전에 적은 기록이면 null */
  run: RunJson | null;
};

/** 무엇을 적는 종목인지. 자세한 뜻은 lib/gym.ts 에 있다 */
export type GymTracking =
  | 'weight'
  | 'bodyweight'
  | 'assisted'
  | 'reps'
  | 'time'
  | 'weight-time'
  | 'cardio'
  | 'carry';

/** 헬스 기록의 세트 하나. 적지 않은 칸은 아예 빼고 저장한다 */
export type GymSetJson = {
  /** 워밍업 · 드롭 세트 · 실패 지점까지. 보통 세트면 없다 */
  kind?: 'warmup' | 'drop' | 'failure';
  /** 무게(kg). 맨몸 종목은 더한 무게, 보조 종목은 도움받은 무게 */
  weight?: number;
  reps?: number;
  /** 루틴에서 목표 횟수를 "8~12회"처럼 적었을 때의 큰 쪽 */
  repsMax?: number;
  seconds?: number;
  /** 거리(km) */
  distance?: number;
  /** 힘든 정도 (6~10) */
  rpe?: number;
};

/** 헬스 기록·루틴에 들어가는 종목 하나 */
export type GymExerciseJson = {
  /** 종목 이름표 (lib/gym-exercises.ts). 직접 만든 종목은 'custom:<id>' */
  exercise: string;
  name: string;
  /** 보통의 무게×횟수('weight') 종목이면 없다 */
  tracking?: GymTracking;
  /** 직접 만든 종목의 주로 쓰는 근육. 종목을 지워도 기록을 읽을 수 있게 함께 남긴다 */
  muscle?: string;
  /** 이 종목을 파운드로 적었으면 'lb' */
  unit?: 'lb';
  /** 세트 사이 쉬는 시간(초) */
  rest?: number;
  /** 슈퍼세트로 묶은 종목끼리 같은 번호 */
  group?: number;
  memo?: string;
  sets: GymSetJson[];
};

/** 내 헬스 루틴 */
type GymRoutineRow = {
  id: string;
  user_id: string;
  name: string;
  folder: string | null;
  /** 이 루틴을 하는 요일 (0=일 … 6=토) */
  weekdays: number[];
  exercises: GymExerciseJson[];
  memo: string | null;
  sort: number;
  created_at: string;
  updated_at: string;
};

/** 직접 만든 헬스 종목 */
type GymCustomExerciseRow = {
  id: string;
  user_id: string;
  name: string;
  muscle: string;
  secondary: string[];
  equipment: string;
  tracking: GymTracking;
  memo: string | null;
  created_at: string;
};

/** 헬스 설정. prefs 의 모양은 lib/gym-prefs.ts 에 있다 */
type GymSettingsRow = {
  user_id: string;
  prefs: Record<string, unknown>;
  updated_at: string;
};

/** 날짜별 몸 기록 (하루에 한 줄) */
type BodyLogRow = {
  id: string;
  user_id: string;
  log_date: string;
  weight_kg: number | null;
  fat_percent: number | null;
  muscle_kg: number | null;
  created_at: string;
  updated_at: string;
};

/** 기초대사량 계산에 쓰는 신체 정보 */
type BodyProfileRow = {
  user_id: string;
  sex: 'male' | 'female' | null;
  birth_year: number;
  height_cm: number;
  weight_kg: number;
  /** 운동을 뺀 평소 활동량 */
  activity_level: 'low' | 'medium' | 'high';
  created_at: string;
  updated_at: string;
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.18';
  };
  public: {
    Tables: {
      todos: Table<
        TodoRow,
        | 'id'
        | 'user_id'
        | 'notes'
        | 'due_date'
        | 'start_date'
        | 'priority'
        | 'done'
        | 'done_at'
        | 'created_at'
        | 'repeat'
        | 'repeat_start'
        | 'previous_id'
        | 'tag_id'
      >;
      events: Table<
        EventRow,
        | 'id'
        | 'user_id'
        | 'start_time'
        | 'end_time'
        | 'memo'
        | 'created_at'
        | 'repeat'
        | 'repeat_until'
        | 'tag_id'
        | 'color'
        | 'excluded_dates'
        | 'google_event_id'
        | 'google_calendar_id'
        | 'google_readonly'
        | 'google_dirty'
        | 'local_version'
        | 'google_original'
      >;
      tags: Table<TagRow, 'id' | 'user_id' | 'created_at'>;
      habits: Table<HabitRow, 'id' | 'user_id' | 'archived' | 'created_at'>;
      habit_logs: Table<HabitLogRow, 'id' | 'user_id' | 'created_at'>;
      routines: Table<
        RoutineRow,
        'id' | 'user_id' | 'weekdays' | 'kind' | 'notify' | 'created_at'
      >;
      routine_logs: Table<RoutineLogRow, 'id' | 'user_id' | 'created_at'>;
      notes: Table<
        NoteRow,
        'id' | 'user_id' | 'title' | 'body' | 'pinned' | 'subject_id' | 'created_at' | 'updated_at'
      >;
      user_settings: Table<
        UserSettingsRow,
        | 'user_id'
        | 'weather_place_id'
        | 'weather_name'
        | 'weather_detail'
        | 'weather_latitude'
        | 'weather_longitude'
        | 'updated_at'
      >;
      error_logs: Table<
        ErrorLogRow,
        'id' | 'user_id' | 'created_at' | 'detail' | 'app_version'
      >;
      exams: Table<
        ExamRow,
        | 'id'
        | 'user_id'
        | 'kind'
        | 'subject_id'
        | 'due_time'
        | 'memo'
        | 'done'
        | 'created_at'
      >;
      workouts: Table<
        WorkoutRow,
        | 'id'
        | 'user_id'
        | 'intensity'
        | 'duration_minutes'
        | 'distance_km'
        | 'sets'
        | 'weight_kg'
        | 'calories'
        | 'memo'
        | 'created_at'
        | 'exercises'
        | 'started_at'
        | 'ended_at'
        | 'routine_id'
        | 'run'
      >;
      body_profiles: Table<
        BodyProfileRow,
        'user_id' | 'sex' | 'activity_level' | 'created_at' | 'updated_at'
      >;
      gym_routines: Table<
        GymRoutineRow,
        | 'id'
        | 'user_id'
        | 'folder'
        | 'weekdays'
        | 'exercises'
        | 'memo'
        | 'sort'
        | 'created_at'
        | 'updated_at'
      >;
      gym_exercises: Table<
        GymCustomExerciseRow,
        'id' | 'user_id' | 'secondary' | 'memo' | 'created_at'
      >;
      gym_settings: Table<GymSettingsRow, 'user_id' | 'prefs' | 'updated_at'>;
      body_logs: Table<
        BodyLogRow,
        | 'id'
        | 'user_id'
        | 'weight_kg'
        | 'fat_percent'
        | 'muscle_kg'
        | 'created_at'
        | 'updated_at'
      >;
      study_profiles: Table<
        StudyProfileRow,
        | 'user_id'
        | 'status_message'
        | 'daily_goal_minutes'
        | 'public_ranking'
        | 'created_at'
        | 'updated_at'
      >;
      study_subjects: Table<StudySubjectRow, 'id' | 'user_id' | 'color' | 'sort' | 'created_at'>;
      study_sessions: Table<StudySessionRow, 'id' | 'user_id' | 'subject_id' | 'created_at'>;
      grade_courses: Table<
        GradeCourseRow,
        'id' | 'user_id' | 'kind' | 'credits' | 'grade' | 'score' | 'source_id' | 'created_at'
      >;
      grade_settings: Table<GradeSettingsRow, 'user_id' | 'level' | 'gpa_scale' | 'updated_at'>;
      study_live: Table<StudyLiveRow, 'user_id' | 'subject_name' | 'updated_at'>;
      study_groups: Table<StudyGroupRow, 'id' | 'description' | 'created_at'>;
      study_group_members: Table<StudyGroupMemberRow, 'joined_at'>;
      study_relay_courses_v2: Table<
        StudyRelayCourseRow,
        'id' | 'user_id' | 'steps' | 'auto_advance' | 'created_at' | 'updated_at'
      >;
      timetable_semesters_v2: Table<
        TimetableSemesterRow,
        | 'id'
        | 'user_id'
        | 'is_active'
        | 'start_hour'
        | 'end_hour'
        | 'show_weekend'
        | 'created_at'
        | 'updated_at'
      >;
      timetable_courses_v2: Table<
        TimetableCourseRow,
        | 'id'
        | 'user_id'
        | 'subject_id'
        | 'professor'
        | 'room'
        | 'credits'
        | 'color'
        | 'slots'
        | 'memo'
        | 'created_at'
        | 'updated_at'
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      create_study_group: { Args: { p_name: string; p_description?: string }; Returns: string };
      join_study_group: { Args: { p_code: string }; Returns: string };
      leave_study_group: { Args: { p_group: string }; Returns: undefined };
      kick_study_group_member: { Args: { p_group: string; p_user: string }; Returns: undefined };
      study_group_board: {
        Args: { p_group: string; p_from: string; p_to: string };
        Returns: {
          user_id: string;
          nickname: string;
          status_message: string;
          total_seconds: number;
          live_started_at: string | null;
          live_subject: string | null;
          is_me: boolean;
          is_owner: boolean;
        }[];
      };
      study_ranking: {
        Args: { p_from: string; p_to: string; p_limit?: number };
        Returns: {
          rank: number;
          nickname: string;
          status_message: string;
          total_seconds: number;
          live_started_at: string | null;
          is_me: boolean;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

/** 테이블 한 행의 타입. 예: Tables<'todos'> */
export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];
