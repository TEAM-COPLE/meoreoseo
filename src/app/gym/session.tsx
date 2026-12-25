import { useLocalSearchParams } from 'expo-router';

import { LiveSession } from '@/components/gym/live-session';
import { SavedSessionEditor, WorkoutLogger } from '@/components/gym/session-editor';

/**
 * 헬스 기록을 적는 화면.
 * - /gym/session            지금 하고 있는 운동
 * - /gym/session?mode=log   지난 운동 적기 (date 를 넘기면 그날로 시작한다)
 * - /gym/session?id=…       저장한 기록 고치기
 */
export default function GymSessionScreen() {
  const { mode, id, date } = useLocalSearchParams<{ mode?: string; id?: string; date?: string }>();
  if (id) return <SavedSessionEditor key={id} id={id} />;
  if (mode === 'log') return <WorkoutLogger initialDate={date} />;
  return <LiveSession />;
}
