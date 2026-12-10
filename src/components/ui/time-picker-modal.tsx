import { useEffect, useId, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from '@/components/ui/glass-surface';
import { Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import { Button } from './button';
import { TimeDialPicker } from './time-dial-picker';

export type TimePickerResult =
  | { kind: 'select'; hour: number; minute: number }
  | { kind: 'clear' }
  | { kind: 'cancel' };

export type TimePickerOptions = {
  /** 팝업 제목 (예: '시작 시간', '종료 시간') */
  title: string;
  /** 시작 시 (0 ~ 23) */
  initialHour: number;
  /** 시작 분 (0 ~ 59) */
  initialMinute: number;
  /** true 면 시간 비우기 버튼을 함께 보여준다 */
  allowClear?: boolean;
  /** 비우기 버튼 글자 (기본: '비우기') */
  clearLabel?: string;
};

type ActiveTimePicker = {
  id: number;
  title: string;
  initialHour: number;
  initialMinute: number;
  allowClear: boolean;
  clearLabel: string;
  resolve: (result: TimePickerResult) => void;
};

let nextPickerId = 1;
let activePicker: ActiveTimePicker | null = null;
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

function formatKoreanAnd24(hour: number, minute: number): string {
  const period = hour < 12 ? '오전' : '오후';
  const h12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  const mm = String(minute).padStart(2, '0');
  const hh24 = String(hour).padStart(2, '0');
  return `${period} ${h12}:${mm} (${hh24}:${mm})`;
}

/**
 * 시간 다이얼 팝업을 띄우고 사용자의 선택을 돌려준다.
 * FormModal 안이면 오버레이 슬롯에서, 아니면 루트 Modal 에서 띄운다.
 */
export function openTimePicker(options: TimePickerOptions): Promise<TimePickerResult> {
  Keyboard.dismiss();

  if (activePicker) {
    activePicker.resolve({ kind: 'cancel' });
    activePicker = null;
  }

  return new Promise<TimePickerResult>((resolve) => {
    activePicker = {
      id: nextPickerId++,
      title: options.title,
      initialHour: options.initialHour,
      initialMinute: options.initialMinute,
      allowClear: options.allowClear ?? false,
      clearLabel: options.clearLabel ?? '비우기',
      resolve,
    };
    notify();
  });
}

function finishPicker(result: TimePickerResult) {
  if (!activePicker) return;
  const current = activePicker;
  activePicker = null;
  notify();
  current.resolve(result);
}

/** 열려 있는 시간 선택 팝업을 취소로 닫는다. 닫을 창이 있었으면 true. */
export function dismissActiveTimePicker(): boolean {
  if (!activePicker) return false;
  finishPicker({ kind: 'cancel' });
  return true;
}

/** 루트 레이아웃(_layout.tsx)에 한 번만 두는 시간 선택 팝업 호스트. */
export function TimePickerRootHost() {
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
      <TimePickerBackdrop key={activePicker.id} picker={activePicker} />
    </Modal>
  );
}

/**
 * FormModal 처럼 이미 Modal 을 띄운 화면 안에서 시간 선택 팝업을 겹쳐 띄우기 위한 슬롯.
 */
export function TimePickerOverlaySlot() {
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
      <TimePickerBackdrop key={activePicker.id} picker={activePicker} />
    </View>
  );
}

function TimePickerBackdrop({ picker }: { picker: ActiveTimePicker }) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [hour, setHour] = useState(picker.initialHour);
  const [minute, setMinute] = useState(picker.initialMinute);
  const glassDialog = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;

  return (
    <View
      style={[
        styles.backdrop,
        {
          backgroundColor: getModalBackdropColor(resolvedScheme, isGlass, 0.64),
          paddingTop: insets.top + Spacing.three,
          paddingBottom: insets.bottom + Spacing.three,
        },
      ]}>
      <GlassModalBackdrop />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="시간 선택 창 닫기"
        style={StyleSheet.absoluteFill}
        onPress={() => finishPicker({ kind: 'cancel' })}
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
            resolvedScheme === 'light' && {
              shadowColor: '#0F172A',
              shadowOpacity: 0.14,
              shadowRadius: 24,
              shadowOffset: { width: 0, height: 10 },
            },
        ]}>
        <GlassEffectLayer borderRadius={22} variant="modal" />
        <View style={styles.dialogHeader}>
          <ThemedText accessibilityRole="header" style={styles.dialogTitle}>
            {picker.title}
          </ThemedText>
          <ThemedText type="smallBold" themeColor="tint" style={styles.previewText}>
            {formatKoreanAnd24(hour, minute)}
          </ThemedText>
        </View>

        <TimeDialPicker
          hour={hour}
          minute={minute}
          onChange={(nextHour, nextMinute) => {
            setHour(nextHour);
            setMinute(nextMinute);
          }}
        />

        <View style={styles.footer}>
          {picker.allowClear ? (
            <Button
              label={picker.clearLabel}
              variant="secondary"
              size="small"
              onPress={() => finishPicker({ kind: 'clear' })}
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
            onPress={() => finishPicker({ kind: 'select', hour, minute })}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlaySlot: {
    zIndex: 92,
    elevation: 21,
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
    maxWidth: 400,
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
  previewText: {
    fontVariant: ['tabular-nums'],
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
