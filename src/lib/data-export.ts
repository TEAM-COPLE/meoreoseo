import { Platform, Share } from 'react-native';

import { isDevMode, requireUserId } from '@/lib/auth';
import {
  localListGradeCourses,
  localListHabits,
  localListNotes,
  localListRoutines,
  localListStudySessions,
  localListTodos,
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
    const [grades, todos, notes, habits, routines, studySessions] = await Promise.all([
      localListGradeCourses(),
      localListTodos(),
      localListNotes(),
      localListHabits(),
      localListRoutines(),
      localListStudySessions('1970-01-01', '2999-12-31'),
    ]);
    return { grades, todos, notes, habits, routines, studySessions };
  }

  const [gradesRes, todosRes, notesRes, habitsRes, routinesRes, studyRes] = await Promise.all([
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
  ]);

  return {
    grades: gradesRes.data ?? [],
    todos: todosRes.data ?? [],
    notes: notesRes.data ?? [],
    habits: habitsRes.data ?? [],
    routines: routinesRes.data ?? [],
    studySessions: studyRes.data ?? [],
  };
}

/** 전체 데이터를 JSON 백업 파일로 내보낸다. */
export async function exportAllDataAsJson() {
  const data = await fetchAllData();
  const stamp = new Date().toISOString().slice(0, 10);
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
