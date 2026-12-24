import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, Pin, PinOff, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NoteRichEditor } from '@/components/note-rich-editor';
import { SubjectPickerRow } from '@/components/subject-tag';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { GlassBackdrop } from '@/components/ui/glass-surface';
import { NoteSkeleton } from '@/components/ui/loading-animation';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useNote, type Note } from '@/hooks/use-notes';
import { useStudySubjects } from '@/hooks/use-study';
import { useTheme } from '@/hooks/use-theme';
import { confirm } from '@/lib/format';
import { createNoteAutosaver, type NoteDraft, type SaveStatus } from '@/lib/note-autosave';
import { notePlainText } from '@/lib/note-rich-text';
import { requestAppTab } from '@/lib/tab-navigation';

const STATUS_LABELS: Record<SaveStatus, string> = {
  idle: '',
  dirty: '저장 전',
  saving: '저장 중…',
  saved: '저장됨',
  error: '저장 실패',
};

/** 메모 목록(메모 탭)으로 돌아간다. 이 화면을 주소로 바로 연 경우에는 목록을 새로 연다. */
function leave() {
  requestAppTab('/notes');
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/notes');
  }
}

/**
 * 메모장 화면. 주소는 /note/<메모 id> 이고, 새 메모는 /note/new 다.
 * 여기서는 메모를 불러오기만 하고, 실제 편집은 아래 NoteEditor 가 맡는다.
 */
export default function NoteScreen() {
  const { id, t, subjectId } = useLocalSearchParams<{
    id: string | string[];
    t?: string;
    subjectId?: string | string[];
  }>();
  const rawId = Array.isArray(id) ? id[0] : id;
  const initialSubjectId = (Array.isArray(subjectId) ? subjectId[0] : subjectId) || null;
  const isPreview = !rawId || rawId.startsWith('preview-');
  const isNew = rawId === 'new';
  const note = useNote(isNew || isPreview ? null : rawId);

  if (isPreview) return <Redirect href="/notes" />;
  if (isNew) {
    return (
      <NoteEditor
        key={`new-${t ?? ''}-${initialSubjectId ?? ''}`}
        initial={null}
        defaultSubjectId={initialSubjectId}
      />
    );
  }

  if (note.isPending) {
    return <NoteSkeleton />;
  }
  if (note.error) {
    return (
      <Message text="메모를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.">
        <Button label="다시 시도" variant="secondary" onPress={() => note.refetch()} />
        <Button label="목록으로" variant="secondary" onPress={leave} />
      </Message>
    );
  }
  if (!note.data) {
    return (
      <Message text="메모를 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.">
        <Button label="목록으로" variant="secondary" onPress={leave} />
      </Message>
    );
  }
  return <NoteEditor key={note.data.id} initial={note.data} />;
}

