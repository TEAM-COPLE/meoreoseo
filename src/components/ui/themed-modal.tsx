import type { PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from './glass-surface';

type ThemedModalProps = PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  /** 카드 최대 너비 (기본 480, FormModal 과 동일) */
  maxWidth?: number;
  /** 바깥 배경을 탭했을 때 닫을지 여부 */
  dismissOnBackdrop?: boolean;
  /** 카드 추가 스타일 (padding/gap 등 필요 시 미세 조정) */
  cardStyle?: StyleProp<ViewStyle>;
}>;

/**
 * FormModal 과 완전히 동일한 글래스모피즘 · 일반 모드 팝업 셸.
 * - 글래스모피즘 모드: GlassModalBackdrop + getGlassSurfaceStyle('modal') + GlassEffectLayer
 * - 일반 모드: theme.backgroundElement + theme.border + 라이트 모드 그림자
 * - KeyboardAvoidingView + SafeAreaInsets 기본 적용
 */
export function ThemedModal({
  visible,
  onClose,
  maxWidth = 480,
  dismissOnBackdrop = false,
  cardStyle,
  children,
}: ThemedModalProps) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;

  if (!visible) return null;

  const cardElement = (
    <View
      accessibilityViewIsModal
      style={[
        styles.card,
        { maxWidth },
        glassCard,
        !isGlass && {
          backgroundColor: theme.backgroundElement,
          borderColor: theme.border,
        },
        !isGlass && resolvedScheme === 'light' && styles.cardShadowLight,
        cardStyle,
      ]}>
      <GlassEffectLayer borderRadius={18} variant="modal" />
      {children}
    </View>
  );

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={onClose}>
      <View style={styles.modalRoot}>
        <KeyboardAvoidingView
          behavior="padding"
          style={[
            styles.backdrop,
            {
              backgroundColor: getModalBackdropColor(resolvedScheme, isGlass, 0.56),
              paddingTop: insets.top + Spacing.three,
              paddingBottom: insets.bottom + Spacing.three,
            },
          ]}>
          <GlassModalBackdrop />
          {dismissOnBackdrop ? (
            <Pressable style={styles.backdropDismiss} onPress={onClose}>
              <Pressable
                onPress={(e) => e.stopPropagation()}
                style={[styles.dismissInner, { maxWidth }]}>
                {cardElement}
              </Pressable>
            </Pressable>
          ) : (
            cardElement
          )}
        </KeyboardAvoidingView>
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
  backdropDismiss: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissInner: {
    width: '100%',
    maxHeight: '100%',
    flexShrink: 1,
  },
  card: {
    width: '100%',
    maxHeight: '100%',
    flexShrink: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: Spacing.three,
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
});
