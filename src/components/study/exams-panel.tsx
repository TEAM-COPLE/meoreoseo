import { ChevronDown, ChevronUp, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ExamForm } from '@/components/study/exam-form';
import { ExamRow } from '@/components/study/exam-row';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card, ListStatus } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useExams } from '@/hooks/use-exams';
import { useStudySubjects } from '@/hooks/use-study';
import { useTheme } from '@/hooks/use-theme';
import { useTodayISO } from '@/hooks/use-today';
import { splitExams, type Exam } from '@/lib/exams';

/** 공부 탭의 "시험" 부분. 다가오는 시험·과제를 D-day 순서로 보여 주고, 지난 것은 접어 둔다. */
export function ExamsPanel() {
  const theme = useTheme();
  const today = useTodayISO();
  const exams = useExams();
  const subjects = useStudySubjects();
  const [editing, setEditing] = useState<Exam | 'new' | null>(null);
  const [showPast, setShowPast] = useState(false);

  const { upcoming, past } = useMemo(() => splitExams(exams.data ?? [], today), [exams.data, today]);
  const subjectById = useMemo(
    () => new Map((subjects.data ?? []).map((subject) => [subject.id, subject])),
    [subjects.data],
  );

  if (!exams.data) {
    return (
      <ListStatus
        loading={exams.isLoading}
        error={exams.error}
        empty={false}
        emptyText=""
        onRetry={exams.refetch}
      />
    );
  }

  const PastIcon = showPast ? ChevronUp : ChevronDown;
  const renderRow = (exam: Exam, index: number) => (
    <ExamRow
      key={exam.id}
      exam={exam}
      subject={exam.subject_id ? subjectById.get(exam.subject_id) : undefined}
      today={today}
      divider={index > 0}
      showMemo
      onPress={() => setEditing(exam)}
    />
  );

  return (
    <View style={styles.stack}>
      <Card>
        <View style={styles.header}>
          <ThemedText type="smallBold" style={styles.flex}>
            다가오는 시험·과제{upcoming.length > 0 ? ` ${upcoming.length}개` : ''}
          </ThemedText>
          <Button
            label="추가"
            size="small"
            icon={(color) => <Plus size={14} color={color} strokeWidth={2.2} />}
            onPress={() => setEditing('new')}
          />
        </View>
        {upcoming.length === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            아직 없어요. &apos;추가&apos;를 눌러 시험 날짜나 과제 마감일을 적어 보세요.
          </ThemedText>
        ) : (
          upcoming.map(renderRow)
        )}
      </Card>

      {past.length > 0 ? (
        <Card>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showPast }}
            onPress={() => setShowPast((prev) => !prev)}
            style={({ pressed }) => [styles.header, { opacity: pressed ? 0.6 : 1 }]}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>
              지난 시험·과제 {past.length}개
            </ThemedText>
            <PastIcon size={16} color={theme.textSecondary} strokeWidth={2} />
          </Pressable>
          {showPast ? past.map(renderRow) : null}
        </Card>
      ) : null}

      <ThemedText type="small" themeColor="textSecondary" style={styles.footnote}>
        휴대폰 앱에서는 7일 전, 3일 전, 하루 전에 알림을 보내요. 설정의 알림에서 시각을 바꾸거나 끌 수 있어요.
      </ThemedText>

      {editing ? (
        <ExamForm exam={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    gap: Spacing.three,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  footnote: {
    paddingHorizontal: Spacing.one,
  },
});
