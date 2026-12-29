import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Tables } from './database.types';
import type { City } from './weather';

export const DEV_USER_ID = 'dev-local-user';

const DB_PREFIX = 'meoreoseo:local-db:';

export type LocalTableName =
  | 'todos'
  | 'events'
  | 'habits'
  | 'habit_logs'
  | 'notes'
  | 'tags'
  | 'routines'
  | 'routine_logs'
  | 'grade_courses'
  | 'grade_settings'
  | 'weather_city'
  | 'study_profiles'
  | 'study_subjects'
  | 'study_sessions'
  | 'exams'
  | 'workouts'
  | 'body_profiles'
  | 'gym_routines'
  | 'gym_exercises'
  | 'gym_settings'
  | 'body_logs';

type TableName = LocalTableName;

const ALL_TABLES: readonly TableName[] = [
  'todos',
  'events',
  'habits',
  'habit_logs',
  'notes',
  'tags',
  'routines',
  'routine_logs',
  'grade_courses',
  'grade_settings',
  'weather_city',
  'study_profiles',
  'study_subjects',
  'study_sessions',
  'exams',
  'workouts',
  'body_profiles',
  'gym_routines',
  'gym_exercises',
  'gym_settings',
  'body_logs',
];

const tableLocks = new Map<TableName, Promise<unknown>>();
const tableCache = new Map<TableName, unknown[]>();
let weatherCityCache: City | null | undefined;

function cmpAsc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function cmpDesc(a: string, b: string): number {
  return b < a ? -1 : b > a ? 1 : 0;
}

function withTableLock<T>(table: TableName, task: () => Promise<T>): Promise<T> {
  const prev = tableLocks.get(table) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  tableLocks.set(table, next);
  next.finally(() => {
    if (tableLocks.get(table) === next) {
      tableLocks.delete(table);
    }
  });
  return next;
}

async function readTable<T>(table: TableName): Promise<T[]> {
  const cached = tableCache.get(table);
  if (cached !== undefined) return cached as T[];
  const raw = await AsyncStorage.getItem(`${DB_PREFIX}${table}`);
  if (!raw) {
    const empty: T[] = [];
    tableCache.set(table, empty);
    return empty;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const rows = Array.isArray(parsed) ? (parsed as T[]) : [];
    tableCache.set(table, rows);
    return rows;
  } catch {
    const empty: T[] = [];
    tableCache.set(table, empty);
    return empty;
  }
}

async function writeTable<T>(table: TableName, rows: T[]): Promise<void> {
  tableCache.set(table, rows);
  await AsyncStorage.setItem(`${DB_PREFIX}${table}`, JSON.stringify(rows));
}

