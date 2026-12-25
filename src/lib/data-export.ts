import { Platform, Share } from 'react-native';

import { isDevMode, requireUserId } from '@/lib/auth';
import { todayISO } from '@/lib/dates';
import {
  localGetBodyProfile,
  localGetGymSettings,
  localListBodyLogs,
  localListExams,
  localListGradeCourses,
  localListGymExercises,
  localListGymRoutines,
  localListHabits,
  localListNotes,
  localListRoutines,
  localListStudySessions,
  localListTodos,
  localListWorkouts,
} from '@/lib/local-db';
import { supabase } from '@/lib/supabase';

async function deliverFile(filename: string, mimeType: string, content: string) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  await Share.share({
    title: filename,
    message: content,
  });
}

async function fetchAllData() {
  const uid = requireUserId();
  if (isDevMode()) {
    const [
      grades,
      todos,
      notes,
      habits,
      routines,
      studySessions,
      exams,
      workouts,
      bodyProfile,
      gymRoutines,
      gymExercises,
      gymSettings,
      bodyLogs,
    ] = await Promise.all([
      localListGradeCourses(),
      localListTodos(),
      localListNotes(),
      localListHabits(),
      localListRoutines(),
      localListStudySessions('1970-01-01', '2999-12-31'),
      localListExams(),
      localListWorkouts('1970-01-01', '2999-12-31'),
      localGetBodyProfile(),
      localListGymRoutines(),
      localListGymExercises(),
      localGetGymSettings(),
      localListBodyLogs(),
    ]);
    return {
      grades,
      todos,
      notes,
      habits,
      routines,
      studySessions,
      exams,
      workouts,
      bodyProfile,
      gymRoutines,
      gymExercises,
      gymSettings,
      bodyLogs,
    };
  }

  const [
    gradesRes,
    todosRes,
    notesRes,
    habitsRes,
    routinesRes,
    studyRes,
    examsRes,
    workoutsRes,
    bodyRes,
    gymRoutinesRes,
    gymExercisesRes,
    gymSettingsRes,
    bodyLogsRes,
  ] = await Promise.all([
    supabase.from('grade_courses').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
    supabase.from('todos').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
    supabase.from('notes').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
    supabase.from('habits').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
    supabase.from('routines').select('*').eq('user_id', uid).order('created_at', { ascending: true }),
    supabase
      .from('study_sessions')
      .select('*')
      .eq('user_id', uid)
      .order('started_at', { ascending: false }),
    supabase.from('exams').select('*').eq('user_id', uid).order('due_date', { ascending: true }),
    supabase
      .from('workouts')
      .select('*')
      .eq('user_id', uid)
      .order('workout_date', { ascending: false }),
    supabase.from('body_profiles').select('*').eq('user_id', uid).maybeSingle(),
    supabase.from('gym_routines').select('*').eq('user_id', uid).order('sort'),
    supabase.from('gym_exercises').select('*').eq('user_id', uid).order('created_at'),
    supabase.from('gym_settings').select('*').eq('user_id', uid).maybeSingle(),
    supabase
      .from('body_logs')
      .select('*')
      .eq('user_id', uid)
      .order('log_date', { ascending: false }),
  ]);

  const firstError =
    gradesRes.error ??
    todosRes.error ??
    notesRes.error ??
    habitsRes.error ??
    routinesRes.error ??
    studyRes.error ??
    examsRes.error ??
    workoutsRes.error ??
    bodyRes.error ??
    gymRoutinesRes.error ??
    gymExercisesRes.error ??
    gymSettingsRes.error ??
    bodyLogsRes.error;
  if (firstError) {
    throw new Error(firstError.message || '백업 데이터를 불러오지 못했습니다.');
  }

  return {
    grades: gradesRes.data ?? [],
    todos: todosRes.data ?? [],
    notes: notesRes.data ?? [],
    habits: habitsRes.data ?? [],
    routines: routinesRes.data ?? [],
    studySessions: studyRes.data ?? [],
    exams: examsRes.data ?? [],
    workouts: workoutsRes.data ?? [],
    bodyProfile: bodyRes.data ?? null,
    gymRoutines: gymRoutinesRes.data ?? [],
    gymExercises: gymExercisesRes.data ?? [],
    gymSettings: gymSettingsRes.data ?? null,
    bodyLogs: bodyLogsRes.data ?? [],
  };
}

/** 전체 데이터를 JSON 백업 파일로 내보낸다. */
export async function exportAllDataAsJson() {
  const data = await fetchAllData();
  const stamp = todayISO();
  const payload = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'meoreoseo',
      ...data,
    },
    null,
    2,
  );
  await deliverFile(`meoreoseo-backup-${stamp}.json`, 'application/json;charset=utf-8', payload);
}
