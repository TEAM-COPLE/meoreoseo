import { useQuery } from '@tanstack/react-query';

import { isDevMode, requireUserId, useAuth } from '@/lib/auth';
import type { Exam } from '@/lib/exams';
import {
  localDeleteExam,
  localListExams,
  localSaveExam,
  type LocalExamValues,
} from '@/lib/local-db';
import { check, useInvalidatingMutation } from '@/lib/query';
import { supabase } from '@/lib/supabase';

/**
 * 시험·과제 읽기·저장.
 * 로그인했으면 서버(Supabase), 오프라인 모드면 기기 안에 저장한다.
 */

export type ExamValues = LocalExamValues;

const KEY = ['exams'];

/** 내 시험·과제 전체. 날짜가 빠른 것이 먼저 온다. */
export function useExams(enabled = true) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: [...KEY, userId],
    enabled: enabled && userId !== null,
    queryFn: async (): Promise<Exam[]> => {
      if (isDevMode()) return localListExams();
      const { data, error } = await supabase
        .from('exams')
        .select('*')
        .eq('user_id', requireUserId())
        .order('due_date');
      check(error);
      return data ?? [];
    },
  });
}

/** 시험·과제를 추가하거나(id 없음) 고친다(id 있음). 고칠 때는 바꿀 값만 넘겨도 된다. */
export function useSaveExam() {
  return useInvalidatingMutation(
    KEY,
    async (vars: { id?: undefined; values: ExamValues } | { id: string; values: Partial<ExamValues> }) => {
      const uid = requireUserId();
      if (isDevMode()) {
        await localSaveExam(vars);
        return;
      }
      const { error } =
        vars.id !== undefined
          ? await supabase.from('exams').update(vars.values).eq('id', vars.id).eq('user_id', uid)
          : await supabase.from('exams').insert(vars.values);
      check(error);
    },
  );
}

export function useDeleteExam() {
  return useInvalidatingMutation(KEY, async (id: string) => {
    const uid = requireUserId();
    if (isDevMode()) {
      await localDeleteExam(id);
      return;
    }
    const { error } = await supabase.from('exams').delete().eq('id', id).eq('user_id', uid);
    check(error);
  });
}