function NoteEditor({
  initial,
  defaultSubjectId = null,
}: {
  initial: Note | null;
  defaultSubjectId?: string | null;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const subjects = useStudySubjects();

  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [subjectId, setSubjectId] = useState<string | null>(
    initial?.subject_id ?? defaultSubjectId,
  );
  const draftRef = useRef<NoteDraft>({
    title: initial?.title ?? '',
    body: initial?.body ?? '',
    pinned: initial?.pinned ?? false,
    subject_id: initial?.subject_id ?? defaultSubjectId,
  });
  const [status, setStatus] = useState<SaveStatus>(initial ? 'saved' : 'idle');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // 자동 저장기는 화면이 열려 있는 동안 하나만 만들어 계속 쓴다.
  const [saver] = useState(() =>
    createNoteAutosaver(
      initial?.id ?? null,
      setStatus,
      initial
        ? {
            title: initial.title,
            body: initial.body,
            pinned: initial.pinned,
            subject_id: initial.subject_id ?? null,
          }
        : null,
    ),
  );

  // 화면을 떠나거나 앱이 백그라운드로 갈 때 아직 저장하지 않은 내용이 있으면 바로 저장한다.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        saver.flush();
      }
    });
    const onWebHide = () => {
      saver.flush();
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('pagehide', onWebHide);
      window.addEventListener('beforeunload', onWebHide);
    }
    return () => {
      sub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onWebHide);
        window.removeEventListener('beforeunload', onWebHide);
      }
      saver.flush();
    };
  }, [saver]);

  /** 바뀐 값만 받아 화면에 반영하고, 전체 내용을 자동 저장기에 넘긴다. */
  function change(next: Partial<NoteDraft>) {
    const merged: NoteDraft = { ...draftRef.current, ...next };
    draftRef.current = merged;
    if (next.title !== undefined) setTitle(next.title);
    if (next.body !== undefined) setBody(next.body);
    if (next.pinned !== undefined) setPinned(next.pinned);
    if (next.subject_id !== undefined) setSubjectId(next.subject_id);
    saver.schedule(merged);
  }

  async function deleteNote() {
    // 아무것도 적지 않은 새 메모는 물어보지 않고 그냥 닫는다.
    const untouched =
      initial === null &&
      !draftRef.current.title.trim() &&
      !notePlainText(draftRef.current.body).trim();
    if (
      !untouched &&
      !(await confirm({
        title: '메모를 삭제할까요?',
        message: '삭제된 메모는 다시 복구할 수 없습니다.',
        confirmLabel: '삭제',
      }))
    ) {
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const message = await saver.remove();
    if (message) {
      setDeleteError('삭제하지 못했습니다. 다시 시도해 주세요.');
      setDeleting(false);
    } else {
      leave();
    }
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.root, { backgroundColor: theme.background }]}>
      <GlassBackdrop />
      <View
        style={[
          styles.column,
          { paddingTop: insets.top + Spacing.two, paddingBottom: insets.bottom + Spacing.two },
        ]}>
        <View style={styles.bar}>
          <Button
            label="목록"
            icon={(color) => <ChevronLeft size={15} color={color} strokeWidth={2.2} />}
            variant="secondary"
            size="small"
            onPress={leave}
          />

          <View style={styles.status}>
            <ThemedText
              type="small"
              themeColor={status === 'error' ? 'danger' : 'textSecondary'}
              numberOfLines={1}>
              {/* 저장에 실패했을 때는 좁은 화면에서도 잘리지 않게 글자 수를 뺀다. */}
              {status === 'error'
                ? STATUS_LABELS.error
                : [STATUS_LABELS[status], `${notePlainText(body).length}자`]
                    .filter(Boolean)
                    .join(' · ')}
            </ThemedText>
            {status === 'error' ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => saver.flush()}>
                <ThemedText type="small" themeColor="tint">
                  다시 시도
                </ThemedText>
              </Pressable>
            ) : null}
          </View>

          <Button
            label={pinned ? '고정 해제' : '고정'}
            icon={(color) =>
              pinned ? (
                <PinOff size={14} color={color} strokeWidth={2} />
              ) : (
                <Pin size={14} color={color} strokeWidth={2} />
              )
            }
            variant="secondary"
            size="small"
            onPress={() => change({ pinned: !pinned })}
          />
          <Button
            label="삭제"
            icon={(color) => <Trash2 size={14} color={color} strokeWidth={2} />}
            variant="danger"
            size="small"
            onPress={deleteNote}
            loading={deleting}
          />
        </View>

        {deleteError ? (
          <ThemedText type="small" themeColor="danger">
            {deleteError}
          </ThemedText>
        ) : null}

        <TextInput
          accessibilityLabel="제목"
          value={title}
          onChangeText={(text) => change({ title: text })}
          placeholder="제목"
          placeholderTextColor={theme.textSecondary}
          maxLength={200}
          style={[styles.title, { color: theme.text }]}
        />
        <SubjectPickerRow
          subjects={subjects.data ?? []}
          value={subjectId}
          onChange={(nextSubjectId) => change({ subject_id: nextSubjectId })}
        />
        <NoteRichEditor
          initialBody={initial?.body ?? ''}
          placeholder="여기에 적어 보세요. 입력을 멈추면 자동으로 저장됩니다."
          autoFocus={initial === null}
          onChangeBody={(nextBody) => change({ body: nextBody })}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

/** 불러오는 중이거나 문제가 있을 때 화면 가운데에 보여주는 안내. */
function Message({ text, children }: { text?: string; children?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.root, styles.message, { backgroundColor: theme.background }]}>
      {text ? (
        <ThemedText type="default" style={styles.centered}>
          {text}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    gap: Spacing.two,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  status: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    fontSize: 22,
    fontWeight: 700,
    paddingVertical: Spacing.two,
  },
  message: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  centered: {
    textAlign: 'center',
  },
});
