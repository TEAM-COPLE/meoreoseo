import { useQuery } from '@tanstack/react-query';

import { useAuth } from '@/lib/auth';
import { loadTimetableStore, type TimetableStore } from '@/lib/timetable';

export function useTimetable() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: ['timetable', userId],
    enabled: userId !== null,
    queryFn: (): Promise<TimetableStore> => loadTimetableStore(userId),
  });
}
