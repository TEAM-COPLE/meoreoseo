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
import { useClockFormat } from '@/hooks/use-clock-format';
import { useTheme, useThemeMode } from '@/hooks/use-theme';
import { formatClockTime } from '@/lib/clock-format';

import { Button } from './button';
import {
  AnimatedModalCard,
  MODAL_BACKDROP_ALPHA,
  MODAL_PADDING,
  MODAL_RADIUS,
  ModalHeader,
} from './themed-modal';
import { TimeDialPicker } from './time-dial-picker';

export type TimePickerResult =
  | { kind: 'select'; hour: number; minute: number }
  | { kind: 'clear' }
  | { kind: 'cancel' };

export type TimePickerOptions = {
  /** 팝업 제목 (예: '시작 시간', '종료 시간', '운동 시간') */
  title: string;
  /** 시작 시 (0 ~ 23) */
  initialHour: number;
  /** 시작 분 (0 ~ 59) */
  initialMinute: number;
  /** 'clock'(시각, 기본값) | 'duration'(소요 시간: 시간 · 분) */
  mode?: 'clock' | 'duration';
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
  mode: 'clock' | 'duration';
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

function formatDurationPreview(hour: number, minute: number): string {
  if (hour === 0) return `${minute}분`;
  if (minute === 0) return `${hour}시간`;
  return `${hour}시간 ${minute}분`;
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
      mode: options.mode ?? 'clock',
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
  // activePicker 를 그리는 중에 바로 읽으면, React Compiler 가 처음 값을 기억해 두고 계속 써서
  // 다음에 열 때도 앞의 내용이 나온다. 그래서 상태에 담아 두고 그 값으로 그린다.
  const [{ picker }, setShown] = useState(() => ({ picker: activePicker }));

  useEffect(() => {
    return subscribe(() => setShown({ picker: activePicker }));
  }, []);

  if (!picker || overlaySlotStack.length > 0) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={() => finishPicker({ kind: 'cancel' })}>
      <TimePickerBackdrop key={picker.id} picker={picker} />
    </Modal>
  );
}

/**
 * FormModal 처럼 이미 Modal 을 띄운 화면 안에서 시간 선택 팝업을 겹쳐 띄우기 위한 슬롯.
 */
export function TimePickerOverlaySlot() {
  const slotId = useId();
  const [{ picker }, setShown] = useState(() => ({ picker: activePicker }));

  useEffect(() => {
    overlaySlotStack.push(slotId);
    const unsub = subscribe(() => setShown({ picker: activePicker }));
    notify();
    return () => {
      unsub();
      const idx = overlaySlotStack.lastIndexOf(slotId);
      if (idx !== -1) overlaySlotStack.splice(idx, 1);
      notify();
    };
  }, [slotId]);

  const topSlot = overlaySlotStack[overlaySlotStack.length - 1];
  if (!picker || topSlot !== slotId) return null;

  return (
    <View style={[StyleSheet.absoluteFill, styles.overlaySlot]} pointerEvents="box-none">
      <TimePickerBackdrop key={picker.id} picker={picker} />
    </View>
  );
}

function TimePickerBackdrop({ picker }: { picker: ActiveTimePicker }) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const { format: clockFormat } = useClockFormat();
  const insets = useSafeAreaInsets();
  const [hour, setHour] = useState(picker.initialHour);
  const [minute, setMinute] = useState(picker.initialMinute);
  const glassDialog = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;

  return (
    <View
      style={[
        styles.backdrop,
        {
          backgroundColor: getModalBackdropColor(resolvedScheme, isGlass, MODAL_BACKDROP_ALPHA),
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

      <AnimatedModalCard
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
        <GlassEffectLayer borderRadius={MODAL_RADIUS} variant="modal" />
        <ModalHeader
          title={picker.title}
          right={
            <ThemedText type="smallBold" themeColor="tint" style={styles.previewText}>
              {picker.mode === 'duration'
                ? formatDurationPreview(hour, minute)
                : formatClockTime(hour, minute, clockFormat)}
            </ThemedText>
          }
          onClose={() => finishPicker({ kind: 'cancel' })}
        />

        <TimeDialPicker
          hour={hour}
          minute={minute}
          mode={picker.mode}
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
            disabled={picker.mode === 'duration' && hour === 0 && minute === 0}
            onPress={() => finishPicker({ kind: 'select', hour, minute })}
          />
        </View>
      </AnimatedModalCard>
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
    borderRadius: MODAL_RADIUS,
    borderWidth: 1,
    padding: MODAL_PADDING,
    gap: Spacing.three,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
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
