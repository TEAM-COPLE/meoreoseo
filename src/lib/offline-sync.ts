import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Database } from './database.types';
import {
  clearLocalDb,
  clearLocalTables,
  DEV_USER_ID,
  readLocalSnapshot,
  replaceLocalSnapshot,
  type LocalDbSnapshot,
  type LocalTableName,
} from './local-db';
import { reportError } from './error-report';
import {
  copyRelayCoursesToOffline,
  hasOfflineRelayCourses,
  moveOfflineRelayCoursesTo,
} from './study-relay';
import { hasSupabaseConfig, supabase } from './supabase';
import { copyTimetableToOffline, hasOfflineTimetable, moveOfflineTimetableTo } from './timetable';
import type { City } from './weather';

const TODAY_LAYOUT_PREFIX = 'meoreoseo:today-layout:';
const CHUNK_SIZE = 200;

function chunked<T>(list: readonly T[], size = CHUNK_SIZE): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < list.length; i += size) {
    result.push(list.slice(i, i + size));
  }
  return result;
}

function snapshotHasData(s: LocalDbSnapshot): boolean {
  return (
    s.tags.length > 0 ||
    s.todos.length > 0 ||
    s.events.length > 0 ||
    s.habits.length > 0 ||
    s.habitLogs.length > 0 ||
    s.routines.length > 0 ||
    s.routineLogs.length > 0 ||
    s.gradeCourses.length > 0 ||
    s.gradeSettings !== null ||
    s.notes.length > 0 ||
    s.weatherCity !== null ||
    s.studyProfile !== null ||
    s.studySubjects.length > 0 ||
    s.studySessions.length > 0 ||
    s.exams.length > 0 ||
    s.workouts.length > 0 ||
    s.bodyProfile !== null ||
    s.gymRoutines.length > 0 ||
    s.gymExercises.length > 0 ||
    s.gymSettings !== null ||
    s.bodyLogs.length > 0
  );
}

/** 기기 내 오프라인 저장소에 옮길 데이터가 있는지 확인한다. */
export async function hasOfflineData(): Promise<boolean> {
  const [snapshot, timetable, relay] = await Promise.all([
    readLocalSnapshot(),
    hasOfflineTimetable(),
    hasOfflineRelayCourses(),
  ]);
  return snapshotHasData(snapshot) || timetable || relay;
}

/**
 * 시간표와 릴레이 코스를 로그인한 계정의 기기 저장소로 옮긴다.
 * 이 둘은 기기에 먼저 저장한 뒤 화면을 열 때 서버와 맞추므로(device-sync.ts), 여기서 바로 올리지 않는다.
 */
async function moveDeviceFirstData(userId: string): Promise<boolean> {
  const results = await Promise.allSettled([
    moveOfflineTimetableTo(userId),
    moveOfflineRelayCoursesTo(userId),
  ]);
  for (const result of results) {
    // 옮기지 못한 것은 오프라인 저장소에 그대로 남아 있어 다음 로그인 때 다시 옮긴다.
    if (result.status === 'rejected') reportError('timetable', result.reason);
  }
  return results.some((result) => result.status === 'fulfilled' && result.value);
}

/**
 * 오프라인 모드에서 기기에 저장한 로컬 데이터를 로그인한 계정의 Supabase DB 로 옮긴다.
 * - 각 행의 UUID 를 유지해 upsert 하므로, 클라우드 ↔ 오프라인을 오가도 중복이 생기지 않는다.
 * - 외래 키 순서(tags → todos/events, habits → habit_logs, routines → routine_logs, study_subjects → study_sessions,
 *   gym_routines → workouts)를 지킨다.
 * - 모든 테이블이 성공적으로 올라가면 기기 내 오프라인 저장소를 비운다.
 */