export function generateId(): string {
  const randomUUID = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID;
  if (typeof randomUUID === 'function') {
    return randomUUID.call(globalThis.crypto);
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function clearLocalTables(tables: readonly LocalTableName[]): Promise<void> {
  if (tables.length === 0) return;
  if (tables.includes('weather_city')) {
    weatherCityCache = null;
  }
  await Promise.all(
    tables.map((table) =>
      withTableLock(table, async () => {
        tableCache.delete(table);
        await AsyncStorage.removeItem(`${DB_PREFIX}${table}`);
      }),
    ),
  );
}

export async function clearLocalDb(): Promise<void> {
  await clearLocalTables(ALL_TABLES);
}

export type LocalDbSnapshot = {
  tags: TagRow[];
  todos: TodoRow[];
  events: EventRow[];
  habits: HabitRow[];
  habitLogs: HabitLogRow[];
  routines: RoutineRow[];
  routineLogs: RoutineLogRow[];
  gradeCourses: GradeCourseRow[];
  gradeSettings: GradeSettingsRow | null;
  notes: NoteRow[];
  weatherCity: City | null;
  studyProfile: StudyProfileRow | null;
  studySubjects: StudySubjectRow[];
  studySessions: StudySessionRow[];
  exams: ExamRow[];
  workouts: WorkoutRow[];
  bodyProfile: BodyProfileRow | null;
  gymRoutines: GymRoutineRow[];
  gymExercises: GymCustomExerciseRow[];
  gymSettings: GymSettingsRow | null;
  bodyLogs: BodyLogRow[];
};

/** 오프라인 모드 기기 저장소의 전체 데이터를 한 번에 읽는다. */
export async function readLocalSnapshot(): Promise<LocalDbSnapshot> {
  const [
    tags,
    todos,
    events,
    habits,
    habitLogs,
    routines,
    routineLogs,
    gradeCourses,
    gradeSettings,
    notes,
    weatherCity,
    studyProfiles,
    studySubjects,
    studySessions,
    exams,
    workouts,
    bodyProfiles,
    gymRoutines,
    gymExercises,
    gymSettings,
    bodyLogs,
  ] = await Promise.all([
    readTable<TagRow>('tags'),
    readTable<TodoRow>('todos'),
    readTable<EventRow>('events'),
    readTable<HabitRow>('habits'),
    readTable<HabitLogRow>('habit_logs'),
    readTable<RoutineRow>('routines'),
    readTable<RoutineLogRow>('routine_logs'),
    readTable<GradeCourseRow>('grade_courses'),
    readTable<GradeSettingsRow>('grade_settings'),
    readTable<NoteRow>('notes'),
    localGetWeatherCity(),
    readTable<StudyProfileRow>('study_profiles'),
    readTable<StudySubjectRow>('study_subjects'),
    readTable<StudySessionRow>('study_sessions'),
    readTable<ExamRow>('exams'),
    readTable<WorkoutRow>('workouts'),
    readTable<BodyProfileRow>('body_profiles'),
    readTable<GymRoutineRow>('gym_routines'),
    readTable<GymCustomExerciseRow>('gym_exercises'),
    readTable<GymSettingsRow>('gym_settings'),
    readTable<BodyLogRow>('body_logs'),
  ]);
  return {
    tags,
    todos,
    events,
    habits,
    habitLogs,
    routines,
    routineLogs,
    gradeCourses,
    gradeSettings: gradeSettings[0] ?? null,
    notes,
    weatherCity,
    studyProfile: studyProfiles[0] ?? null,
    studySubjects,
    studySessions,
    exams,
    workouts,
    bodyProfile: bodyProfiles[0] ?? null,
    gymRoutines,
    gymExercises,
    gymSettings: gymSettings[0] ?? null,
    bodyLogs,
  };
}

/** 클라우드(DB)에서 내려받은 전체 데이터를 오프라인 기기 저장소에 덮어쓴다. */
export async function replaceLocalSnapshot(snapshot: LocalDbSnapshot): Promise<void> {
  await Promise.all([
    withTableLock('tags', () => writeTable('tags', snapshot.tags)),
    withTableLock('todos', () => writeTable('todos', snapshot.todos)),
    withTableLock('events', () => writeTable('events', snapshot.events)),
    withTableLock('habits', () => writeTable('habits', snapshot.habits)),
    withTableLock('habit_logs', () => writeTable('habit_logs', snapshot.habitLogs)),
    withTableLock('routines', () => writeTable('routines', snapshot.routines)),
    withTableLock('routine_logs', () => writeTable('routine_logs', snapshot.routineLogs)),
    withTableLock('grade_courses', () => writeTable('grade_courses', snapshot.gradeCourses)),
    withTableLock('grade_settings', () =>
      writeTable('grade_settings', snapshot.gradeSettings ? [snapshot.gradeSettings] : []),
    ),
    withTableLock('notes', () => writeTable('notes', snapshot.notes)),
    withTableLock('study_profiles', () =>
      writeTable('study_profiles', snapshot.studyProfile ? [snapshot.studyProfile] : []),
    ),
    withTableLock('study_subjects', () => writeTable('study_subjects', snapshot.studySubjects)),
    withTableLock('study_sessions', () => writeTable('study_sessions', snapshot.studySessions)),
    withTableLock('exams', () => writeTable('exams', snapshot.exams)),
    withTableLock('workouts', () => writeTable('workouts', snapshot.workouts)),
    withTableLock('body_profiles', () =>
      writeTable('body_profiles', snapshot.bodyProfile ? [snapshot.bodyProfile] : []),
    ),
    withTableLock('gym_routines', () => writeTable('gym_routines', snapshot.gymRoutines)),
    withTableLock('gym_exercises', () => writeTable('gym_exercises', snapshot.gymExercises)),
    withTableLock('gym_settings', () =>
      writeTable('gym_settings', snapshot.gymSettings ? [snapshot.gymSettings] : []),
    ),
    withTableLock('body_logs', () => writeTable('body_logs', snapshot.bodyLogs)),
    withTableLock('weather_city', async () => {
      weatherCityCache = snapshot.weatherCity;
      if (snapshot.weatherCity) {
        await AsyncStorage.setItem(
          `${DB_PREFIX}weather_city`,
          JSON.stringify(snapshot.weatherCity),
        );
      } else {
        await AsyncStorage.removeItem(`${DB_PREFIX}weather_city`);
      }
    }),
  ]);
}

// ───────────────────────── 할 일 (todos) ─────────────────────────

type TodoRow = Tables<'todos'>;

export function sortLocalTodos(items: TodoRow[]): TodoRow[] {
  return [...items].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.due_date !== b.due_date) {
      if (a.due_date === null) return 1;
      if (b.due_date === null) return -1;
      return cmpAsc(a.due_date, b.due_date);
    }
    return cmpDesc(a.created_at, b.created_at);
  });
}

export async function localListTodos(): Promise<TodoRow[]> {
  const rows = await readTable<TodoRow>('todos');
  return sortLocalTodos(rows);
}

export async function localSaveTodo(
  id: string | undefined,
  values: {
    title: string;
    notes: string | null;
    due_date: string | null;
    start_date: string | null;
    priority: number;
    repeat: string | null;
    repeat_start: string | null;
    tag_id: string | null;
  },
): Promise<void> {
  await withTableLock('todos', async () => {
    const rows = await readTable<TodoRow>('todos');
    if (id) {
      const next = rows.map((row) => (row.id === id ? { ...row, ...values } : row));
      await writeTable('todos', next);
      return;
    }
    const created: TodoRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      title: values.title,
      notes: values.notes,
      due_date: values.due_date,
      start_date: values.start_date,
      priority: values.priority,
      done: false,
      done_at: null,
      created_at: new Date().toISOString(),
      repeat: values.repeat,
      repeat_start: values.repeat_start,
      previous_id: null,
      tag_id: values.tag_id,
    };
    await writeTable('todos', [created, ...rows]);
  });
}

