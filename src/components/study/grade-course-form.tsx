import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormModal } from '@/components/ui/form-modal';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { Radius, Spacing } from '@/constants/theme';
import { useAddGradeCourses, useDeleteGradeCourse, useUpdateGradeCourse } from '@/hooks/use-grades';
import { useTheme } from '@/hooks/use-theme';
import { confirm, errorMessage } from '@/lib/format';
import {
  achievementFromScore,
  gradeLabel,
  gradeOptions,
  type GpaScale,
  type GradeCourse,
  type GradeKind,
  type GradeLevel,
} from '@/lib/grades';

/** 과목 종류를 고를 수 있는 학교만 적는다. (고등학교는 종류가 하나뿐이다) */
const KIND_OPTIONS: Partial<Record<GradeLevel, { value: GradeKind; label: string }[]>> = {
  middle: [
    { value: 'general', label: '일반 과목' },
    { value: 'arts', label: '체육·예술' },
  ],
  college: [
    { value: 'general', label: '교양·기타' },
    { value: 'major', label: '전공' },
  ],
};

const DEFAULT_CREDITS: Record<GradeLevel, string> = { middle: '1', high: '4', college: '3' };

/** 숫자 칸을 읽는다. 숫자가 아니거나 범위를 벗어나면 null */
function parseNumber(text: string, max: number): number | null {
  const trimmed = text.trim();
  const value = Number(trimmed);
  if (!trimmed || !Number.isFinite(value) || value < 0 || value > max) return null;
  return Math.round(value * 10) / 10;
}

/** 과목 성적 추가·수정 양식 */
export function GradeCourseForm({
  course,
  level,
  semester,
  scale,
  onClose,
}: {
  /** 고칠 과목. 새로 추가할 때는 null */
  course: GradeCourse | null;
  level: GradeLevel;
  semester: string;
  scale: GpaScale;
  onClose: () => void;
}) {
  const add = useAddGradeCourses();
  const update = useUpdateGradeCourse();
  const remove = useDeleteGradeCourse();
  const [name, setName] = useState(course?.name ?? '');
  const [kind, setKind] = useState<GradeKind>(course?.kind ?? 'general');
  const [credits, setCredits] = useState(course ? String(course.credits) : DEFAULT_CREDITS[level]);
  const [score, setScore] = useState(course?.score != null ? String(course.score) : '');
  const [grade, setGrade] = useState<string | null>(course?.grade ?? null);
  const [error, setError] = useState<string | null>(null);

  const kindOptions = KIND_OPTIONS[level];

  /** 중학교는 원점수로 성취도가 정해지므로 자동으로 골라 준다. (직접 바꿀 수도 있다) */
  function suggestGrade(nextScore: string, nextKind: GradeKind) {
    const value = parseNumber(nextScore, 100);
    if (level === 'middle' && value !== null) setGrade(achievementFromScore(value, nextKind));
  }

  function changeKind(next: GradeKind) {
    setKind(next);
    // 체육·예술에는 D, E 가 없다.
    if (next === 'arts' && (grade === 'D' || grade === 'E')) setGrade(null);
    suggestGrade(score, next);
  }

  async function submit() {
    if (!name.trim()) {
      setError('과목 이름을 입력해 주세요.');
      return;
    }
    const parsedCredits = parseNumber(credits, 12);
    if (parsedCredits === null) {
      setError('학점은 0부터 12 사이의 숫자로 입력해 주세요.');
      return;
    }
    const parsedScore = score.trim() ? parseNumber(score, 100) : null;
    if (score.trim() && parsedScore === null) {
      setError('원점수는 0부터 100 사이의 숫자로 입력해 주세요.');
      return;
    }
    const values = {
      level,
      semester,
      name: name.trim(),
      kind,
      credits: parsedCredits,
      grade,
      score: parsedScore,
      source_id: course?.source_id ?? null,
    };
    try {
      if (course) await update.mutateAsync({ id: course.id, values });
      else await add.mutateAsync([values]);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteCourse() {
    if (!course) return;
    const ok = await confirm({
      title: '과목을 삭제할까요?',
      message: `${semester} '${course.name}' 성적이 지워져요.`,
      confirmLabel: '삭제',
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(course.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title={course ? '성적 수정' : `${semester} 과목 추가`}
      onClose={onClose}
      onSubmit={submit}
      submitting={add.isPending || update.isPending || remove.isPending}
      onDelete={course ? deleteCourse : undefined}
      error={error}>
      <TextField
        label="과목 이름"
        value={name}
        onChangeText={(text) => {
          setName(text);
          setError(null);
        }}
        placeholder={level === 'college' ? '예: 미적분학' : '예: 국어, 수학, 영어'}
        maxLength={60}
        autoFocus={!course}
      />

      {kindOptions ? (
        <Segmented label="과목 종류" options={kindOptions} value={kind} onChange={changeKind} />
      ) : null}

      <View style={styles.row}>
        {level !== 'middle' ? (
          <View style={styles.flex}>
            <TextField
              label={level === 'high' ? '학점(단위) 수' : '학점 수'}
              value={credits}
              onChangeText={setCredits}
              keyboardType="decimal-pad"
              maxLength={4}
            />
          </View>
        ) : null}
        {level !== 'college' ? (
          <View style={styles.flex}>
            <TextField
              label="원점수 (선택)"
              value={score}
              onChangeText={(text) => {
                setScore(text);
                suggestGrade(text, kind);
              }}
              placeholder="예: 92"
              keyboardType="decimal-pad"
              maxLength={5}
            />
          </View>
        ) : null}
      </View>

      {gradeOptions(level, kind, scale).map((group, index) => (
        <View key={group.label ?? 'grades'} style={styles.group}>
          <ThemedText type="small" themeColor="textSecondary">
            {group.label ?? (level === 'middle' ? '성취도' : '성적')}
          </ThemedText>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {index === 0 ? (
              <GradeChip label="미입력" selected={grade === null} onPress={() => setGrade(null)} />
            ) : null}
            {group.grades.map((option) => (
              <GradeChip
                key={option}
                label={gradeLabel(level, option)}
                selected={grade === option}
                onPress={() => setGrade(option)}
              />
            ))}
          </View>
        </View>
      ))}
    </FormModal>
  );
}

function GradeChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.tint : theme.backgroundSelected,
          borderColor: selected ? theme.tint : theme.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}>
      <ThemedText type="smallBold" style={{ color: selected ? theme.onTint : theme.text }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  flex: {
    flex: 1,
  },
  group: {
    gap: Spacing.one,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    minWidth: 44,
    minHeight: 38,
    paddingHorizontal: 11,
    borderRadius: Radius.small,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
