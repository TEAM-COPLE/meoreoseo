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
import { formatDate, todayISO, yearMonthOf } from '@/lib/dates';

import { Button } from './button';
import { MonthCalendar } from './month-calendar';
import {
  AnimatedModalCard,
  MODAL_BACKDROP_ALPHA,
  MODAL_PADDING,
  MODAL_RADIUS,
  ModalHeader,
} from './themed-modal';

export type DatePickerResult =
  | { kind: 'select'; iso: string }
  | { kind: 'clear' }
  | { kind: 'cancel' };

export type DatePickerOptions = {
  /** 팝업 제목 (예: '마감일', '시작일', '날짜') */
  title: string;
  /** 현재 선택된 날짜 ('YYYY-MM-DD' 또는 null) */
  initialDate: string | null;
  /** true 면 '날짜 없음'으로 비우는 버튼을 함께 보여준다 */
  allowClear?: boolean;
  /** 비우기 버튼 글자 (기본: '날짜 없음') */
  clearLabel?: string;
};

type ActiveDatePicker = {
  id: number;
  title: string;
  initialDate: string | null;
  allowClear: boolean;
  clearLabel: string;
  resolve: (result: DatePickerResult) => void;
};

let nextPickerId = 1;
let activePicker: ActiveDatePicker | null = null;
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
 * 달력 날짜 선택 팝업을 띄우고 사용자의 선택을 돌려준다.
 * FormModal 안이면 오버레이 슬롯에서, 아니면 루트 Modal 에서 띄운다.
 */
export function openDatePicker(options: DatePickerOptions): Promise<DatePickerResult> {
  Keyboard.dismiss();

  if (activePicker) {
    activePicker.resolve({ kind: 'cancel' });
    activePicker = null;
  }

  return new Promise<DatePickerResult>((resolve) => {
    activePicker = {
      id: nextPickerId++,
      title: options.title,
      initialDate: options.initialDate,
      allowClear: options.allowClear ?? false,
      clearLabel: options.clearLabel ?? '날짜 없음',
      resolve,
    };
    notify();
  });
}

function finishPicker(result: DatePickerResult) {
  if (!activePicker) return;
  const current = activePicker;
  activePicker = null;
  notify();
  current.resolve(result);
}

/** 열려 있는 날짜 선택 팝업을 취소로 닫는다. 닫을 창이 있었으면 true. */
export function dismissActiveDatePicker(): boolean {
  if (!activePicker) return false;
  finishPicker({ kind: 'cancel' });
  return true;
}

/** 루트 레이아웃(_layout.tsx)에 한 번만 두는 날짜 선택 팝업 호스트. */
export function DatePickerRootHost() {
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
      <DatePickerBackdrop key={picker.id} picker={picker} />
    </Modal>
  );
}

/**
 * FormModal 처럼 이미 Modal 을 띄운 화면 안에서 날짜 선택 팝업을 겹쳐 띄우기 위한 슬롯.
 */
export function DatePickerOverlaySlot() {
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
      <DatePickerBackdrop key={picker.id} picker={picker} />
    </View>
  );
}

function DatePickerBackdrop({ picker }: { picker: ActiveDatePicker }) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState(() => yearMonthOf(picker.initialDate ?? todayISO()));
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
        accessibilityLabel="날짜 선택 창 닫기"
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
            picker.initialDate ? (
              <ThemedText type="smallBold" themeColor="tint">
                {formatDate(picker.initialDate)}
              </ThemedText>
            ) : undefined
          }
          onClose={() => finishPicker({ kind: 'cancel' })}
        />

        <MonthCalendar
          month={month}
          onChangeMonth={setMonth}
          selected={picker.initialDate}
          onSelect={(iso) => finishPicker({ kind: 'select', iso })}
        />

        <View style={styles.footer}>
          <Button
            label="오늘"
            variant="secondary"
            size="small"
            onPress={() => finishPicker({ kind: 'select', iso: todayISO() })}
          />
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
            label="닫기"
            variant="secondary"
            size="small"
            onPress={() => finishPicker({ kind: 'cancel' })}
          />
        </View>
      </AnimatedModalCard>
    </View>
  );
}

const styles = StyleSheet.create({
  overlaySlot: {
    zIndex: 93,
    elevation: 22,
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
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  spacer: {
    flex: 1,
  },
});