export async function localUpdateTodoDone(
  id: string,
  done: boolean,
  doneAt: string | null,
): Promise<void> {
  await withTableLock('todos', async () => {
    const rows = await readTable<TodoRow>('todos');
    const next = rows.map((row) => (row.id === id ? { ...row, done, done_at: doneAt } : row));
    await writeTable('todos', next);
  });
}

export async function localFindPendingNextTodo(previousId: string): Promise<TodoRow | null> {
  const rows = await readTable<TodoRow>('todos');
  return rows.find((row) => row.previous_id === previousId && !row.done) ?? null;
}

export async function localInsertRepeatedTodo(values: {
  title: string;
  notes: string | null;
  priority: number;
  due_date: string | null;
  start_date: string | null;
  repeat: string | null;
  repeat_start: string | null;
  previous_id: string;
  tag_id: string | null;
}): Promise<TodoRow> {
  return withTableLock('todos', async () => {
    const rows = await readTable<TodoRow>('todos');
    const created: TodoRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      title: values.title,
      notes: values.notes,
      due_date: values.due_date,
      start_date: values.start_date,
      priority: values.priority,
      done: false,
      done_at: null,
      created_at: new Date().toISOString(),
      repeat: values.repeat,
      repeat_start: values.repeat_start,
      previous_id: values.previous_id,
      tag_id: values.tag_id,
    };
    await writeTable('todos', [created, ...rows]);
    return created;
  });
}

export async function localDeletePendingNextTodos(previousId: string): Promise<string[]> {
  return withTableLock('todos', async () => {
    const rows = await readTable<TodoRow>('todos');
    const removedIds: string[] = [];
    const kept = rows.filter((row) => {
      if (row.previous_id === previousId && !row.done) {
        removedIds.push(row.id);
        return false;
      }
      return true;
    });
    if (removedIds.length > 0) {
      await writeTable('todos', kept);
    }
    return removedIds;
  });
}

export async function localDeleteTodo(id: string): Promise<void> {
  await withTableLock('todos', async () => {
    const rows = await readTable<TodoRow>('todos');
    await writeTable('todos', rows.filter((row) => row.id !== id));
  });
}

export async function localDeleteTodos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const target = new Set(ids);
  await withTableLock('todos', async () => {
    const rows = await readTable<TodoRow>('todos');
    await writeTable('todos', rows.filter((row) => !target.has(row.id)));
  });
}

// ───────────────────────── 일정 (events) ─────────────────────────

type EventRow = Tables<'events'>;

export async function localListEvents(start: string, end: string): Promise<EventRow[]> {
  const rows = await readTable<EventRow>('events');
  return rows.filter((row) => {
    if (row.event_date > end) return false;
    if (row.event_date >= start) return true;
    return row.repeat !== null && (row.repeat_until === null || row.repeat_until >= start);
  });
}

export async function localSaveEvent(
  id: string | undefined,
  values: {
    title: string;
    event_date: string;
    start_time: string | null;
    end_time: string | null;
    memo: string | null;
    repeat: string | null;
    repeat_until: string | null;
    tag_id: string | null;
    color: string | null;
  },
): Promise<void> {
  await withTableLock('events', async () => {
    const rows = await readTable<EventRow>('events');
    if (id) {
      const next = rows.map((row) => (row.id === id ? { ...row, ...values } : row));
      await writeTable('events', next);
      return;
    }
    const created: EventRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      title: values.title,
      event_date: values.event_date,
      start_time: values.start_time,
      end_time: values.end_time,
      memo: values.memo,
      created_at: new Date().toISOString(),
      repeat: values.repeat,
      repeat_until: values.repeat_until,
      tag_id: values.tag_id,
      color: values.color,
      excluded_dates: [],
      google_event_id: null,
      google_calendar_id: null,
      google_readonly: false,
      google_dirty: false,
      local_version: 1,
      google_original: null,
    };
    await writeTable('events', [...rows, created]);
  });
}

export async function localDeleteEvent(id: string): Promise<void> {
  await withTableLock('events', async () => {
    const rows = await readTable<EventRow>('events');
    await writeTable('events', rows.filter((row) => row.id !== id));
  });
}

export async function localDeleteEvents(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const target = new Set(ids);
  await withTableLock('events', async () => {
    const rows = await readTable<EventRow>('events');
    await writeTable('events', rows.filter((row) => !target.has(row.id)));
  });
}

export async function localEndEventRepeat(id: string, until: string): Promise<void> {
  await withTableLock('events', async () => {
    const rows = await readTable<EventRow>('events');
    const next = rows.map((row) => (row.id === id ? { ...row, repeat_until: until } : row));
    await writeTable('events', next);
  });
}

// ───────────────────────── 습관 (habits, habit_logs) ─────────────────────────

type HabitRow = Tables<'habits'>;
type HabitLogRow = Tables<'habit_logs'>;

export async function localListHabits(): Promise<HabitRow[]> {
  const rows = await readTable<HabitRow>('habits');
  return rows
    .filter((row) => !row.archived)
    .sort((a, b) => cmpAsc(a.created_at, b.created_at));
}

export async function localSaveHabit(id: string | undefined, name: string): Promise<void> {
  await withTableLock('habits', async () => {
    const rows = await readTable<HabitRow>('habits');
    if (id) {
      await writeTable(
        'habits',
        rows.map((row) => (row.id === id ? { ...row, name } : row)),
      );
      return;
    }
    const created: HabitRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      name,
      archived: false,
      created_at: new Date().toISOString(),
    };
    await writeTable('habits', [...rows, created]);
  });
}

