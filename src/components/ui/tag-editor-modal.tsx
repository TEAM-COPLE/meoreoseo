import { useEffect, useId, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from '@/components/ui/glass-surface';
import { Spacing } from '@/constants/theme';
import { useDeleteTag, useSaveTag, type Tag } from '@/hooks/use-tags';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { confirm, errorMessage } from '@/lib/format';
import { isHexColor, MAX_TAG_NAME, TAG_COLOR_KEYS, tagColorValue } from '@/lib/tags';

import { Button } from './button';
import { ColorPickerField } from './color-picker-modal';
import { TextField } from './text-field';

export type TagEditorResult =
  | { kind: 'saved'; tag: Tag }
  | { kind: 'deleted'; id: string }
  | { kind: 'cancel' };

export type TagEditorOptions = {
  /** null 이면 새 태그 추가, 있으면 해당 태그 수정 */
  tag: Tag | null;
  /** 이미 다른 태그가 쓰는 색 (새 태그 기본색 고를 때 참고) */
  usedColors: readonly string[];
};

type ActiveTagEditor = {
  id: number;
  tag: Tag | null;
  usedColors: readonly string[];
  resolve: (result: TagEditorResult) => void;
};

let nextEditorId = 1;
let activeEditor: ActiveTagEditor | null = null;
const overlaySlotStack: string[] = [];
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 새 태그 추가 · 기존 태그 수정 팝업을 띄우고 결과를 돌려준다.
 * FormModal 안이면 오버레이 슬롯에서, 아니면 루트 Modal 에서 띄운다.
 */
export function openTagEditor(options: TagEditorOptions): Promise<TagEditorResult> {
  Keyboard.dismiss();

  if (activeEditor) {
    activeEditor.resolve({ kind: 'cancel' });
    activeEditor = null;
  }

  return new Promise<TagEditorResult>((resolve) => {
    activeEditor = {
      id: nextEditorId++,
      tag: options.tag,
      usedColors: options.usedColors,
      resolve,
    };
    notify();
  });
}

function finishEditor(result: TagEditorResult) {
  if (!activeEditor) return;
  const current = activeEditor;
  activeEditor = null;
  notify();
  current.resolve(result);
}

/** 열려 있는 태그 편집 팝업을 취소로 닫는다. 닫을 창이 있었으면 true. */
export function dismissActiveTagEditor(): boolean {
  if (!activeEditor) return false;
  finishEditor({ kind: 'cancel' });
  return true;
}

/** 루트 레이아웃(_layout.tsx)에 한 번만 두는 태그 편집 팝업 호스트. */
export function TagEditorRootHost() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return subscribe(() => setTick((t) => t + 1));
  }, []);

  if (!activeEditor || overlaySlotStack.length > 0) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => finishEditor({ kind: 'cancel' })}>
      <TagEditorBackdrop key={activeEditor.id} editor={activeEditor} />
    </Modal>
  );
}

/**
 * FormModal 처럼 이미 Modal 을 띄운 화면 안에서 태그 편집 팝업을 겹쳐 띄우기 위한 슬롯.
 */
export function TagEditorOverlaySlot() {
  const slotId = useId();
  const [, setTick] = useState(0);

  useEffect(() => {
    overlaySlotStack.push(slotId);
    const unsub = subscribe(() => setTick((t) => t + 1));
    notify();
    return () => {
      unsub();
      const idx = overlaySlotStack.lastIndexOf(slotId);
      if (idx !== -1) overlaySlotStack.splice(idx, 1);
      notify();
    };
  }, [slotId]);

  const topSlot = overlaySlotStack[overlaySlotStack.length - 1];
  if (!activeEditor || topSlot !== slotId) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlaySlot]} pointerEvents="box-none">
      <TagEditorBackdrop key={activeEditor.id} editor={activeEditor} />
    </View>
  );
}

