import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ExamForm } from '@/components/study/exam-form';
import { ExamRow } from '@/components/study/exam-row';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { SectionSkeleton } from '@/components/ui/loading-animation';
import { Spacing } from '@/constants/theme';
import { useExams } from '@/hooks/use-exams';
import { useStudySubjects } from '@/hooks/use-study';
import { splitExams, type Exam } from '@/lib/exams';

/** 오늘 화면에 보여 줄 최대 개수. 나머지는 공부 탭에서 본다. */
const MAX_ITEMS = 4;

/** 오늘 화면 시험·과제 카드의 내용: 가까운 것부터 D-day 와 함께 보여 준다. */
export function TodayExamBody({ today }: { today: string }) {
  const exams = useExams();
  const subjects = useStudySubjects();
  const [editing, setEditing] = useState<Exam | null>(null);
  const upcoming = useMemo(() => splitExams(exams.data ?? [], today).upcoming, [exams.data, today]);

  if (exams.isPending) return <SectionSkeleton variant="list" />;
  if (!exams.data) {
    return (
      <View style={styles.error}>
        <ThemedText type="small" themeColor="danger" style={styles.flex}>
          불러오지 못했습니다.
        </ThemedText>
        <Button label="다시 시도" variant="secondary" size="small" onPress={() => exams.refetch()} />
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {upcoming.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {'다가오는 시험이나 과제가 없습니다. "+"를 눌러 적어 보세요.'}
        </ThemedText>
      ) : null}
      {upcoming.slice(0, MAX_ITEMS).map((exam, index) => (
        <ExamRow
          key={exam.id}
          exam={exam}
          subject={subjects.data?.find((subject) => subject.id === exam.subject_id)}
          today={today}
          divider={index > 0}
          onPress={() => setEditing(exam)}
        />
      ))}
      {upcoming.length > MAX_ITEMS ? (
        <ThemedText type="small" themeColor="textSecondary">
          외 {upcoming.length - MAX_ITEMS}개가 더 있습니다.
        </ThemedText>
      ) : null}
      {editing ? <ExamForm exam={editing} onClose={() => setEditing(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: Spacing.two,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
});