export async function localDeleteHabit(id: string): Promise<void> {
  await withTableLock('habits', async () => {
    const rows = await readTable<HabitRow>('habits');
    await writeTable('habits', rows.filter((row) => row.id !== id));
  });
  await withTableLock('habit_logs', async () => {
    const logs = await readTable<HabitLogRow>('habit_logs');
    await writeTable('habit_logs', logs.filter((log) => log.habit_id !== id));
  });
}

export async function localDeleteHabits(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const target = new Set(ids);
  await withTableLock('habits', async () => {
    const rows = await readTable<HabitRow>('habits');
    await writeTable('habits', rows.filter((row) => !target.has(row.id)));
  });
  await withTableLock('habit_logs', async () => {
    const logs = await readTable<HabitLogRow>('habit_logs');
    await writeTable('habit_logs', logs.filter((log) => !target.has(log.habit_id)));
  });
}

export async function localListHabitLogs(
  sinceDate: string,
): Promise<Pick<HabitLogRow, 'habit_id' | 'log_date'>[]> {
  const logs = await readTable<HabitLogRow>('habit_logs');
  return logs
    .filter((log) => log.log_date >= sinceDate)
    .map(({ habit_id, log_date }) => ({ habit_id, log_date }));
}

export async function localSetHabitLogDone(
  habitId: string,
  logDate: string,
  done: boolean,
): Promise<void> {
  await withTableLock('habit_logs', async () => {
    const logs = await readTable<HabitLogRow>('habit_logs');
    if (done) {
      const exists = logs.some((log) => log.habit_id === habitId && log.log_date === logDate);
      if (exists) return;
      const created: HabitLogRow = {
        id: generateId(),
        user_id: DEV_USER_ID,
        habit_id: habitId,
        log_date: logDate,
        created_at: new Date().toISOString(),
      };
      await writeTable('habit_logs', [...logs, created]);
    } else {
      await writeTable(
        'habit_logs',
        logs.filter((log) => !(log.habit_id === habitId && log.log_date === logDate)),
      );
    }
  });
}

// ───────────────────────── 하루 루틴 (routines) ─────────────────────────
// 로그인 없이 써 보는 "개발 모드"에서 루틴을 휴대폰 안에 저장한다.

type RoutineRow = Tables<'routines'>;
type RoutineLogRow = Tables<'routine_logs'>;
export type LocalRoutineValues = Pick<
  RoutineRow,
  'title' | 'time_of_day' | 'weekdays' | 'kind' | 'notify'
>;

export async function localListRoutines(): Promise<RoutineRow[]> {
  return readTable<RoutineRow>('routines');
}

export async function localSaveRoutines(
  items: { id?: string; values: LocalRoutineValues }[],
): Promise<void> {
  await withTableLock('routines', async () => {
    let rows = await readTable<RoutineRow>('routines');
    for (const { id, values } of items) {
      if (id) {
        rows = rows.map((row) => (row.id === id ? { ...row, ...values } : row));
      } else {
        rows = [
          ...rows,
          {
            ...values,
            id: generateId(),
            user_id: DEV_USER_ID,
            created_at: new Date().toISOString(),
          },
        ];
      }
    }
    await writeTable('routines', rows);
  });
}

export async function localDeleteRoutine(id: string): Promise<void> {
  await withTableLock('routines', async () => {
    const rows = await readTable<RoutineRow>('routines');
    await writeTable('routines', rows.filter((row) => row.id !== id));
  });
  await withTableLock('routine_logs', async () => {
    const logs = await readTable<RoutineLogRow>('routine_logs');
    await writeTable('routine_logs', logs.filter((log) => log.routine_id !== id));
  });
}

export async function localListRoutineLogs(
  sinceDate: string,
): Promise<Pick<RoutineLogRow, 'routine_id' | 'log_date'>[]> {
  const logs = await readTable<RoutineLogRow>('routine_logs');
  return logs
    .filter((log) => log.log_date >= sinceDate)
    .map(({ routine_id, log_date }) => ({ routine_id, log_date }));
}

export async function localSetRoutineLogDone(
  routineId: string,
  logDate: string,
  done: boolean,
): Promise<void> {
  await withTableLock('routine_logs', async () => {
    const logs = await readTable<RoutineLogRow>('routine_logs');
    const rest = logs.filter((log) => !(log.routine_id === routineId && log.log_date === logDate));
    if (!done) {
      await writeTable('routine_logs', rest);
      return;
    }
    await writeTable('routine_logs', [
      ...rest,
      {
        id: generateId(),
        user_id: DEV_USER_ID,
        routine_id: routineId,
        log_date: logDate,
        created_at: new Date().toISOString(),
      },
    ]);
  });
}

// ───────────────────────── 성적 (grade_courses, grade_settings) ─────────────────────────

type GradeCourseRow = Tables<'grade_courses'>;
type GradeSettingsRow = Tables<'grade_settings'>;

export async function localListGradeCourses(): Promise<GradeCourseRow[]> {
  const rows = await readTable<GradeCourseRow>('grade_courses');
  return [...rows].sort((a, b) => cmpAsc(a.created_at, b.created_at));
}

