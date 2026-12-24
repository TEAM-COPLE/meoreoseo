import { router, useLocalSearchParams } from 'expo-router';
import { Edit3, Pin, Search } from 'lucide-react-native';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';

import {
  SubjectBadge,
  SubjectFilterBar,
  type SubjectFilterValue,
} from '@/components/subject-tag';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { PanelTransition } from '@/components/ui/panel-transition';
import { Card, ListStatus, Screen } from '@/components/ui/screen';
import { SelectionBar, SelectionHeaderActions, SelectionIndicator } from '@/components/ui/selection-bar';
import { TextField, type TextFieldRef } from '@/components/ui/text-field';
import { Spacing } from '@/constants/theme';
import { hasSelectionModifier, useMultiSelect } from '@/hooks/use-multi-select';
import { useDeleteNotes, useNotes } from '@/hooks/use-notes';
import { useStudySubjects } from '@/hooks/use-study';
import { useTheme } from '@/hooks/use-theme';
import { useWebSearchShortcut } from '@/hooks/use-web-shortcut';
import { formatDate, toISODate } from '@/lib/dates';
import { confirm, errorMessage } from '@/lib/format';
import { notePlainText } from '@/lib/note-rich-text';

/**
 * 메모 목록. 메모를 누르면 메모장 화면(src/app/note/[id].tsx)이 열린다.
 */
