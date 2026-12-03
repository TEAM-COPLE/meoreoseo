import { Palette, X } from 'lucide-react-native';
import { useEffect, useId, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RgbColorWheel } from '@/components/study/rgb-color-wheel';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { isHexColor, tagColorValue } from '@/lib/tags';

import { Button } from './button';

export type ColorPickerResult =
  | { kind: 'select'; hex: string }
  | { kind: 'reset' }
  | { kind: 'cancel' };

export type ColorPickerOptions = {
  /** 팝업 제목 (예: '일정 색상', '태그 색상', '과목 색상') */
  title: string;
  /** 시작 색 (#RRGGBB 또는 태그 색 이름) */
  initialColor: string;
  /** true 면 '기본색'으로 초기화하는 버튼을 함께 보여준다 */
  allowReset?: boolean;
  /** 초기화 버튼 글자 (기본: '기본색') */
  resetLabel?: string;
};

type ActiveColorPicker = {
  id: number;
  title: string;
  initialColor: string;
  allowReset: boolean;
  resetLabel: string;
  resolve: (result: ColorPickerResult) => void;
};

let nextPickerId = 1;
let activePicker: ActiveColorPicker | null = null;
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
 * RGB 컬러 휠 팝업을 띄우고 사용자의 선택을 돌려준다.
 * FormModal 안이면 오버레이 슬롯에서, 아니면 루트 Modal 에서 띄워 iOS 중첩 Modal 충돌을 피한다.
 */
export function openColorPicker(options: ColorPickerOptions): Promise<ColorPickerResult> {
  Keyboard.dismiss();

  if (activePicker) {
    activePicker.resolve({ kind: 'cancel' });
    activePicker = null;
  }

  return new Promise<ColorPickerResult>((resolve) => {
    activePicker = {
      id: nextPickerId++,
      title: options.title,
      initialColor: options.initialColor,
      allowReset: options.allowReset ?? false,
      resetLabel: options.resetLabel ?? '기본색',
      resolve,
    };
    notify();
  });
}

function finishPicker(result: ColorPickerResult) {
  if (!activePicker) return;
  const current = activePicker;
  activePicker = null;
  notify();
  current.resolve(result);
}

/** 열려 있는 색상 선택 팝업을 취소로 닫는다. 닫을 창이 있었으면 true. */
export function dismissActiveColorPicker(): boolean {
  if (!activePicker) return false;
  finishPicker({ kind: 'cancel' });
  return true;
}

/** 루트 레이아웃(_layout.tsx)에 한 번만 두는 색상 선택 팝업 호스트. */
export function ColorPickerRootHost() {
  const [, setTick] = useState(0);

  useEffect(() => {
    return subscribe(() => setTick((t) => t + 1));
  }, []);

  if (!activePicker || overlaySlotStack.length > 0) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => finishPicker({ kind: 'cancel' })}>
      <ColorPickerBackdrop picker={activePicker} />
    </Modal>
  );
}

/**
 * FormModal 처럼 이미 Modal 을 띄운 화면 안에서 색상 팝업을 겹쳐 띄우기 위한 슬롯.
 */
export function ColorPickerOverlaySlot() {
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
  if (!activePicker || topSlot !== slotId) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlaySlot]} pointerEvents="box-none">
      <ColorPickerBackdrop picker={activePicker} />
    </View>
  );
}

function ColorPickerBackdrop({ picker }: { picker: ActiveColorPicker }) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const initialHex = tagColorValue(picker.initialColor, scheme);
  const [draftHex, setDraftHex] = useState(initialHex);
  const [draggingColor, setDraggingColor] = useState(false);

  return (
    <View
      style={[
        styles.backdrop,
        {
          paddingTop: insets.top + Spacing.three,
          paddingBottom: insets.bottom + Spacing.three,
        },
      ]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="색상 선택 창 닫기"
        style={StyleSheet.absoluteFill}
        onPress={() => finishPicker({ kind: 'cancel' })}
      />

      <View
        accessibilityViewIsModal
        style={[
          styles.dialog,
          {
            backgroundColor: theme.backgroundElement,
            borderColor: theme.border,
          },
        ]}>
        <View style={styles.dialogHeader}>
          <ThemedText accessibilityRole="header" style={styles.dialogTitle}>
            {picker.title}
          </ThemedText>
          <View
            style={[
              styles.headerSwatch,
              { backgroundColor: draftHex, borderColor: theme.border },
            ]}
          />
        </View>

        <ScrollView
          scrollEnabled={!draggingColor}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.dialogBody}
          style={styles.dialogScroll}>
          <RgbColorWheel
            key={picker.id}
            value={initialHex}
            onDragChange={setDraggingColor}
            onChange={setDraftHex}
          />
        </ScrollView>

        <View style={styles.footer}>
          {picker.allowReset ? (
            <Button
              label={picker.resetLabel}
              variant="secondary"
              size="small"
              onPress={() => finishPicker({ kind: 'reset' })}
            />
          ) : null}
          <View style={styles.spacer} />
          <Button
            label="취소"
            variant="secondary"
            onPress={() => finishPicker({ kind: 'cancel' })}
          />
          <Button
            label="적용"
            onPress={() => finishPicker({ kind: 'select', hex: draftHex })}
          />
        </View>
      </View>
    </View>
  );
}