/** 과목 여러 개를 한 번에 추가한다. */
export async function localAddGradeCourses(
  list: Omit<GradeCourseRow, 'id' | 'user_id'>[],
): Promise<void> {
  await withTableLock('grade_courses', async () => {
    const rows = await readTable<GradeCourseRow>('grade_courses');
    const created = list.map((values) => ({ ...values, id: generateId(), user_id: DEV_USER_ID }));
    await writeTable('grade_courses', [...rows, ...created]);
  });
}

export async function localUpdateGradeCourse(
  id: string,
  values: Omit<GradeCourseRow, 'id' | 'user_id' | 'created_at'>,
): Promise<void> {
  await withTableLock('grade_courses', async () => {
    const rows = await readTable<GradeCourseRow>('grade_courses');
    await writeTable(
      'grade_courses',
      rows.map((row) => (row.id === id ? { ...row, ...values } : row)),
    );
  });
}

export async function localDeleteGradeCourse(id: string): Promise<void> {
  await withTableLock('grade_courses', async () => {
    const rows = await readTable<GradeCourseRow>('grade_courses');
    await writeTable('grade_courses', rows.filter((row) => row.id !== id));
  });
}

export async function localGetGradeSettings(): Promise<GradeSettingsRow | null> {
  const rows = await readTable<GradeSettingsRow>('grade_settings');
  return rows[0] ?? null;
}

export async function localSaveGradeSettings(
  patch: Partial<Pick<GradeSettingsRow, 'level' | 'gpa_scale'>>,
): Promise<void> {
  await withTableLock('grade_settings', async () => {
    const existing = (await readTable<GradeSettingsRow>('grade_settings'))[0];
    const next: GradeSettingsRow = {
      level: existing?.level ?? null,
      gpa_scale: existing?.gpa_scale ?? '4.5',
      ...patch,
      user_id: DEV_USER_ID,
      updated_at: new Date().toISOString(),
    };
    await writeTable('grade_settings', [next]);
  });
}

// ───────────────────────── 메모 (notes) ─────────────────────────

type NoteRow = Tables<'notes'>;

export async function localListNotes(): Promise<NoteRow[]> {
  const rows = await readTable<NoteRow>('notes');
  return rows
    .map((row) => ({ ...row, subject_id: row.subject_id ?? null }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return cmpDesc(a.updated_at, b.updated_at);
    });
}

export async function localGetNote(id: string): Promise<NoteRow | null> {
  const rows = await readTable<NoteRow>('notes');
  const found = rows.find((row) => row.id === id) ?? null;
  return found ? { ...found, subject_id: found.subject_id ?? null } : null;
}

export async function localSaveNote(
  id: string | null,
  draft: { title: string; body: string; pinned: boolean; subject_id: string | null },
): Promise<NoteRow | null> {
  return withTableLock('notes', async () => {
    const rows = await readTable<NoteRow>('notes');
    const now = new Date().toISOString();
    if (id) {
      let updated: NoteRow | null = null;
      const next = rows.map((row) => {
        if (row.id !== id) return row;
        updated = { ...row, ...draft, updated_at: now };
        return updated;
      });
      if (!updated) return null;
      await writeTable('notes', next);
      return updated;
    }
    const created: NoteRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      title: draft.title,
      body: draft.body,
      pinned: draft.pinned,
      subject_id: draft.subject_id,
      created_at: now,
      updated_at: now,
    };
    await writeTable('notes', [created, ...rows]);
    return created;
  });
}

export async function localDeleteNote(id: string): Promise<void> {
  await withTableLock('notes', async () => {
    const rows = await readTable<NoteRow>('notes');
    await writeTable('notes', rows.filter((row) => row.id !== id));
  });
}

export async function localDeleteNotes(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const target = new Set(ids);
  await withTableLock('notes', async () => {
    const rows = await readTable<NoteRow>('notes');
    await writeTable('notes', rows.filter((row) => !target.has(row.id)));
  });
}

// ───────────────────────── 태그 (tags) ─────────────────────────

type TagRow = Tables<'tags'>;

export async function localListTags(): Promise<TagRow[]> {
  const rows = await readTable<TagRow>('tags');
  return [...rows].sort((a, b) => cmpAsc(a.created_at, b.created_at));
}

export async function localSaveTag(
  id: string | undefined,
  name: string,
  color: string,
): Promise<TagRow> {
  return withTableLock('tags', async () => {
    const rows = await readTable<TagRow>('tags');
    if (id) {
      let updated: TagRow | null = null;
      const next = rows.map((row) => {
        if (row.id !== id) return row;
        updated = { ...row, name, color };
        return updated;
      });
      if (!updated) throw new Error('태그를 찾지 못했습니다.');
      await writeTable('tags', next);
      return updated;
    }
    const created: TagRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      name,
      color,
      created_at: new Date().toISOString(),
    };
    await writeTable('tags', [...rows, created]);
    return created;
  });
}

