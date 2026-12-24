import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Database } from './database.types';
import {
  clearLocalDb,
  DEV_USER_ID,
  readLocalSnapshot,
  replaceLocalSnapshot,
  type LocalDbSnapshot,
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
    s.workouts.length > 0 ||
    s.bodyProfile !== null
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
 * - 외래 키 순서(tags → todos/events, habits → habit_logs, routines → routine_logs, study_subjects → study_sessions)를 지킨다.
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

  // 1. 태그 (todos, events 의 tag_id 가 참조)
  if (snapshot.tags.length > 0) {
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
        break;
      }
    }
  }

  // 2. 할 일 (previous_id 자기 참조를 위해 created_at 오름차순 정렬)
  if (snapshot.todos.length > 0) {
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
          break;
        }
      }
    }
  }

  // 3. 일정 (구글 캘린더 서버 전용 컬럼은 제외하고 사용자 편집 컬럼만 반영)
  if (snapshot.events.length > 0) {
    const rows: Database['public']['Tables']['events']['Insert'][] = snapshot.events.map((e) => ({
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
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('events').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('events');
        break;
      }
    }
  }

  // 4. 습관 + 습관 기록
  if (snapshot.habits.length > 0) {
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
        break;
      }
    }
  }
  if (snapshot.habitLogs.length > 0 && !failedTables.includes('habits')) {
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
        break;
      }
    }
  }

  // 5. 하루 루틴 + 루틴 기록
  if (snapshot.routines.length > 0) {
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
        break;
      }
    }
  }
  if (snapshot.routineLogs.length > 0 && !failedTables.includes('routines')) {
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
        break;
      }
    }
  }

  // 5-1. 성적 + 성적 화면 설정 (설정은 더 최근에 고친 쪽을 남긴다)
  if (snapshot.gradeCourses.length > 0) {
    const rows: Database['public']['Tables']['grade_courses']['Insert'][] =
      snapshot.gradeCourses.map((g) => ({ ...g, user_id: userId }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('grade_courses').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('grade_courses');
        break;
      }
    }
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
    }
  }

  // 6. 메모
  if (snapshot.notes.length > 0) {
    const rows: Database['public']['Tables']['notes']['Insert'][] = snapshot.notes.map((n) => ({
      id: n.id,
      user_id: userId,
      title: n.title,
      body: n.body,
      pinned: n.pinned,
      created_at: n.created_at,
      updated_at: n.updated_at,
    }));
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('notes').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('notes');
        break;
      }
    }
  }

  // 7. 공부 과목 + 공부 기록 (시간 겹침 제약 study_sessions_no_overlap 대응)
  if (snapshot.studySubjects.length > 0) {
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
        break;
      }
    }
  }
  if (snapshot.studySessions.length > 0 && !failedTables.includes('study_subjects')) {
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
    for (const batch of chunked(rows)) {
      const { error } = await supabase
        .from('study_sessions')
        .upsert(batch, { onConflict: 'id', ignoreDuplicates: true });
      if (error) {
        // 기존 클라우드 기록과 시간이 겹치는 항목만 건너뛰고 나머지는 정상 저장한다.
        for (const row of batch) {
          const single = await supabase
            .from('study_sessions')
            .upsert(row, { onConflict: 'id', ignoreDuplicates: true });
          if (
            single.error &&
            single.error.code !== '23P01' &&
            single.error.code !== '23505'
          ) {
            failedTables.push('study_sessions');
            break;
          }
        }
      }
    }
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
      }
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
      }
    }
  }

  // 10. 운동 기록 + 신체 정보 (신체 정보는 더 최근에 고친 쪽을 남긴다)
  if (snapshot.workouts.length > 0) {
    const rows: Database['public']['Tables']['workouts']['Insert'][] = snapshot.workouts.map(
      (w) => ({ ...w, user_id: userId }),
    );
    for (const batch of chunked(rows)) {
      const { error } = await supabase.from('workouts').upsert(batch, { onConflict: 'id' });
      if (error) {
        failedTables.push('workouts');
        break;
      }
    }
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
    workoutsRes,
    bodyProfileRes,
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
    supabase.from('workouts').select('*').eq('user_id', userId),
    supabase.from('body_profiles').select('*').eq('user_id', userId).maybeSingle(),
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
    workoutsRes.error,
    bodyProfileRes.error,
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
      google_readonly: false,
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
    workouts: (workoutsRes.data ?? []).map((r) => ({ ...r, user_id: DEV_USER_ID })),
    bodyProfile: bodyProfileRes.data
      ? { ...bodyProfileRes.data, user_id: DEV_USER_ID }
      : null,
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
