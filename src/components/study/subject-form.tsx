import { Plus } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { FormModal } from '@/components/ui/form-modal';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import {
  useDeleteStudySubject,
  useSaveStudySubject,
  useStudySubjects,
} from '@/hooks/use-study';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { confirm, errorMessage } from '@/lib/format';
import type { StudySubject } from '@/lib/study';
import { isHexColor, TAG_COLOR_KEYS, tagColorValue } from '@/lib/tags';
import {
  loadTimetableStore,
  mapToNearestTimetableColor,
  TIMETABLE_PALETTE,
  type TimetableStore,
} from '@/lib/timetable';

function normalizeSubjectName(raw: string): string {
  return raw.trim().slice(0, 20);
}

/** 과목 추가·수정 양식 (시간표 과목 직접 추가와 동일한 동그라미 블록 색상 선택 UI) */
export function StudySubjectForm({
  subject,
  usedColors,
  onClose,
}: {
  subject: StudySubject | null;
  /** 이미 다른 과목이 쓰는 색 (새 과목은 안 쓴 색부터 골라 준다) */
  usedColors: readonly string[];
  onClose: () => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { userId } = useAuth();
  const subjectsQuery = useStudySubjects();
  const save = useSaveStudySubject();
  const remove = useDeleteStudySubject();
  const [name, setName] = useState(subject?.name ?? '');
  const [color, setColor] = useState<string>(() => {
    if (subject) {
      if (isHexColor(subject.color)) {
        return mapToNearestTimetableColor(subject.color, 0);
      }
      if ((TAG_COLOR_KEYS as string[]).includes(subject.color)) {
        return mapToNearestTimetableColor(tagColorValue(subject.color, scheme), 0);
      }
    }
    const usedUpper = new Set(usedColors.map((c) => c.toUpperCase()));
    const unusedPalette = TIMETABLE_PALETTE.find((hex) => !usedUpper.has(hex));
    return unusedPalette ?? TIMETABLE_PALETTE[0];
  });
  const [error, setError] = useState<string | null>(null);
  const [timetableStore, setTimetableStore] = useState<TimetableStore | null>(null);
  const [addingCourseKey, setAddingCourseKey] = useState<string | null>(null);
  const [addedKeys, setAddedKeys] = useState<string[]>([]);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (subject) return;
    let alive = true;
    loadTimetableStore(userId)
      .then((loaded) => {
        if (alive) setTimetableStore(loaded);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [subject, userId]);

  const unaddedTimetableCourses = useMemo(() => {
    if (subject || !timetableStore) return [];
    const existingNames = new Set(
      (subjectsQuery.data ?? []).map((s) => normalizeSubjectName(s.name).toLowerCase()),
    );
    for (const k of addedKeys) existingNames.add(k);

    const activeSemId =
      timetableStore.semesters.find((s) => s.isActive)?.id ??
      timetableStore.semesters[0]?.id ??
      null;

    // 현재 학기 과목을 우선 배치하고, 나머지 학기 과목도 중복 없이 뒤에 표시
    const ordered = [
      ...timetableStore.courses.filter((c) => c.semesterId === activeSemId),
      ...timetableStore.courses.filter((c) => c.semesterId !== activeSemId),
    ];

    const seen = new Set<string>();
    const list: { key: string; name: string; color: string }[] = [];
    for (const course of ordered) {
      const normalized = normalizeSubjectName(course.name);
      if (!normalized) continue;
      const lower = normalized.toLowerCase();
      if (existingNames.has(lower) || seen.has(lower)) continue;
      seen.add(lower);
      list.push({
        key: lower,
        name: normalized,
        color: mapToNearestTimetableColor(course.color, list.length),
      });
    }
    return list;
  }, [subject, timetableStore, subjectsQuery.data, addedKeys]);

  const inputSurface = isGlass
    ? getGlassSurfaceStyle(resolvedScheme, 'input')
    : { backgroundColor: theme.backgroundSelected, borderColor: theme.border };

  async function quickAddFromTimetable(item: { key: string; name: string; color: string }) {
    if (addingCourseKey) return;
    setAddingCourseKey(item.key);
    setError(null);
    try {
      await save.mutateAsync({ values: { name: item.name, color: item.color } });
      setAddedKeys((prev) => [...prev, item.key]);
      setAddedNotice(`'${item.name}' 과목을 추가했어요.`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setAddingCourseKey(null);
    }
  }

  async function submit() {
    if (!name.trim()) {
      setError('과목 이름을 입력해 주세요.');
      return;
    }
    try {
      await save.mutateAsync({ id: subject?.id, values: { name: name.trim(), color } });
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteSubject() {
    if (
      !subject ||
      !(await confirm({
        title: '과목을 삭제할까요?',
        message: `'${subject.name}' 과목을 지워도 공부한 시간 기록은 남아요. (과목 없음으로 바뀌어요)`,
        confirmLabel: '삭제',
      }))
    ) {
      return;
    }
    try {
      await remove.mutateAsync(subject.id);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <FormModal
      title={subject ? '과목 수정' : '과목 직접 추가'}
      onClose={onClose}
      onSubmit={submit}
      submitting={save.isPending || remove.isPending}
      onDelete={subject ? deleteSubject : undefined}
      error={error}>
      <View style={styles.field}>
        <ThemedText type="smallBold">과목명 *</ThemedText>
        <TextInput
          value={name}
          onChangeText={(text) => {
            setName(text);
            setError(null);
          }}
          placeholder="예: 수학, 토익, 코딩"
          placeholderTextColor={theme.textSecondary}
          maxLength={20}
          autoFocus={!subject}
          style={[styles.input, inputSurface, { color: theme.text }]}
        />
      </View>

      <View style={styles.field}>
        <ThemedText type="smallBold">블록 색상</ThemedText>
        <View style={styles.paletteRow}>
          {TIMETABLE_PALETTE.map((hex) => (
            <Pressable
              key={hex}
              accessibilityRole="button"
              accessibilityLabel={`색상 ${hex}`}
              onPress={() => {
                setColor(hex);
                setError(null);
              }}
              style={[
                styles.colorSwatch,
                {
                  backgroundColor: hex,
                  borderColor: color === hex ? theme.text : 'transparent',
                },
              ]}
            />
          ))}
        </View>
      </View>

      {!subject && (unaddedTimetableCourses.length > 0 || addedNotice) ? (
        <View style={styles.timetableSection}>
          <View style={styles.timetableHeader}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={{ fontSize: 12 }}>
              시간표 과목에서 바로 추가
            </ThemedText>
            {unaddedTimetableCourses.length > 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 11 }}>
                {unaddedTimetableCourses.length}개 미등록
              </ThemedText>
            ) : null}
          </View>

          {unaddedTimetableCourses.length > 0 ? (
            <View style={styles.courseChips}>
              {unaddedTimetableCourses.map((item) => {
                const isAdding = addingCourseKey === item.key;
                return (
                  <Pressable
                    key={item.key}
                    disabled={addingCourseKey !== null}
                    onPress={() => quickAddFromTimetable(item)}
                    style={({ pressed }) => [
                      styles.courseChip,
                      inputSurface,
                      {
                        opacity: isAdding ? 0.55 : pressed ? 0.72 : 1,
                      },
                    ]}>
                    <View style={[styles.colorDot, { backgroundColor: item.color }]} />
                    <ThemedText type="smallBold" numberOfLines={1} style={{ fontSize: 12 }}>
                      {item.name}
                    </ThemedText>
                    <Plus size={13} color={theme.textSecondary} strokeWidth={2.3} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {addedNotice ? (
            <ThemedText type="small" style={{ fontSize: 11, color: theme.success }}>
              {addedNotice}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
    </FormModal>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radius.medium,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  paletteRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorSwatch: {
    width: 26,
    height: 26,
    borderRadius: Radius.full,
    borderWidth: 2,
  },
  timetableSection: {
    gap: Spacing.two,
    marginTop: 2,
  },
  timetableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  courseChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  courseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
    maxWidth: '100%',
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