export async function localDeleteTag(id: string): Promise<void> {
  await withTableLock('tags', async () => {
    const rows = await readTable<TagRow>('tags');
    await writeTable('tags', rows.filter((row) => row.id !== id));
  });
  await withTableLock('todos', async () => {
    const todos = await readTable<TodoRow>('todos');
    if (todos.some((t) => t.tag_id === id)) {
      await writeTable(
        'todos',
        todos.map((t) => (t.tag_id === id ? { ...t, tag_id: null } : t)),
      );
    }
  });
  await withTableLock('events', async () => {
    const events = await readTable<EventRow>('events');
    if (events.some((e) => e.tag_id === id)) {
      await writeTable(
        'events',
        events.map((e) => (e.tag_id === id ? { ...e, tag_id: null } : e)),
      );
    }
  });
}

// ───────────────────────── 날씨 지역 (weather_city) ─────────────────────────

export async function localGetWeatherCity(): Promise<City | null> {
  if (weatherCityCache !== undefined) return weatherCityCache;
  const raw = await AsyncStorage.getItem(`${DB_PREFIX}weather_city`);
  if (!raw) {
    weatherCityCache = null;
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<City>;
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number'
    ) {
      weatherCityCache = parsed as City;
      return weatherCityCache;
    }
    weatherCityCache = null;
    return null;
  } catch {
    weatherCityCache = null;
    return null;
  }
}

export async function localSaveWeatherCity(city: City): Promise<void> {
  weatherCityCache = city;
  await AsyncStorage.setItem(`${DB_PREFIX}weather_city`, JSON.stringify(city));
}

// ───────────────────────── 공부 (study) ─────────────────────────

type StudyProfileRow = Tables<'study_profiles'>;
type StudySubjectRow = Tables<'study_subjects'>;
type StudySessionRow = Tables<'study_sessions'>;

export async function localGetStudyProfile(): Promise<StudyProfileRow | null> {
  const rows = await readTable<StudyProfileRow>('study_profiles');
  return rows[0] ?? null;
}

export async function localSaveStudyProfile(values: {
  nickname: string;
  status_message: string;
  daily_goal_minutes: number;
  public_ranking: boolean;
}): Promise<void> {
  await withTableLock('study_profiles', async () => {
    const existing = (await readTable<StudyProfileRow>('study_profiles'))[0];
    const now = new Date().toISOString();
    const next: StudyProfileRow = {
      user_id: DEV_USER_ID,
      nickname: values.nickname,
      status_message: values.status_message,
      daily_goal_minutes: values.daily_goal_minutes,
      public_ranking: values.public_ranking,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    await writeTable('study_profiles', [next]);
  });
}

export async function localListStudySubjects(): Promise<StudySubjectRow[]> {
  const rows = await readTable<StudySubjectRow>('study_subjects');
  return [...rows].sort((a, b) => a.sort - b.sort || cmpAsc(a.created_at, b.created_at));
}

export async function localSaveStudySubject(
  id: string | undefined,
  values: { name: string; color: string },
): Promise<void> {
  await withTableLock('study_subjects', async () => {
    const rows = await readTable<StudySubjectRow>('study_subjects');
    if (id) {
      await writeTable(
        'study_subjects',
        rows.map((row) => (row.id === id ? { ...row, ...values } : row)),
      );
      return;
    }
    const created: StudySubjectRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      name: values.name,
      color: values.color,
      sort: rows.length,
      created_at: new Date().toISOString(),
    };
    await writeTable('study_subjects', [...rows, created]);
  });
}

export async function localAddStudySubjects(
  list: { name: string; color: string }[],
): Promise<void> {
  await withTableLock('study_subjects', async () => {
    const rows = await readTable<StudySubjectRow>('study_subjects');
    const now = new Date().toISOString();
    const created: StudySubjectRow[] = list.map((values, index) => ({
      id: generateId(),
      user_id: DEV_USER_ID,
      name: values.name,
      color: values.color,
      sort: rows.length + index,
      created_at: now,
    }));
    await writeTable('study_subjects', [...rows, ...created]);
  });
}

export async function localDeleteStudySubject(id: string): Promise<void> {
  await withTableLock('study_subjects', async () => {
    const rows = await readTable<StudySubjectRow>('study_subjects');
    await writeTable('study_subjects', rows.filter((row) => row.id !== id));
  });
  await withTableLock('study_sessions', async () => {
    const sessions = await readTable<StudySessionRow>('study_sessions');
    if (sessions.some((s) => s.subject_id === id)) {
      await writeTable(
        'study_sessions',
        sessions.map((s) => (s.subject_id === id ? { ...s, subject_id: null } : s)),
      );
    }
  });
  await withTableLock('notes', async () => {
    const notes = await readTable<NoteRow>('notes');
    if (notes.some((n) => n.subject_id === id)) {
      await writeTable(
        'notes',
        notes.map((n) => (n.subject_id === id ? { ...n, subject_id: null } : n)),
      );
    }
  });
  await withTableLock('exams', async () => {
    const exams = await readTable<ExamRow>('exams');
    if (exams.some((e) => e.subject_id === id)) {
      await writeTable(
        'exams',
        exams.map((e) => (e.subject_id === id ? { ...e, subject_id: null } : e)),
      );
    }
  });
}

export async function localListStudySessions(
  from: string,
  to: string,
): Promise<StudySessionRow[]> {
  const rows = await readTable<StudySessionRow>('study_sessions');
  return rows
    .filter((row) => row.study_date >= from && row.study_date <= to)
    .sort((a, b) => cmpAsc(a.started_at, b.started_at));
}

