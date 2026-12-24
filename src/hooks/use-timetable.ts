import { useMutation, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { queryClient } from '@/lib/query';
import {
  addTimetableSemester,
  loadTimetableStore,
  type TimetableStore,
} from '@/lib/timetable';

export function useTimetable() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['timetable', userId],
    enabled: userId !== null,
    queryFn: (): Promise<TimetableStore> => loadTimetableStore(userId),
  });
}

/** 시간표·성적이 공유하는 통합 학기 추가 뮤테이션 */
export function useAddTimetableSemester() {
  const { userId } = useAuth();
  return useMutation({
    mutationFn: ({ name, activate = false }: { name: string; activate?: boolean }) =>
      addTimetableSemester(userId, name, { activate }),
    onSuccess: (result) => {
      queryClient.setQueryData(['timetable', userId], result.store);
      void queryClient.invalidateQueries({ queryKey: ['timetable-notifications'] });
    },
  });
}