/**
 * 일정 · 태그 · 과목 양식에서 공통으로 쓰는 색상 선택 입력 칸.
 * 누르면 RGB 컬러 피커 팝업이 열린다.
 */
export function ColorPickerField({
  label,
  popupTitle,
  value,
  fallbackColor,
  placeholder = '기본색',
  allowReset = false,
  resetLabel = '기본색',
  onChange,
  onReset,
}: {
  label: string;
  popupTitle: string;
  /** 현재 색 (#RRGGBB 또는 색 이름). null 이면 기본색 상태 */
  value: string | null;
  /** value 가 null 일 때 팝업을 열 기본 시작 색 */
  fallbackColor?: string;
  /** value 가 null 일 때 표시할 안내 문구 */
  placeholder?: string;
  /** true 면 초기화 버튼과 팝업 내 기본색 버튼을 함께 제공 */
  allowReset?: boolean;
  resetLabel?: string;
  onChange: (hex: string) => void;
  onReset?: () => void;
}) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const resolved = value ? tagColorValue(value, scheme) : null;
  const startColor =
    resolved ??
    fallbackColor ??
    (isHexColor(theme.tint) ? theme.tint.toUpperCase() : '#3B5BDB');

  async function handleOpen() {
    const res = await openColorPicker({
      title: popupTitle,
      initialColor: startColor,
      allowReset: allowReset && value !== null,
      resetLabel,
    });
    if (res.kind === 'select') {
      onChange(res.hex);
    } else if (res.kind === 'reset') {
      onReset?.();
    }
  }

  return (
    <View style={styles.fieldWrap}>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>

      <View style={styles.fieldRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} 선택`}
          onPress={handleOpen}
          style={({ pressed }) => [
            styles.fieldButton,
            {
              backgroundColor: theme.backgroundElement,
              borderColor: theme.border,
              opacity: pressed ? 0.78 : 1,
            },
          ]}>
          <View
            style={[
              styles.fieldDot,
              resolved
                ? { backgroundColor: resolved, borderColor: 'transparent' }
                : { backgroundColor: 'transparent', borderColor: theme.textSecondary },
            ]}
          />
          <ThemedText
            type="default"
            themeColor={resolved ? 'text' : 'textSecondary'}
            numberOfLines={1}
            style={styles.fieldText}>
            {resolved ?? placeholder}
          </ThemedText>
          <View style={styles.fieldAction}>
            <Palette size={15} color={theme.textSecondary} strokeWidth={1.9} />
            <ThemedText type="small" themeColor="textSecondary">
              {resolved ? '변경' : '선택'}
            </ThemedText>
          </View>
        </Pressable>

        {allowReset && value !== null && onReset ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label} 초기화`}
            hitSlop={8}
            onPress={onReset}
            style={({ pressed }) => [styles.clearButton, { opacity: pressed ? 0.7 : 1 }]}>
            <X size={14} color={theme.textSecondary} strokeWidth={2} />
            <ThemedText type="small" themeColor="textSecondary">
              {resetLabel}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlaySlot: {
    zIndex: 90,
    elevation: 20,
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
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerSwatch: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
  },
  dialogScroll: {
    flexGrow: 0,
  },
  dialogBody: {
    paddingBottom: Spacing.one,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  spacer: {
    flex: 1,
  },
  fieldWrap: {
    gap: Spacing.one,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  fieldButton: {
    flex: 1,
    minHeight: 46,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  fieldDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
  },
  fieldText: {
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  fieldAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  clearButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
});