export async function localAddStudySession(values: {
  subject_id: string | null;
  study_date: string;
  started_at: string;
  ended_at: string;
  seconds: number;
}): Promise<void> {
  await withTableLock('study_sessions', async () => {
    const rows = await readTable<StudySessionRow>('study_sessions');
    const created: StudySessionRow = {
      id: generateId(),
      user_id: DEV_USER_ID,
      subject_id: values.subject_id,
      study_date: values.study_date,
      started_at: values.started_at,
      ended_at: values.ended_at,
      seconds: values.seconds,
      created_at: new Date().toISOString(),
    };
    await writeTable('study_sessions', [...rows, created]);
  });
}

export async function localDeleteStudySession(id: string): Promise<void> {
  await withTableLock('study_sessions', async () => {
    const rows = await readTable<StudySessionRow>('study_sessions');
    await writeTable('study_sessions', rows.filter((row) => row.id !== id));
  });
}

// ───────────────────────── 시험·과제 (exams) ─────────────────────────

type ExamRow = Tables<'exams'>;
export type LocalExamValues = Omit<ExamRow, 'id' | 'user_id' | 'created_at'>;

export async function localListExams(): Promise<ExamRow[]> {
  const rows = await readTable<ExamRow>('exams');
  return [...rows].sort((a, b) => cmpAsc(a.due_date, b.due_date));
}

export async function localSaveExam(
  vars:
    | { id?: undefined; values: LocalExamValues }
    | { id: string; values: Partial<LocalExamValues> },
): Promise<void> {
  await withTableLock('exams', async () => {
    const rows = await readTable<ExamRow>('exams');
    if (vars.id !== undefined) {
      await writeTable(
        'exams',
        rows.map((row) => (row.id === vars.id ? { ...row, ...vars.values } : row)),
      );
      return;
    }
    const created: ExamRow = {
      ...vars.values,
      id: generateId(),
      user_id: DEV_USER_ID,
      created_at: new Date().toISOString(),
    };
    await writeTable('exams', [...rows, created]);
  });
}

export async function localDeleteExam(id: string): Promise<void> {
  await withTableLock('exams', async () => {
    const rows = await readTable<ExamRow>('exams');
    await writeTable('exams', rows.filter((row) => row.id !== id));
  });
}

// ───────────────────────── 운동 기록 (workouts, body_profiles) ─────────────────────────

type WorkoutRow = Tables<'workouts'>;
type BodyProfileRow = Tables<'body_profiles'>;
/** 헬스나 러닝 기록에만 있는 칸. 다른 운동을 저장할 때는 적지 않아도 된다. */
type GymColumn = 'exercises' | 'started_at' | 'ended_at' | 'routine_id' | 'run';
export type LocalWorkoutValues = Omit<WorkoutRow, 'id' | 'user_id' | 'created_at' | GymColumn> &
  Partial<Pick<WorkoutRow, GymColumn>>;
export type LocalBodyProfileValues = Omit<
  BodyProfileRow,
  'user_id' | 'created_at' | 'updated_at'
>;

export async function localListWorkouts(from: string, to: string): Promise<WorkoutRow[]> {
  const rows = await readTable<WorkoutRow>('workouts');
  return rows
    .filter((row) => row.workout_date >= from && row.workout_date <= to)
    .sort((a, b) => cmpAsc(a.created_at, b.created_at));
}

/** 운동 기록을 저장한다. 그 id 의 기록이 이미 있으면 고치고, 없으면 새로 만든다. */
export async function localSaveWorkout(
  id: string | undefined,
  values: LocalWorkoutValues,
): Promise<void> {
  await withTableLock('workouts', async () => {
    const rows = await readTable<WorkoutRow>('workouts');
    if (id && rows.some((row) => row.id === id)) {
      await writeTable(
        'workouts',
        rows.map((row) => (row.id === id ? { ...row, ...values } : row)),
      );
      return;
    }
    const created: WorkoutRow = {
      exercises: null,
      started_at: null,
      ended_at: null,
      routine_id: null,
      run: null,
      ...values,
      id: id ?? generateId(),
      user_id: DEV_USER_ID,
      created_at: new Date().toISOString(),
    };
    await writeTable('workouts', [...rows, created]);
  });
}

export async function localDeleteWorkout(id: string): Promise<void> {
  await withTableLock('workouts', async () => {
    const rows = await readTable<WorkoutRow>('workouts');
    await writeTable('workouts', rows.filter((row) => row.id !== id));
  });
}

export async function localGetBodyProfile(): Promise<BodyProfileRow | null> {
  const rows = await readTable<BodyProfileRow>('body_profiles');
  return rows[0] ?? null;
}

