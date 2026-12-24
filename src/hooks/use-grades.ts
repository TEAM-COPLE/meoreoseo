import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
import { markLegacyGradesImported, readLegacyGrades } from '@/lib/gpa-legacy';
import type { GradeCourse, GradeCourseValues, GradeSettings } from '@/lib/grades';
import {
  localAddGradeCourses,
  localDeleteGradeCourse,
  localGetGradeSettings,
  localListGradeCourses,
  localSaveGradeSettings,
  localUpdateGradeCourse,
} from '@/lib/local-db';
import { check, useInvalidatingMutation } from '@/lib/query';
import { supabase } from '@/lib/supabase';

/**
 * 성적 데이터 읽기·저장.
 * 로그인했으면 서버(Supabase)에, 오프라인 모드면 이 기기에 저장한다.
 */

const COURSES_KEY = ['grade-courses'];
const SETTINGS_KEY = ['grade-settings'];

/** 내 과목 성적 전체 (중학교·고등학교·대학교 모두). 추가한 순서대로 돌려준다. */
export function useGradeCourses() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...COURSES_KEY, userId],
    enabled: userId !== null,
    queryFn: async (): Promise<GradeCourse[]> => {
      if (isDevMode()) return localListGradeCourses();
      const { data, error } = await supabase
        .from('grade_courses')
        .select('*')
        .eq('user_id', requireUserId())
        .order('created_at')
        .order('id');
      check(error);
      return data ?? [];
    },
  });
}

async function addGradeCourses(list: GradeCourseValues[]): Promise<void> {
  requireUserId();
  if (list.length === 0) return;
  // 한꺼번에 넣어도 순서가 섞이지 않게 만든 시각을 1밀리초씩 다르게 적는다.
  const base = Date.now();
  const rows = list.map((values, index) => ({
    ...values,
    created_at: new Date(base + index).toISOString(),
  }));
  if (isDevMode()) {
    await localAddGradeCourses(rows);
    return;
  }
  const { error } = await supabase.from('grade_courses').insert(rows);
  check(error);
}

/** 과목을 한 개 이상 추가한다. */
export function useAddGradeCourses() {
  return useInvalidatingMutation<GradeCourseValues[]>(COURSES_KEY, addGradeCourses);
}

export function useUpdateGradeCourse() {
  return useInvalidatingMutation<{ id: string; values: GradeCourseValues }>(
    COURSES_KEY,
    async ({ id, values }) => {
      const uid = requireUserId();
      if (isDevMode()) {
        await localUpdateGradeCourse(id, values);
        return;
      }
      const { error } = await supabase
        .from('grade_courses')
        .update(values)
        .eq('id', id)
        .eq('user_id', uid);
      check(error);
    },
  );
}

export function useDeleteGradeCourse() {
  return useInvalidatingMutation<string>(COURSES_KEY, async (id) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteGradeCourse(id);
      return;
    }
    const { error } = await supabase
      .from('grade_courses')
      .delete()
      .eq('id', id)
      .eq('user_id', uid);
    check(error);
  });
}

// ───────────────────────── 학생 구분과 학점 만점 ─────────────────────────

/** 성적 화면 설정. 아직 한 번도 고르지 않았으면 null */
export function useGradeSettings() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...SETTINGS_KEY, userId],
    enabled: userId !== null,
    queryFn: async (): Promise<GradeSettings | null> => {
      if (isDevMode()) return localGetGradeSettings();
      const { data, error } = await supabase
        .from('grade_settings')
        .select('*')
        .eq('user_id', requireUserId())
        .maybeSingle();
      check(error);
      return data;
    },
  });
}

type SettingsPatch = Partial<Pick<GradeSettings, 'level' | 'gpa_scale'>>;

async function saveGradeSettings(patch: SettingsPatch): Promise<void> {
  const uid = requireUserId();
  if (isDevMode()) {
    await localSaveGradeSettings(patch);
    return;
  }
  // 넘긴 칸만 바뀌고, 나머지 칸은 원래 값이 남는다.
  const { error } = await supabase
    .from('grade_settings')
    .upsert({ user_id: uid, ...patch, updated_at: new Date().toISOString() });
  check(error);
}

/** 설정을 바꾼다. 누르자마자 화면에 먼저 반영하고, 저장에 실패하면 서버 값으로 되돌린다. */
export function useSaveGradeSettings() {
  const client = useQueryClient();
  const { userId } = useAuth();
  return useMutation({
    mutationKey: SETTINGS_KEY,
    mutationFn: saveGradeSettings,
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: SETTINGS_KEY });
      client.setQueryData<GradeSettings | null>([...SETTINGS_KEY, userId], (old) => ({
        user_id: userId ?? '',
        level: null,
        gpa_scale: '4.5',
        updated_at: new Date().toISOString(),
        ...old,
        ...patch,
      }));
    },
    onSettled: () => client.invalidateQueries({ queryKey: SETTINGS_KEY }),
  });
}

// ───────────────────────── 예전 학점 계산기 성적 옮기기 ─────────────────────────

/** 지금 옮기는 중인 사용자. 두 화면이 동시에 열려도 한 번만 옮기게 한다. */
const importing = new Set<string>();

/**
 * 예전 학점 계산기에 적어 둔 성적이 이 기기에 있으면 새 성적 표로 한 번만 옮긴다.
 * 실패하면 표시를 남기지 않으므로 다음에 화면을 열 때 다시 시도한다.
 */
export function useLegacyGradeImport() {
  const client = useQueryClient();
  const { userId } = useAuth();
  const { data: courses } = useGradeCourses();
  const { data: settings } = useGradeSettings();
  const ready = courses !== undefined && settings !== undefined;

  useEffect(() => {
    if (!userId || !ready || importing.has(userId)) return;
    importing.add(userId);
    (async () => {
      const legacy = await readLegacyGrades(userId, courses);
      if (!legacy) return;
      if (legacy.courses.length > 0) {
        await addGradeCourses(legacy.courses);
        // 새 화면에서 아직 아무것도 고르지 않은 사람만 예전 만점 설정을 물려받는다.
        if (settings === null) {
          await saveGradeSettings({ level: 'college', gpa_scale: legacy.scale });
        }
      }
      await markLegacyGradesImported(userId);
      await Promise.all([
        client.invalidateQueries({ queryKey: COURSES_KEY }),
        client.invalidateQueries({ queryKey: SETTINGS_KEY }),
      ]);
    })()
      .catch(() => {})
      .finally(() => importing.delete(userId));
  }, [client, courses, ready, settings, userId]);
}
