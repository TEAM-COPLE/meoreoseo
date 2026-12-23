import { X } from 'lucide-react-native';
import { useEffect, type PropsWithChildren, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

import {
  GlassEffectLayer,
  GlassModalBackdrop,
  getGlassSurfaceStyle,
  getModalBackdropColor,
} from './glass-surface';

/** 앱 전체 팝업(모달) 공통 모서리 반경·패딩·배경 딤 투명도 */
export const MODAL_RADIUS = 20;
export const MODAL_PADDING = 20;
export const MODAL_BACKDROP_ALPHA = 0.6;

const MODAL_SPRING = {
  damping: 24,
  stiffness: 320,
  mass: 0.82,
} as const;

/**
 * 모바일·웹 공용 팝업 등장 애니메이션 카드.
 * - 모바일: 아래에서 부드럽게 올라오며 확대되는 스프링 모션
 * - 웹: 빠르고 깔끔한 미세 확대 + 페이드
 */
export function AnimatedModalCard({
  style,
  children,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const isNative = Platform.OS !== 'web';
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(isNative ? 22 : 8);
  const scale = useSharedValue(isNative ? 0.955 : 0.975);

  useEffect(() => {
    opacity.set(
      withTiming(1, {
        duration: isNative ? 180 : 160,
        easing: Easing.out(Easing.cubic),
      }),
    );
    if (isNative) {
      translateY.set(withSpring(0, MODAL_SPRING));
      scale.set(withSpring(1, MODAL_SPRING));
    } else {
      translateY.set(
        withTiming(0, { duration: 190, easing: Easing.bezier(0.22, 1, 0.36, 1) }),
      );
      scale.set(
        withTiming(1, { duration: 190, easing: Easing.bezier(0.22, 1, 0.36, 1) }),
      );
    }
  }, [isNative, opacity, scale, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }, { scale: scale.get() }],
  }));

  return (
    <Animated.View accessibilityViewIsModal style={[style, animStyle]}>
      {children}
    </Animated.View>
  );
}

/** 앱 전체 팝업에서 공통으로 쓰는 32×32 라운드 사각형 닫기 버튼 */
export function ModalCloseButton({
  onPress,
  disabled = false,
  accessibilityLabel = '닫기',
}: {
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.closeBtn,
        {
          backgroundColor: theme.backgroundSelected,
          borderColor: theme.border,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}>
      <X size={16} color={theme.text} strokeWidth={2.1} />
    </Pressable>
  );
}

/** 앱 전체 팝업의 공통 상단 제목 줄 (아이콘 + 제목 + 우측 보조 요소 + 닫기 버튼) */
export function ModalHeader({
  title,
  icon,
  right,
  onClose,
  closeDisabled = false,
}: {
  title: string;
  icon?: ReactNode;
  right?: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
}) {
  return (
    <View style={styles.headerRow}>
      <View style={styles.headerTitleWrap}>
        {icon}
        <ThemedText
          accessibilityRole="header"
          type="default"
          numberOfLines={1}
          style={styles.headerTitle}>
          {title}
        </ThemedText>
      </View>
      <View style={styles.headerRight}>
        {right}
        {onClose ? <ModalCloseButton onPress={onClose} disabled={closeDisabled} /> : null}
      </View>
    </View>
  );
}

type ThemedModalProps = PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  /** 카드 최대 너비 (기본 480, FormModal 과 동일) */
  maxWidth?: number;
  /** 바깥 배경을 탭했을 때 닫을지 여부 */
  dismissOnBackdrop?: boolean;
  /** 카드 추가 스타일 (padding/gap 등 필요 시 미세 조정) */
  cardStyle?: StyleProp<ViewStyle>;
  /** 모달 위에 겹쳐 띄울 오버레이 슬롯 (예: TimePickerOverlaySlot) */
  overlaySlot?: ReactNode;
}>;

/**
 * FormModal 과 완전히 동일한 통합 팝업 셸.
 * - 통일된 모서리(20px)·여백(20px)·1px 테두리·실시간 블러 배경·스프링 등장 애니메이션
 * - KeyboardAvoidingView + SafeAreaInsets 기본 적용
 */
export function ThemedModal({
  visible,
  onClose,
  maxWidth = 480,
  dismissOnBackdrop = false,
  cardStyle,
  overlaySlot,
  children,
}: ThemedModalProps) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const insets = useSafeAreaInsets();
  const glassCard = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'modal') : null;

  if (!visible) return null;

  const cardElement = (
    <AnimatedModalCard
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
      <GlassEffectLayer borderRadius={MODAL_RADIUS} variant="modal" />
      {children}
    </AnimatedModalCard>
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
        {overlaySlot}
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    flexShrink: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 0,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