export async function localSaveBodyProfile(values: LocalBodyProfileValues): Promise<void> {
  await withTableLock('body_profiles', async () => {
    const existing = (await readTable<BodyProfileRow>('body_profiles'))[0];
    const now = new Date().toISOString();
    const next: BodyProfileRow = {
      ...values,
      user_id: DEV_USER_ID,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    await writeTable('body_profiles', [next]);
  });
}

export async function localDeleteBodyProfile(): Promise<void> {
  await withTableLock('body_profiles', () => writeTable('body_profiles', []));
}

// ───────────────────────── 헬스 (gym_routines, gym_exercises, gym_settings, body_logs) ─────────────────────────

type GymRoutineRow = Tables<'gym_routines'>;
type GymCustomExerciseRow = Tables<'gym_exercises'>;
type GymSettingsRow = Tables<'gym_settings'>;
type BodyLogRow = Tables<'body_logs'>;
export type LocalGymRoutineValues = Omit<
  GymRoutineRow,
  'id' | 'user_id' | 'created_at' | 'updated_at'
>;
export type LocalGymExerciseValues = Omit<GymCustomExerciseRow, 'id' | 'user_id' | 'created_at'>;
export type LocalBodyLogValues = Pick<
  BodyLogRow,
  'log_date' | 'weight_kg' | 'fat_percent' | 'muscle_kg'
>;

export async function localListGymRoutines(): Promise<GymRoutineRow[]> {
  const rows = await readTable<GymRoutineRow>('gym_routines');
  return [...rows].sort((a, b) => a.sort - b.sort || cmpAsc(a.created_at, b.created_at));
}

/** 루틴을 저장한다. 그 id 의 루틴이 이미 있으면 적은 칸만 고치고, 없으면 새로 만든다. */
export async function localSaveGymRoutine(
  id: string,
  values: Partial<LocalGymRoutineValues>,
): Promise<void> {
  await withTableLock('gym_routines', async () => {
    const rows = await readTable<GymRoutineRow>('gym_routines');
    const now = new Date().toISOString();
    if (rows.some((row) => row.id === id)) {
      await writeTable(
        'gym_routines',
        rows.map((row) => (row.id === id ? { ...row, ...values, updated_at: now } : row)),
      );
      return;
    }
    const created: GymRoutineRow = {
      name: '새 루틴',
      folder: null,
      weekdays: [],
      exercises: [],
      memo: null,
      sort: 0,
      ...values,
      id,
      user_id: DEV_USER_ID,
      created_at: now,
      updated_at: now,
    };
    await writeTable('gym_routines', [...rows, created]);
  });
}

export async function localDeleteGymRoutine(id: string): Promise<void> {
  await withTableLock('gym_routines', async () => {
    const rows = await readTable<GymRoutineRow>('gym_routines');
    await writeTable('gym_routines', rows.filter((row) => row.id !== id));
  });
  // 서버와 똑같이, 운동 기록은 남기고 루틴과의 연결만 끊는다.
  await withTableLock('workouts', async () => {
    const rows = await readTable<WorkoutRow>('workouts');
    if (!rows.some((row) => row.routine_id === id)) return;
    await writeTable(
      'workouts',
      rows.map((row) => (row.routine_id === id ? { ...row, routine_id: null } : row)),
    );
  });
}

export async function localListGymExercises(): Promise<GymCustomExerciseRow[]> {
  const rows = await readTable<GymCustomExerciseRow>('gym_exercises');
  return [...rows].sort((a, b) => cmpAsc(a.created_at, b.created_at));
}

export async function localSaveGymExercise(
  id: string,
  values: LocalGymExerciseValues,
): Promise<void> {
  await withTableLock('gym_exercises', async () => {
    const rows = await readTable<GymCustomExerciseRow>('gym_exercises');
    if (rows.some((row) => row.id === id)) {
      await writeTable(
        'gym_exercises',
        rows.map((row) => (row.id === id ? { ...row, ...values } : row)),
      );
      return;
    }
    const created: GymCustomExerciseRow = {
      ...values,
      id,
      user_id: DEV_USER_ID,
      created_at: new Date().toISOString(),
    };
    await writeTable('gym_exercises', [...rows, created]);
  });
}

export async function localDeleteGymExercise(id: string): Promise<void> {
  await withTableLock('gym_exercises', async () => {
    const rows = await readTable<GymCustomExerciseRow>('gym_exercises');
    await writeTable('gym_exercises', rows.filter((row) => row.id !== id));
  });
}

export async function localGetGymSettings(): Promise<GymSettingsRow | null> {
  const rows = await readTable<GymSettingsRow>('gym_settings');
  return rows[0] ?? null;
}

export async function localSaveGymSettings(prefs: GymSettingsRow['prefs']): Promise<void> {
  await withTableLock('gym_settings', () =>
    writeTable<GymSettingsRow>('gym_settings', [
      { user_id: DEV_USER_ID, prefs, updated_at: new Date().toISOString() },
    ]),
  );
}

export async function localListBodyLogs(): Promise<BodyLogRow[]> {
  const rows = await readTable<BodyLogRow>('body_logs');
  return [...rows].sort((a, b) => cmpAsc(a.log_date, b.log_date));
}

/** 몸 기록은 하루에 한 줄이다. 그날 기록이 있으면 고치고, 없으면 새로 만든다. */
export async function localSaveBodyLog(values: LocalBodyLogValues): Promise<void> {
  await withTableLock('body_logs', async () => {
    const rows = await readTable<BodyLogRow>('body_logs');
    const existing = rows.find((row) => row.log_date === values.log_date);
    const now = new Date().toISOString();
    const next: BodyLogRow = {
      ...values,
      id: existing?.id ?? generateId(),
      user_id: DEV_USER_ID,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    await writeTable('body_logs', [...rows.filter((row) => row !== existing), next]);
  });
}

export async function localDeleteBodyLog(id: string): Promise<void> {
  await withTableLock('body_logs', async () => {
    const rows = await readTable<BodyLogRow>('body_logs');
    await writeTable('body_logs', rows.filter((row) => row.id !== id));
  });
}