export async function migrateOfflineDataToCloud(
  userId: string,
): Promise<{ migrated: boolean; failedTables: string[] }> {
  if (!hasSupabaseConfig) return { migrated: false, failedTables: [] };

  const moved = await moveDeviceFirstData(userId);
  const snapshot = await readLocalSnapshot();
  if (!snapshotHasData(snapshot)) {
    return { migrated: moved, failedTables: [] };
  }

  const failedTables: string[] = [];
  const succeededTables: LocalTableName[] = [];

  // 1. 태그 (todos, events 의 tag_id 가 참조)
  if (snapshot.tags.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['tags']['Insert'][] = snapshot.tags.map((t) => ({
      id: t.id,
      user_id: userId,
      name: t.name,
      color: t.color,
      created_at: t.created_at,
    }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('tags').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('tags');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('tags');
  }

  // 2. 할 일 (previous_id 자기 참조를 위해 created_at 오름차순 정렬)
  if (snapshot.todos.length > 0 && !failedTables.includes('tags')) {
    let ok = true;
    const todoIds = new Set(snapshot.todos.map((t) => t.id));
    const sorted = [...snapshot.todos].sort((a, b) =>
      a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0,
    );
    const rows: Database['public']['Tables']['todos']['Insert'][] = sorted.map((t) => ({
      id: t.id,
      user_id: userId,
      title: t.title,
      notes: t.notes,
      due_date: t.due_date,
      start_date: t.start_date,
      priority: t.priority,
      done: t.done,
      done_at: t.done_at,
      created_at: t.created_at,
      repeat: t.repeat,
      repeat_start: t.repeat_start,
      previous_id: t.previous_id && todoIds.has(t.previous_id) ? t.previous_id : null,
      tag_id: t.tag_id,
    }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('todos').upsert(batch, { onConflict: 'id' });
      if (error) {
        // previous_id 참조 충돌 시 previous_id 를 비우고 한 번 더 시도한다.
        const fallback = batch.map((r) => ({ ...r, previous_id: null }));
        const retry = await supabase.from('todos').upsert(fallback, { onConflict: 'id' });
        if (retry.error) {
          failedTables.push('todos');
          ok = false;
          break;
        }
      }
    }
    if (ok) succeededTables.push('todos');
  }

  // 3. 일정 (구글 읽기 전용 일정은 건너뛰고 사용자 편집 컬럼만 반영; 기존 클라우드 읽기 전용 충돌(42501)도 건너뛴다)
  if (snapshot.events.length > 0 && !failedTables.includes('tags')) {
    let ok = true;
    const editableEvents = snapshot.events.filter((e) => !e.google_readonly);
    const rows: Database['public']['Tables']['events']['Insert'][] = editableEvents.map((e) => ({
      id: e.id,
      user_id: userId,
      title: e.title,
      event_date: e.event_date,
      start_time: e.start_time,
      end_time: e.end_time,
      memo: e.memo,
      created_at: e.created_at,
      repeat: e.repeat,
      repeat_until: e.repeat_until,
      tag_id: e.tag_id,
      color: e.color ?? null,
      excluded_dates: e.excluded_dates,
    }));
    outerEvents: for (const batch of chunked(rows)) {
      const { error } = await supabase.from('events').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const row of batch) {
          const single = await supabase.from('events').upsert(row, { onConflict: 'id' });
          // 클라우드의 google_readonly 일정 충돌(42501)은 덮어쓰지 않고 건너뛴다.
          if (single.error && single.error.code !== '42501') {
            failedTables.push('events');
            ok = false;
            break outerEvents;
          }
        }
      }
    }
    if (ok) succeededTables.push('events');
  }

  // 4. 습관 + 습관 기록
  if (snapshot.habits.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['habits']['Insert'][] = snapshot.habits.map((h) => ({
      id: h.id,
      user_id: userId,
      name: h.name,
      archived: h.archived,
      created_at: h.created_at,
    }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('habits').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('habits');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('habits');
  }
  if (snapshot.habitLogs.length > 0 && !failedTables.includes('habits')) {
    let ok = true;
    const rows: Database['public']['Tables']['habit_logs']['Insert'][] = snapshot.habitLogs.map(
      (l) => ({
        id: l.id,
        user_id: userId,
        habit_id: l.habit_id,
        log_date: l.log_date,
        created_at: l.created_at,
      }),
    );
    for (const batch of chunked(rows)) {
      const { error } = await supabase
        .from('habit_logs')
        .upsert(batch, { onConflict: 'habit_id,log_date', ignoreDuplicates: true });
      if (error) {
        failedTables.push('habit_logs');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('habit_logs');
  }

  // 5. 하루 루틴 + 루틴 기록
  if (snapshot.routines.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['routines']['Insert'][] = snapshot.routines.map(
      (r) => ({
        id: r.id,
        user_id: userId,
        title: r.title,
        time_of_day: r.time_of_day,
        weekdays: r.weekdays,
        kind: r.kind,
        notify: r.notify,
        created_at: r.created_at,
      }),
    );
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('routines').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('routines');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('routines');
  }
  if (snapshot.routineLogs.length > 0 && !failedTables.includes('routines')) {
    let ok = true;
    const rows: Database['public']['Tables']['routine_logs']['Insert'][] =
      snapshot.routineLogs.map((l) => ({
        id: l.id,
        user_id: userId,
        routine_id: l.routine_id,
        log_date: l.log_date,
        created_at: l.created_at,
      }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase
        .from('routine_logs')
        .upsert(batch, { onConflict: 'routine_id,log_date', ignoreDuplicates: true });
      if (error) {
        failedTables.push('routine_logs');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('routine_logs');
  }

  // 5-1. 성적 + 성적 화면 설정 (설정은 더 최근에 고친 쪽을 남긴다)
  if (snapshot.gradeCourses.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['grade_courses']['Insert'][] =
      snapshot.gradeCourses.map((g) => ({ ...g, user_id: userId }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('grade_courses').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('grade_courses');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('grade_courses');
  }
  if (snapshot.gradeSettings) {
    const local = snapshot.gradeSettings;
    const { data: cloud, error: readError } = await supabase
      .from('grade_settings')
      .select('updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (readError) {
      failedTables.push('grade_settings');
    } else if (!cloud || Date.parse(cloud.updated_at) < Date.parse(local.updated_at)) {
      const { error } = await supabase
        .from('grade_settings')
        .upsert({ ...local, user_id: userId }, { onConflict: 'user_id' });
      if (error) failedTables.push('grade_settings');
      else succeededTables.push('grade_settings');
    } else {
      succeededTables.push('grade_settings');
    }
  }

  // 6. 공부 과목 (notes.subject_id, study_sessions.subject_id 보다 먼저 반영)
  if (snapshot.studySubjects.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['study_subjects']['Insert'][] =
      snapshot.studySubjects.map((s) => ({
        id: s.id,
        user_id: userId,
        name: s.name,
        color: s.color,
        sort: s.sort,
        created_at: s.created_at,
      }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('study_subjects').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('study_subjects');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('study_subjects');
  }

  // 7. 메모 (subject_id 연결 보존; 과목 FK 충돌 시 해당 행만 subject_id 를 비우고 재시도)
  if (snapshot.notes.length > 0 && !failedTables.includes('study_subjects')) {
    let ok = true;
    const rows: Database['public']['Tables']['notes']['Insert'][] = snapshot.notes.map((n) => ({
      id: n.id,
      user_id: userId,
      title: n.title,
      body: n.body,
      pinned: n.pinned,
      subject_id: n.subject_id ?? null,
      created_at: n.created_at,
      updated_at: n.updated_at,
    }));
    outerNotes: for (const batch of chunked(rows)) {
      const { error } = await supabase.from('notes').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const row of batch) {
          let single = await supabase.from('notes').upsert(row, { onConflict: 'id' });
          if (single.error?.code === '23503' && row.subject_id) {
            single = await supabase
              .from('notes')
              .upsert({ ...row, subject_id: null }, { onConflict: 'id' });
          }
          if (single.error) {
            failedTables.push('notes');
            ok = false;
            break outerNotes;
          }
        }
      }
    }
    if (ok) succeededTables.push('notes');
  }

  // 7-1. 공부 기록 (시간 겹침 23P01 · 중복 23505 · 13시간 경과 RLS 42501 대응)
  if (snapshot.studySessions.length > 0 && !failedTables.includes('study_subjects')) {
    let ok = true;
    const rows: Database['public']['Tables']['study_sessions']['Insert'][] =
      snapshot.studySessions.map((s) => ({
        id: s.id,
        user_id: userId,
        subject_id: s.subject_id,
        study_date: s.study_date,
        started_at: s.started_at,
        ended_at: s.ended_at,
        seconds: s.seconds,
        created_at: s.created_at,
      }));
    outerSessions: for (const batch of chunked(rows)) {
      const { error } = await supabase
        .from('study_sessions')
        .upsert(batch, { onConflict: 'id', ignoreDuplicates: true });
      if (error) {
        // 기존 클라우드 기록과 겹치거나(23P01) 중복(23505) 또는 13시간 제한을 넘긴 항목(42501)만 건너뛴다.
        for (const row of batch) {
          const single = await supabase
            .from('study_sessions')
            .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
          if (
            single.error &&
            single.error.code !== '23P01' &&
            single.error.code !== '23505' &&
            single.error.code !== '42501'
          ) {
            failedTables.push('study_sessions');
            ok = false;
            break outerSessions;
          }
        }
      }
    }
    if (ok) succeededTables.push('study_sessions');
  }

  // 7-2. 시험·과제 (과목 FK 충돌 시 해당 행만 subject_id 를 비우고 재시도)
  if (snapshot.exams.length > 0 && !failedTables.includes('study_subjects')) {
    let ok = true;
    const rows: Database['public']['Tables']['exams']['Insert'][] = snapshot.exams.map((e) => ({
      ...e,
      user_id: userId,
    }));
    outerExams: for (const batch of chunked(rows)) {
      const { error } = await supabase.from('exams').upsert(batch, { onConflict: 'id' });
      if (error) {
        for (const row of batch) {
          let single = await supabase.from('exams').upsert(row, { onConflict: 'id' });
          if (single.error?.code === '23503' && row.subject_id) {
            single = await supabase
              .from('exams')
              .upsert({ ...row, subject_id: null }, { onConflict: 'id' });
          }
          if (single.error) {
            failedTables.push('exams');
            ok = false;
            break outerExams;
          }
        }
      }
    }
    if (ok) succeededTables.push('exams');
  }

  // 8. 공부 프로필 (클라우드에 이미 프로필이 있으면 유지, 닉네임 중복 시 조용히 건너뜀)
  if (snapshot.studyProfile) {
    const { data: existingProfile } = await supabase
      .from('study_profiles')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (!existingProfile) {
      const p = snapshot.studyProfile;
      const { error } = await supabase.from('study_profiles').insert({
        user_id: userId,
        nickname: p.nickname,
        status_message: p.status_message,
        daily_goal_minutes: p.daily_goal_minutes,
        public_ranking: p.public_ranking,
      });
      if (error && error.code !== '23505') {
        failedTables.push('study_profiles');
      } else {
        succeededTables.push('study_profiles');
      }
    } else {
      succeededTables.push('study_profiles');
    }
  }

  // 9. 날씨 지역 설정 (클라우드에 아직 설정이 없을 때만 로컬 값을 반영)
  if (snapshot.weatherCity) {
    const { data: existingSettings } = await supabase
      .from('user_settings')
      .select('weather_place_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (!existingSettings?.weather_place_id) {
      const c = snapshot.weatherCity;
      const { error } = await supabase.from('user_settings').upsert(
        {
          user_id: userId,
          weather_place_id: c.id,
          weather_name: c.name,
          weather_detail: c.detail,
          weather_latitude: c.latitude,
          weather_longitude: c.longitude,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );
      if (error) {
        failedTables.push('user_settings');
      } else {
        succeededTables.push('weather_city');
      }
    } else {
      succeededTables.push('weather_city');
    }
  }

  // 10. 헬스 루틴 + 직접 만든 종목 + 몸 기록 (루틴은 운동 기록이 가리키므로 먼저 올린다)
  if (snapshot.gymRoutines.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['gym_routines']['Insert'][] =
      snapshot.gymRoutines.map((r) => ({ ...r, user_id: userId }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('gym_routines').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('gym_routines');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('gym_routines');
  }
  if (snapshot.gymExercises.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['gym_exercises']['Insert'][] =
      snapshot.gymExercises.map((e) => ({ ...e, user_id: userId }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('gym_exercises').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('gym_exercises');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('gym_exercises');
  }
  if (snapshot.bodyLogs.length > 0) {
    let ok = true;
    const rows: Database['public']['Tables']['body_logs']['Insert'][] = snapshot.bodyLogs.map(
      (b) => ({ ...b, user_id: userId }),
    );
    for (const batch of chunked(rows)) {
      // 하루에 한 줄이라 같은 날짜의 기록이 서버에 있으면 그 줄을 고친다.
      const { error } = await supabase
        .from('body_logs')
        .upsert(batch, { onConflict: 'user_id,log_date' });
      if (error) {
        failedTables.push('body_logs');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('body_logs');
  }
  // 헬스 설정은 더 최근에 고친 쪽을 남긴다.
  if (snapshot.gymSettings) {
    const local = snapshot.gymSettings;
    const { data: cloud, error: readError } = await supabase
      .from('gym_settings')
      .select('updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (readError) {
      failedTables.push('gym_settings');
    } else if (!cloud || Date.parse(cloud.updated_at) < Date.parse(local.updated_at)) {
      const { error } = await supabase
        .from('gym_settings')
        .upsert({ ...local, user_id: userId }, { onConflict: 'user_id' });
      if (error) failedTables.push('gym_settings');
      else succeededTables.push('gym_settings');
    } else {
      succeededTables.push('gym_settings');
    }
  }

  // 10-1. 운동 기록 + 신체 정보 (신체 정보는 더 최근에 고친 쪽을 남긴다)
  if (snapshot.workouts.length > 0 && !failedTables.includes('gym_routines')) {
    let ok = true;
    const rows: Database['public']['Tables']['workouts']['Insert'][] = snapshot.workouts.map(
      (w) => ({ ...w, user_id: userId }),
    );
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('workouts').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('workouts');
        ok = false;
        break;
      }
    }
    if (ok) succeededTables.push('workouts');
  }
  if (snapshot.bodyProfile) {
    const local = snapshot.bodyProfile;
    const { data: cloud, error: readError } = await supabase
      .from('body_profiles')
      .select('updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (readError) {
      failedTables.push('body_profiles');
    } else if (!cloud || Date.parse(cloud.updated_at) < Date.parse(local.updated_at)) {
      const { error } = await supabase
        .from('body_profiles')
        .upsert({ ...local, user_id: userId }, { onConflict: 'user_id' });
      if (error) failedTables.push('body_profiles');
      else succeededTables.push('body_profiles');
    } else {
      succeededTables.push('body_profiles');
    }
  }

  // 11. 오늘 화면 카드 배치 복사 (클라우드 계정에 아직 배치가 없을 때만)
  try {
    const [localLayout, cloudLayout] = await Promise.all([
      AsyncStorage.getItem(`${TODAY_LAYOUT_PREFIX}${DEV_USER_ID}`),
      AsyncStorage.getItem(`${TODAY_LAYOUT_PREFIX}${userId}`),
    ]);
    if (localLayout && !cloudLayout) {
      await AsyncStorage.setItem(`${TODAY_LAYOUT_PREFIX}${userId}`, localLayout);
    }
  } catch {
    // 무시
  }

  if (failedTables.length === 0) {
    await clearLocalDb();
  } else if (succeededTables.length > 0) {
    // 일부 테이블이 실패해도 성공한 테이블은 즉시 비워, 다음 실행 시 옛 데이터 덮어쓰기 루프를 막는다.
    await clearLocalTables(succeededTables);
  }

  return { migrated: true, failedTables };
}

/**
 * 로그인한 계정의 Supabase DB 데이터를 기기 내 오프라인 저장소로 복사한다.
 * (클라우드 → 오프라인 모드 전환 시 사용)
 */
export async function downloadCloudDataToOffline(userId: string): Promise<void> {
  if (!hasSupabaseConfig) return;

  const [
    tagsRes,
    todosRes,
    eventsRes,
    habitsRes,
    habitLogsRes,
    routinesRes,
    routineLogsRes,
    gradeCoursesRes,
    gradeSettingsRes,
    notesRes,
    settingsRes,
    profileRes,
    subjectsRes,
    sessionsRes,
    examsRes,
    workoutsRes,
    bodyProfileRes,
    gymRoutinesRes,
    gymExercisesRes,
    gymSettingsRes,
    bodyLogsRes,
  ] = await Promise.all([
    supabase.from('tags').select('*').eq('user_id', userId),
    supabase.from('todos').select('*').eq('user_id', userId),
    supabase.from('events').select('*').eq('user_id', userId),
    supabase.from('habits').select('*').eq('user_id', userId),
    supabase.from('habit_logs').select('*').eq('user_id', userId),
    supabase.from('routines').select('*').eq('user_id', userId),
    supabase.from('routine_logs').select('*').eq('user_id', userId),
    supabase.from('grade_courses').select('*').eq('user_id', userId),
    supabase.from('grade_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('notes').select('*').eq('user_id', userId),
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('study_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('study_subjects').select('*').eq('user_id', userId),
    supabase.from('study_sessions').select('*').eq('user_id', userId),
    supabase.from('exams').select('*').eq('user_id', userId),
    supabase.from('workouts').select('*').eq('user_id', userId),
    supabase.from('body_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('gym_routines').select('*').eq('user_id', userId),
    supabase.from('gym_exercises').select('*').eq('user_id', userId),
    supabase.from('gym_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('body_logs').select('*').eq('user_id', userId),
  ]);

  const errors = [
    tagsRes.error,
    todosRes.error,
    eventsRes.error,
    habitsRes.error,
    habitLogsRes.error,
    routinesRes.error,
    routineLogsRes.error,
    gradeCoursesRes.error,
    gradeSettingsRes.error,
    notesRes.error,
    settingsRes.error,
    profileRes.error,
    subjectsRes.error,
    sessionsRes.error,
    examsRes.error,
    workoutsRes.error,
    bodyProfileRes.error,
    gymRoutinesRes.error,
    gymExercisesRes.error,
    gymSettingsRes.error,
    bodyLogsRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw new Error(errors[0]?.message ?? '클라우드 데이터를 불러오지 못했습니다.');
  }

  const s = settingsRes.data;
  const weatherCity: City | null =
    s?.weather_place_id &&
    s.weather_name &&
    s.weather_latitude !== null &&
    s.weather_longitude !== null
      ? {
          id: s.weather_place_id,
          name: s.weather_name,
          detail: s.weather_detail ?? '',
          latitude: s.weather_latitude,
          longitude: s.weather_longitude,
        }
      : null;

  const snapshot: LocalDbSnapshot = {
    tags: (tagsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    todos: (todosRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    events: (eventsRes.data ?? []).map((r) => ({
      ...r,
      user_id: DEV_USER_ID,
      google_event_id: null,
      google_calendar_id: null,
      google_readonly: r.google_readonly,
      google_dirty: false,
      local_version: 0,
      google_original: null,
    })),
    habits: (habitsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    habitLogs: (habitLogsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    routines: (routinesRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    routineLogs: (routineLogsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    gradeCourses: (gradeCoursesRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    gradeSettings: gradeSettingsRes.data
      ? { ...gradeSettingsRes.data, user_id: DEV_USER_ID }
      : null,
    notes: (notesRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    weatherCity,
    studyProfile: profileRes.data ? { ...profileRes.data, user_id: DEV_USER_ID } : null,
    studySubjects: (subjectsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    studySessions: (sessionsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    exams: (examsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    workouts: (workoutsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    bodyProfile: bodyProfileRes.data
      ? { ...bodyProfileRes.data, user_id: DEV_USER_ID }
      : null,
    gymRoutines: (gymRoutinesRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    gymExercises: (gymExercisesRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    gymSettings: gymSettingsRes.data ? { ...gymSettingsRes.data, user_id: DEV_USER_ID } : null,
    bodyLogs: (bodyLogsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
  };

  // 시간표와 릴레이 코스도 복사한다. 복사하지 못하면 예외가 나서 오프라인 모드로 넘어가지 않는다.
  await Promise.all([copyTimetableToOffline(userId), copyRelayCoursesToOffline(userId)]);
  await replaceLocalSnapshot(snapshot);

  try {
    const cloudLayout = await AsyncStorage.getItem(`${TODAY_LAYOUT_PREFIX}${userId}`);
    if (cloudLayout) {
      await AsyncStorage.setItem(`${TODAY_LAYOUT_PREFIX}${DEV_USER_ID}`, cloudLayout);
    }
  } catch {
    // 무시
  }
}