function TagEditorBackdrop({ editor }: { editor: ActiveTagEditor }) {
  const theme = useTheme();
  const { resolvedScheme: scheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const glassDialog = isGlass ? getGlassSurfaceStyle(scheme, 'modal') : null;
  const save = useSaveTag();
  const remove = useDeleteTag();
  const { tag, usedColors } = editor;

  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState<string>(() => {
    if (tag) {
      if (isHexColor(tag.color)) return tag.color.toUpperCase();
      if ((TAG_COLOR_KEYS as string[]).includes(tag.color)) return tag.color;
      return tagColorValue(tag.color, scheme);
    }
    const usedHex = new Set(usedColors.map((c) => tagColorValue(c, scheme).toUpperCase()));
    const fallbackKey =
      TAG_COLOR_KEYS.find((key) => !usedHex.has(tagColorValue(key, scheme).toUpperCase())) ??
      'blue';
    return tagColorValue(fallbackKey, scheme);
  });
  const [error, setError] = useState<string | null>(null);

  const busy = save.isPending || remove.isPending;

  async function submit() {
    if (!name.trim()) {
      setError('태그 이름을 입력해 주세요.');
      return;
    }
    setError(null);
    try {
      const saved = await save.mutateAsync({
        id: tag?.id,
        name,
        color,
      });
      finishEditor({ kind: 'saved', tag: saved });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteTag() {
    if (!tag) return;
    const ok = await confirm({
      title: `'${tag.name}' 태그를 지울까요?`,
      message: '이 태그가 붙은 할 일과 일정은 그대로 남고, 태그만 빠집니다.',
      confirmLabel: '삭제',
    });
    if (!ok) return;
    setError(null);
    try {
      await remove.mutateAsync(tag.id);
      finishEditor({ kind: 'deleted', id: tag.id });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[
        styles.backdrop,
        {
          backgroundColor: getModalBackdropColor(scheme, isGlass, 0.64),
          paddingTop: insets.top + Spacing.three,
          paddingBottom: insets.bottom + Spacing.three,
        },
      ]}>
      <GlassModalBackdrop />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="태그 편집 창 닫기"
        style={StyleSheet.absoluteFill}
        onPress={() => {
          if (!busy) finishEditor({ kind: 'cancel' });
        }}
      />

      <View
        accessibilityViewIsModal
        style={[
          styles.dialog,
          glassDialog,
          !isGlass && {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
          !isGlass &&
            scheme === 'light' && {
              shadowColor: '#0F172A',
              shadowOpacity: 0.14,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 10 },
            },
        ]}>
        <GlassEffectLayer borderRadius={22} variant="modal" />
        <ThemedText accessibilityRole="header" style={styles.title}>
          {tag ? '태그 수정' : '새 태그'}
        </ThemedText>

        <ScrollView
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.body}
          style={styles.scroll}>
          <TextField
            label="태그 이름"
            value={name}
            onChangeText={(text) => {
              setName(text);
              setError(null);
            }}
            placeholder="예: 회사, 공부, 운동"
            maxLength={MAX_TAG_NAME}
            returnKeyType="done"
            onSubmitEditing={() => Keyboard.dismiss()}
          />
          <ColorPickerField
            label="태그 색상"
            popupTitle="태그 색상"
            value={color}
            onChange={(nextHex) => {
              setColor(nextHex);
              setError(null);
            }}
          />
          {error ? (
            <ThemedText type="small" themeColor="danger">
              {error}
            </ThemedText>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {tag ? (
            <Button
              label="삭제"
              variant="danger"
              onPress={deleteTag}
              loading={remove.isPending}
              disabled={save.isPending}
            />
          ) : null}
          <View style={styles.spacer} />
          <Button
            label="취소"
            variant="secondary"
            onPress={() => finishEditor({ kind: 'cancel' })}
            disabled={busy}
          />
          <Button
            label={tag ? '저장' : '추가'}
            onPress={submit}
            loading={save.isPending}
            disabled={remove.isPending}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  overlaySlot: {
    zIndex: 80,
    elevation: 18,
  },
  backdrop: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.64)',
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.three,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  scroll: {
    flexGrow: 0,
  },
  body: {
    gap: Spacing.three,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  spacer: {
    flex: 1,
  },
});
