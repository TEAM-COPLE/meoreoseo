import type { PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import { Button } from './button';
import { ConfirmOverlaySlot, dismissActiveConfirm } from './confirm-modal';
import { DatePickerOverlaySlot, dismissActiveDatePicker } from './date-picker-modal';
import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from './glass-surface';
import { dismissActiveTagEditor, TagEditorOverlaySlot } from './tag-editor-modal';
import {
  AnimatedModalCard,
  MODAL_BACKDROP_ALPHA,
  MODAL_PADDING,
  MODAL_RADIUS,
  ModalHeader,
} from './themed-modal';
import { dismissActiveTimePicker, TimePickerOverlaySlot } from './time-picker-modal';

type Props = PropsWithChildren<{
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel?: string;
  submitting?: boolean;
  /** 넘기면 "삭제" 버튼이 함께 보인다 (수정할 때만 사용) */
  onDelete?: () => void;
  /** 저장 실패 등 보여줄 오류 문장 */
  error?: string | null;
  /** 내부 스크롤 허용 여부 (컬러 휠 등 드래그 중에는 false 로 잠근다) */
  scrollEnabled?: boolean;
}>;

/** 추가·수정 양식을 화면 위에 띄우는 통합 팝업 창. */
export function FormModal({
  title,
  onClose,
  onSubmit,
  submitLabel = '저장',
  submitting = false,
  onDelete,
  error,
  scrollEnabled = true,
  children,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={() => {
        if (dismissActiveConfirm()) return;
        if (dismissActiveDatePicker()) return;
        if (dismissActiveTimePicker()) return;
        if (dismissActiveTagEditor()) return;
        if (!submitting) onClose();
      }}>
      <View style={styles.modalRoot}>
        <KeyboardAvoidingView
          // 키보드가 올라오면 그만큼 아래를 비워 입력 칸이 가려지지 않게 한다.
          behavior="padding"
          style={[
            styles.backdrop,
            {
              backgroundColor: getModalBackdropColor(
                resolvedScheme,
                isGlass,
                MODAL_BACKDROP_ALPHA,
              ),
              paddingTop: insets.top + Spacing.three,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}>
          <GlassModalBackdrop />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="팝업 닫기"
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!submitting) onClose();
            }}
          />
          <AnimatedModalCard
            style={[
              styles.card,
              glassCard,
              !isGlass && { backgroundColor: theme.backgroundElement, borderColor: theme.border },
              !isGlass && resolvedScheme === 'light' && styles.cardShadowLight,
            ]}>
            <GlassEffectLayer borderRadius={MODAL_RADIUS} variant="modal" />
            <ModalHeader title={title} onClose={onClose} closeDisabled={submitting} />

            <ScrollView
              scrollEnabled={scrollEnabled}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
              style={styles.scroll}>
              {children}
            </ScrollView>

            {/* 양식이 길어도 바로 보이도록 스크롤 밖, 버튼 바로 위에 둔다. */}
            {error ? (
              <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
                {error}
              </ThemedText>
            ) : null}

            <View style={[styles.footer, { borderTopColor: theme.border }]}>
              {onDelete ? (
                <Button label="삭제" variant="danger" onPress={onDelete} disabled={submitting} />
              ) : null}
              <View style={styles.spacer} />
              <Button label="취소" variant="secondary" onPress={onClose} disabled={submitting} />
              <Button label={submitLabel} onPress={onSubmit} loading={submitting} />
            </View>
          </AnimatedModalCard>
        </KeyboardAvoidingView>
        <TagEditorOverlaySlot />
        <TimePickerOverlaySlot />
        <DatePickerOverlaySlot />
        <ConfirmOverlaySlot />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '100%',
    borderRadius: MODAL_RADIUS,
    borderWidth: 1,
    padding: MODAL_PADDING,
    gap: Spacing.three,
    overflow: 'hidden',
  },
  cardShadowLight: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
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
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  spacer: {
    flex: 1,
  },
});