export default function NotesScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isWideWeb = width >= 900;
  const { subjectId: paramSubjectId } = useLocalSearchParams<{ subjectId?: string }>();
  const notes = useNotes();
  const subjects = useStudySubjects();
  const removeMany = useDeleteNotes();
  const multi = useMultiSelect();
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<SubjectFilterValue>(
    paramSubjectId || 'all',
  );
  const [lastParamSubjectId, setLastParamSubjectId] = useState<string | undefined>(paramSubjectId);
  if (paramSubjectId !== lastParamSubjectId) {
    setLastParamSubjectId(paramSubjectId);
    if (paramSubjectId) setSubjectFilter(paramSubjectId);
  }
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);
  const searchRef = useRef<TextFieldRef | null>(null);
  useWebSearchShortcut(() => searchRef.current?.focus());

  useEffect(() => {
    if (paramSubjectId) {
      router.setParams({ subjectId: undefined });
    }
  }, [paramSubjectId]);

  const subjectList = useMemo(() => subjects.data ?? [], [subjects.data]);
  const subjectById = useMemo(() => {
    const map = new Map<string, (typeof subjectList)[number]>();
    for (const s of subjectList) map.set(s.id, s);
    return map;
  }, [subjectList]);

  const all = notes.data ?? [];
  const indexedNotes = useMemo(
    () =>
      (notes.data ?? []).map((note) => {
        const plainBody = notePlainText(note.body);
        const subject = note.subject_id ? (subjectById.get(note.subject_id) ?? null) : null;
        return {
          note,
          subject,
          plainBody,
          titleLower: note.title.toLowerCase(),
          bodyLower: plainBody.toLowerCase(),
          subjectLower: subject ? subject.name.toLowerCase() : '',
          dateLabel: formatDate(toISODate(new Date(note.updated_at))),
        };
      }),
    [notes.data, subjectById],
  );

  const { countsBySubject, unassignedCount } = useMemo(() => {
    const map = new Map<string, number>();
    let none = 0;
    for (const item of indexedNotes) {
      if (item.subject) {
        map.set(item.subject.id, (map.get(item.subject.id) ?? 0) + 1);
      } else {
        none += 1;
      }
    }
    return { countsBySubject: map, unassignedCount: none };
  }, [indexedNotes]);

  // 과목 필터와 검색어를 함께 적용한다.
  const keyword = deferredQuery.trim().toLowerCase();
  const visible = useMemo(() => {
    return indexedNotes.filter((item) => {
      if (subjectFilter === 'none') {
        if (item.subject !== null) return false;
      } else if (subjectFilter !== 'all') {
        if (item.subject?.id !== subjectFilter) return false;
      }
      if (!keyword) return true;
      return (
        item.titleLower.includes(keyword) ||
        item.bodyLower.includes(keyword) ||
        item.subjectLower.includes(keyword)
      );
    });
  }, [indexedNotes, keyword, subjectFilter]);

  const activeSubjectId =
    subjectFilter !== 'all' && subjectFilter !== 'none' ? subjectFilter : null;

  const visibleIds = useMemo(() => visible.map((item) => item.note.id), [visible]);
  const selectedVisibleIds = visibleIds.filter((id) => multi.isSelected(id));
  const isSelecting = visibleIds.length > 0 && (multi.active || selectedVisibleIds.length > 0);
  const activePreview = useMemo(() => {
    if (!isWideWeb || visible.length === 0) return null;
    return visible.find((item) => item.note.id === previewId) ?? visible[0];
  }, [isWideWeb, previewId, visible]);

  async function deleteSelected() {
    if (selectedVisibleIds.length === 0) return;
    const count = selectedVisibleIds.length;
    const ok = await confirm({
      title: `메모 ${count}개를 삭제할까요?`,
      message: '선택한 메모는 삭제 후 다시 복구할 수 없습니다.',
      confirmLabel: `${count}개 삭제`,
    });
    if (!ok) return;
    setBulkError(null);
    try {
      await removeMany.mutateAsync(selectedVisibleIds);
      multi.clear();
    } catch (e) {
      setBulkError(errorMessage(e));
    }
  }

  return (
    <Screen
      title="메모"
      wide={isWideWeb}
      onRefresh={() => notes.refetch()}
      action={
        <SelectionHeaderActions
          selecting={isSelecting}
          canSelect={visibleIds.length > 0}
          addLabel="새 메모"
          onAdd={() =>
            activeSubjectId
              ? router.push({ pathname: '/note/[id]', params: { id: 'new', subjectId: activeSubjectId } })
              : router.push('/note/new')
          }
          onStartSelect={() => {
            setBulkError(null);
            multi.enter();
          }}
          onCancelSelect={() => {
            multi.clear();
            setBulkError(null);
          }}
        />
      }
      overlay={
        isSelecting ? (
          <SelectionBar
            count={selectedVisibleIds.length}
            totalCount={visibleIds.length}
            deleting={removeMany.isPending}
            onSelectAll={() => multi.selectAll(visibleIds)}
            onDeselectAll={() => {
              multi.deselectAll();
              setBulkError(null);
            }}
            onClear={() => {
              multi.clear();
              setBulkError(null);
            }}
            onDelete={deleteSelected}
          />
        ) : undefined
      }>
      {all.length > 0 ? (
        <TextField
          inputRef={searchRef}
          label="검색"
          leftIcon={<Search size={16} color={theme.textSecondary} strokeWidth={1.9} />}
          value={query}
          onChangeText={setQuery}
          placeholder="제목, 내용, 과목명으로 찾기"
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      ) : null}

      <SubjectFilterBar
        subjects={subjectList}
        value={subjectFilter}
        onChange={setSubjectFilter}
        totalCount={all.length}
        unassignedCount={unassignedCount}
        countsBySubject={countsBySubject}
      />

      {bulkError ? (
        <ThemedText type="small" themeColor="danger">
          {bulkError}
        </ThemedText>
      ) : null}

      <ListStatus
        loading={notes.isPending}
        error={notes.error}
        empty={visible.length === 0}
        emptyText={
          keyword
            ? `"${query.trim()}"이(가) 들어 있는 메모가 없습니다.`
            : subjectFilter === 'none'
              ? '과목이 연결되지 않은 메모가 없습니다.'
              : activeSubjectId
                ? `"${subjectById.get(activeSubjectId)?.name ?? '선택한 과목'}"에 연결된 메모가 없습니다. "새 메모"를 눌러 첫 메모를 남겨 보세요.`
                : '아직 메모가 없습니다. "새 메모"를 눌러 첫 메모를 남겨 보세요.'
        }
        onRetry={notes.refetch}
      />

      <View style={isWideWeb ? styles.splitWrap : styles.listCol}>
        <PanelTransition
          transitionKey={subjectFilter}
          staggerChildren
          style={isWideWeb ? styles.splitLeft : styles.listCol}>
          {visible.map(({ note, subject, plainBody, dateLabel }) => {
            const selected = multi.isSelected(note.id);
            const isPreviewed = isWideWeb && activePreview?.note.id === note.id;
            return (
              <Card
                key={note.id}
                selected={selected || isPreviewed}
                selecting={isSelecting}
                onPress={(e) => {
                  if (isSelecting) {
                    multi.handlePress(note.id, visibleIds, e);
                  } else if (hasSelectionModifier(e)) {
                    setBulkError(null);
                    multi.start(note.id);
                  } else if (isWideWeb) {
                    setPreviewId(note.id);
                  } else {
                    router.push(`/note/${note.id}`);
                  }
                }}
                onLongPress={() => {
                  setBulkError(null);
                  multi.start(note.id);
                }}>
                <View style={styles.header}>
                  {isSelecting ? <SelectionIndicator selected={selected} /> : null}
                  <ThemedText type="default" numberOfLines={1} style={styles.title}>
                    {note.title || '제목 없음'}
                  </ThemedText>
                  {note.pinned ? (
                    <View style={styles.pinnedBadge}>
                      <Pin size={12} color={theme.tint} strokeWidth={2} />
                      <ThemedText type="small" themeColor="tint">
                        고정
                      </ThemedText>
                    </View>
                  ) : null}
                </View>
                {plainBody ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={3}>
                    {plainBody}
                  </ThemedText>
                ) : null}
                <View style={styles.metaRow}>
                  {subject ? <SubjectBadge subject={subject} /> : null}
                  <ThemedText type="small" themeColor="textSecondary">
                    {dateLabel} · {plainBody.length}자
                  </ThemedText>
                </View>
              </Card>
            );
          })}
        </PanelTransition>

        {isWideWeb && activePreview ? (
          <View style={styles.splitRight}>
            <PanelTransition transitionKey={activePreview.note.id}>
            <Card style={styles.previewCard}>
              <View style={styles.previewHeader}>
                <View style={{ flex: 1, gap: 4 }}>
                  <ThemedText type="default" selectable style={styles.previewTitle}>
                    {activePreview.note.title || '제목 없음'}
                  </ThemedText>
                  <View style={styles.metaRow}>
                    {activePreview.subject ? <SubjectBadge subject={activePreview.subject} /> : null}
                    <ThemedText type="small" themeColor="textSecondary">
                      {activePreview.dateLabel} · {activePreview.plainBody.length}자
                    </ThemedText>
                  </View>
                </View>
                <Button
                  label="편집 열기"
                  icon={(color) => <Edit3 size={14} color={color} strokeWidth={2} />}
                  size="small"
                  onPress={() => router.push(`/note/${activePreview.note.id}`)}
                />
              </View>
              <View style={[styles.previewDivider, { backgroundColor: theme.border }]} />
              <ThemedText type="default" selectable style={styles.previewBody}>
                {activePreview.plainBody || '내용이 비어 있습니다. "편집 열기"를 눌러 작성해 보세요.'}
              </ThemedText>
            </Card>
            </PanelTransition>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  listCol: {
    gap: Spacing.two,
  },
  splitWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
  },
  splitLeft: {
    width: 360,
    gap: Spacing.two,
  },
  splitRight: {
    flex: 1,
    minWidth: 0,
    ...(Platform.OS === 'web' ? ({ position: 'sticky', top: 24 } as unknown as ViewStyle) : null),
  },
  previewCard: {
    minHeight: 480,
    gap: Spacing.three,
  },
  previewDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  previewTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  previewBody: {
    lineHeight: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flex: 1,
    fontWeight: 700,
  },
  pinnedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
