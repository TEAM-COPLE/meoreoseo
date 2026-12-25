import { Clock } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SubjectPickerRow } from '@/components/subject-tag';
import { ThemedText } from '@/components/themed-text';
import { DateField } from '@/components/ui/date-field';
import { FormModal } from '@/components/ui/form-modal';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { openTimePicker } from '@/components/ui/time-picker-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useDeleteExam, useSaveExam } from '@/hooks/use-exams';
import { useStudySubjects } from '@/hooks/use-study';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { formatTimeString } from '@/lib/clock-format';
import { EXAM_KINDS, examKindLabel, type Exam, type ExamKind } from '@/lib/exams';
import { confirm, errorMessage } from '@/lib/format';

/** 시험·과제 추가·수정 양식 */
export function ExamForm({
  exam,
  onClose,
}: {
  /** 고칠 시험. 새로 추가할 때는 null */
  exam: Exam | null;
  onClose: () => void;
}) {
  const subjects = useStudySubjects();
  const save = useSaveExam();
  const remove = useDeleteExam();
  const [kind, setKind] = useState<ExamKind>(exam?.kind ?? 'exam');
  const [title, setTitle] = useState(exam?.title ?? '');
  const [subjectId, setSubjectId] = useState<string | null>(exam?.subject_id ?? null);
  const [date, setDate] = useState<string | null>(exam?.due_date ?? null);
  const [time, setTime] = useState<string | null>(exam?.due_time?.slice(0, 5) ?? null);
  const [memo, setMemo] = useState(exam?.memo ?? '');
  const [error, setError] = useState<string | null>(null);

  const isExam = kind === 'exam';
  const dateLabel = isExam ? '시험 날짜' : '마감 날짜';

  async function submit() {
    if (!title.trim()) {
      setError(`${examKindLabel(kind)} 이름을 입력해 주세요.`);
      return;
    }
    if (!date) {
      setError(`${dateLabel}를 골라 주세요.`);
      return;
    }
    const values = {
      kind,
      title: title.trim(),
      subject_id: subjectId,
      due_date: date,
      due_time: time,
      memo: memo.trim() || null,
    };
    try {
      if (exam) await save.mutateAsync({ id: exam.id, values });
      else await save.mutateAsync({ values: { ...values, done: false } });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteExam() {
    if (!exam) return;
    const ok = await confirm({
      title: exam.kind === 'assignment' ? '과제를 삭제할까요?' : '시험을 삭제할까요?',
      message: `'${exam.title}' 기록이 지워지고 알림도 오지 않아요.`,
      confirmLabel: '삭제',
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(exam.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title={exam ? `${examKindLabel(exam.kind)} 수정` : '시험·과제 추가'}
      onClose={onClose}
      onSubmit={submit}
      submitting={save.isPending || remove.isPending}
      onDelete={exam ? deleteExam : undefined}
      error={error}>
      <Segmented options={EXAM_KINDS} value={kind} onChange={setKind} />

      <TextField
        label="이름"
        value={title}
        onChangeText={(text) => {
          setTitle(text);
          setError(null);
        }}
        placeholder={isExam ? '예: 수학 중간고사' : '예: 독서 감상문 제출'}
        maxLength={60}
        autoFocus={!exam}
      />

      {subjects.data && subjects.data.length > 0 ? (
        <SubjectPickerRow subjects={subjects.data} value={subjectId} onChange={setSubjectId} />
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          공부 탭의 타이머에서 과목을 만들면 여기에서 과목을 연결할 수 있어요.
        </ThemedText>
      )}

      <DateField
        label={dateLabel}
        value={date}
        onChange={(next) => {
          setDate(next);
          setError(null);
        }}
      />
      <ExamTimeField
        label={isExam ? '시작 시각 (선택)' : '마감 시각 (선택)'}
        value={time}
        onChange={setTime}
      />

      <TextField
        label={isExam ? '시험 범위 (선택)' : '과제 내용 (선택)'}
        value={memo}
        onChangeText={setMemo}
        placeholder={isExam ? '예: 교과서 1~3단원, 프린트 5장' : '예: A4 2장, 온라인 제출'}
        maxLength={1000}
        multiline
        minHeight={80}
      />
    </FormModal>
  );
}

/** 시각을 고르는 칸. 누르면 시간 다이얼이 열리고, 비울 수도 있다. */
function ExamTimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  /** 'HH:MM' 또는 null */
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { format: clockFormat } = useClockFormat();
  const glassInput = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'input') : null;

  async function pick() {
    const [hour, minute] = (value ?? '09:00').split(':').map(Number);
    const picked = await openTimePicker({
      title: label.replace(' (선택)', ''),
      initialHour: hour,
      initialMinute: minute,
      allowClear: value !== null,
      clearLabel: '시각 없음',
    });
    if (picked.kind === 'select') {
      onChange(
        `${String(picked.hour).padStart(2, '0')}:${String(picked.minute).padStart(2, '0')}`,
      );
    } else if (picked.kind === 'clear') {
      onChange(null);
    }
  }

  return (
    <View style={styles.wrapper}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} 고르기`}
        onPress={pick}
        style={({ pressed }) => [
          styles.field,
          glassInput,
          {
            backgroundColor: glassInput?.backgroundColor ?? theme.backgroundElement,
            borderColor: glassInput?.borderColor ?? theme.border,
            opacity: pressed ? 0.78 : 1,
          },
        ]}>
        <Clock size={16} color={theme.textSecondary} strokeWidth={1.8} />
        <ThemedText type="default" themeColor={value ? 'text' : 'textSecondary'}>
          {value ? formatTimeString(value, clockFormat) : '시각 없음'}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.one,
  },
  field: {
    minHeight: 46,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.medium,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
