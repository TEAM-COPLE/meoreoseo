import { Pressable, StyleSheet, View } from 'react-native';

import { SubjectBadge } from '@/components/subject-tag';
import { ThemedText } from '@/components/themed-text';
import { Checkbox } from '@/components/ui/checkbox';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useSaveExam } from '@/hooks/use-exams';
import { useTheme } from '@/hooks/use-theme';
import { daysUntil, ddayLabel, examKindLabel, examWhen, isUpcomingExam, type Exam } from '@/lib/exams';
import type { StudySubject } from '@/lib/study';

/** 시험·과제 한 줄: 완료 표시, 이름·날짜, D-day. 줄을 누르면 수정 창을 연다. */
export function ExamRow({
  exam,
  subject,
  today,
  divider,
  showMemo = false,
  onPress,
}: {
  exam: Exam;
  subject: StudySubject | undefined;
  today: string;
  /** 위쪽에 구분선을 그을지 */
  divider: boolean;
  showMemo?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { format: clockFormat } = useClockFormat();
  const save = useSaveExam();
  const upcoming = isUpcomingExam(exam, today);
  const days = daysUntil(exam.due_date, today);
  const label = exam.done ? '끝냄' : ddayLabel(days);
  const overdue = upcoming && days < 0;

  return (
    <View
      style={[
        styles.row,
        divider && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.border,
          paddingTop: Spacing.two,
        },
      ]}>
      {/* 날짜가 지나 저절로 끝난 시험은 완료 표시를 바꿔도 달라지는 것이 없어 보여 주지 않는다. */}
      {upcoming || exam.done ? (
        <Checkbox
          checked={exam.done}
          label={`${exam.title} 끝냄 표시`}
          disabled={save.isPending}
          onPress={() => save.mutate({ id: exam.id, values: { done: !exam.done } })}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${exam.title} ${label}, 수정하기`}
        onPress={onPress}
        style={({ pressed }) => [styles.main, { opacity: pressed ? 0.6 : 1 }]}>
        <View style={styles.body}>
          <ThemedText
            type="default"
            numberOfLines={2}
            themeColor={upcoming ? 'text' : 'textSecondary'}>
            {exam.title}
          </ThemedText>
          <View style={styles.details}>
            {subject ? <SubjectBadge subject={subject} /> : null}
            <ThemedText type="small" themeColor={overdue ? 'danger' : 'textSecondary'}>
              {examKindLabel(exam.kind)} · {examWhen(exam, clockFormat)}
              {overdue ? ' · 기한 지남' : ''}
            </ThemedText>
          </View>
          {showMemo && exam.memo ? (
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={3}>
              {exam.memo}
            </ThemedText>
          ) : null}
          {save.error ? (
            <ThemedText type="small" themeColor="danger">
              저장하지 못했습니다. 다시 시도해 주세요.
            </ThemedText>
          ) : null}
        </View>
        <DdayBadge label={label} days={days} muted={!upcoming} />
      </Pressable>
    </View>
  );
}

/** 'D-7' 표시. 사흘 안으로 다가오면 빨간색으로 바뀐다. */
function DdayBadge({ label, days, muted }: { label: string; days: number; muted: boolean }) {
  const theme = useTheme();
  const urgent = !muted && days <= 3;
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: urgent ? theme.dangerSoft : theme.backgroundSelected },
      ]}>
      <ThemedText
        type="smallBold"
        themeColor={urgent ? 'danger' : muted ? 'textSecondary' : 'tint'}
        style={styles.badgeText}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  details: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 6,
    rowGap: 2,
  },
  badge: {
    minWidth: 62,
    paddingHorizontal: Spacing.two,
    paddingVertical: 5,
    borderRadius: Radius.small,
    alignItems: 'center',
  },
  badgeText: {
    fontVariant: ['tabular-nums'],
  },
});
