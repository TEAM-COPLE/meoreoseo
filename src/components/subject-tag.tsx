import { BookOpen, X } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import type { StudySubject } from '@/lib/study';
import { dotBorderColor, tagColorValue, tagSoftBackground } from '@/lib/tags';

export type SubjectFilterValue = 'all' | 'none' | string;

/** 메모 카드·상세 화면에 붙는 과목 태그 배지 (색 점 + 과목명) */
export function SubjectBadge({ subject }: { subject: Pick<StudySubject, 'name' | 'color'> }) {
  const scheme = useColorScheme();
  const color = tagColorValue(subject.color, scheme);

  return (
    <View
      accessibilityLabel={`과목 ${subject.name}`}
      style={[
        styles.badge,
        {
          backgroundColor: tagSoftBackground(color, scheme),
          borderColor: `${color}55`,
        },
      ]}
    >
      <View
        style={[
          styles.dot,
          { backgroundColor: color, borderColor: dotBorderColor(scheme) },
        ]}
      />
      <ThemedText type="small" numberOfLines={1} style={styles.badgeName}>
        {subject.name}
      </ThemedText>
    </View>
  );
}

/** 메모 목록 상단의 과목별 필터 칩 바 */
export function SubjectFilterBar({
  subjects,
  value,
  onChange,
  totalCount,
  unassignedCount,
  countsBySubject,
}: {
  subjects: readonly StudySubject[];
  value: SubjectFilterValue;
  onChange: (next: SubjectFilterValue) => void;
  totalCount: number;
  unassignedCount: number;
  countsBySubject: ReadonlyMap<string, number>;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();

  if (subjects.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      <Pressable
        accessibilityRole="button"
        onPress={() => onChange('all')}
        style={({ pressed }) => [
          styles.chip,
          {
            backgroundColor: value === 'all' ? theme.tintSoft : theme.backgroundElement,
            borderColor: value === 'all' ? theme.tint : theme.border,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <ThemedText
          type="smallBold"
          style={{ color: value === 'all' ? theme.tint : theme.text }}
        >
          전체 {totalCount}
        </ThemedText>
      </Pressable>

      {subjects.map((subject) => {
        const active = value === subject.id;
        const color = tagColorValue(subject.color, scheme);
        const count = countsBySubject.get(subject.id) ?? 0;
        return (
          <Pressable
            key={subject.id}
            accessibilityRole="button"
            onPress={() => onChange(active ? 'all' : subject.id)}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: active
                  ? tagSoftBackground(color, scheme)
                  : theme.backgroundElement,
                borderColor: active ? color : theme.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: color, borderColor: dotBorderColor(scheme) },
              ]}
            />
            <ThemedText
              type="smallBold"
              numberOfLines={1}
              style={{ color: active ? color : theme.text, maxWidth: 120 }}
            >
              {subject.name}
            </ThemedText>
            {count > 0 ? (
              <ThemedText
                type="small"
                style={{ color: active ? color : theme.textSecondary, fontSize: 11 }}
              >
                {count}
              </ThemedText>
            ) : null}
          </Pressable>
        );
      })}

      {unassignedCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange(value === 'none' ? 'all' : 'none')}
          style={({ pressed }) => [
            styles.chip,
            {
              backgroundColor: value === 'none' ? theme.tintSoft : theme.backgroundElement,
              borderColor: value === 'none' ? theme.tint : theme.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <ThemedText
            type="smallBold"
            style={{ color: value === 'none' ? theme.tint : theme.textSecondary }}
          >
            과목 없음 {unassignedCount}
          </ThemedText>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

/** 메모 편집 화면에서 과목 태그를 선택·해제하는 인라인 칩 행 */
export function SubjectPickerRow({
  subjects,
  value,
  onChange,
}: {
  subjects: readonly StudySubject[];
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();

  if (subjects.length === 0) return null;

  return (
    <View style={styles.pickerWrap}>
      <View style={styles.pickerLabel}>
        <BookOpen size={13} color={theme.textSecondary} strokeWidth={2} />
        <ThemedText type="small" themeColor="textSecondary">
          과목
        </ThemedText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.pickerScroll}
      >
        {subjects.map((subject) => {
          const active = value === subject.id;
          const color = tagColorValue(subject.color, scheme);
          return (
            <Pressable
              key={subject.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(active ? null : subject.id)}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: active
                    ? tagSoftBackground(color, scheme)
                    : theme.backgroundElement,
                  borderColor: active ? color : theme.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: color, borderColor: dotBorderColor(scheme) },
                ]}
              />
              <ThemedText
                type="smallBold"
                numberOfLines={1}
                style={{ color: active ? color : theme.text, maxWidth: 120 }}
              >
                {subject.name}
              </ThemedText>
              {active ? <X size={12} color={color} strokeWidth={2.3} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: 1,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 160,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 0.75,
  },
  badgeName: {
    flexShrink: 1,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + 2,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  pickerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  pickerLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pickerScroll: {
    flex: 1,
  },
});
