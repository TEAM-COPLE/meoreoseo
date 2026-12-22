import { X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ConfirmOverlaySlot, dismissActiveConfirm } from '@/components/ui/confirm-modal';
import {
  BlurTargetProvider,
  GlassBackdrop,
  SafeBlurTargetView,
  getGlassSurfaceStyle,
} from '@/components/ui/glass-surface';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme, useThemeMode } from '@/hooks/use-theme';

type Props = {
  visible: boolean;
  title: string;
  Icon: LucideIcon;
  /** 상단 툴바 버튼들 (가로/넓은 화면에서는 1행 우측, 세로에서는 2행 가로 스크롤로 배치) */
  toolbar: ReactNode;
  /** 넓은 화면/가로 모드 사용 여부 (미지정 시 width >= 900 자동 판별) */
  wide?: boolean;
  /** 세로 모드 스크롤 잠금 (3D 지도 드래그 중) */
  scrollEnabled?: boolean;
  /** 좌측 메인 뷰포트 (3D 태양계 / 3D 지구본) */
  leftPane: ReactNode;
  /** 좌측 메인 뷰포트에 다크 콕핏 카드 테두리를 씌울지 여부 */
  leftPaneCardStyle?: { backgroundColor: string; borderColor: string } | null;
  /** 우측 관제 사이드바 (넓은 화면) */
  rightPane: ReactNode;
  /** 세로 모드 본문 (모바일) */
  portraitBody: ReactNode;
  /** 화면 위 오버레이들 (카운트다운, 도착 축하, 오디오 팝업 등) */
  overlays?: ReactNode;
  /** 시스템 뒤로가기(Android 백 버튼·제스처) 처리. 미지정 시 onClose 호출 */
  onRequestClose?: () => void;
  onClose: () => void;
};

/**
 * 우주선 · 비행기 공부 타이머의 공통 전체 화면 셸.
 * 네이티브 Modal 팝업 대신 메모장(/note/[id])과 동일한 루트 전체 화면 뷰로 렌더링해
 * 가로 모드에서도 상단 여백이 비는 현상 없이 화면 전체를 꽉 채운다.
 */
export function ThemeModalShell({
  visible,
  title,
  Icon,
  toolbar,
  wide,
  scrollEnabled = true,
  leftPane,
  leftPaneCardStyle = null,
  rightPane,
  portraitBody,
  overlays,
  onRequestClose,
  onClose,
}: Props) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const blurTargetRef = useRef<ComponentRef<typeof View>>(null);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isWide = wide ?? (width >= 900 || isLandscape);
  const isSingleRowHeader = isWide || width >= 900;

  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (dismissActiveConfirm()) return true;
      (onRequestClose ?? onClose)();
      return true;
    });
    return () => sub.remove();
  }, [visible, onRequestClose, onClose]);

  if (!visible) return null;

  return (
    <BlurTargetProvider targetRef={blurTargetRef}>
      <View
        accessibilityViewIsModal
        style={[
          StyleSheet.absoluteFill,
          styles.root,
          {
            backgroundColor: theme.background,
          },
        ]}>
        <SafeBlurTargetView
          ref={blurTargetRef}
          style={[
            styles.blurTarget,
            {
              paddingTop:
                insets.top + (isLandscape ? Spacing.one : Platform.OS === 'web' ? 12 : Spacing.two),
              paddingBottom: insets.bottom + (isLandscape ? Spacing.one : Spacing.two),
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}>
          <GlassBackdrop />
          {/* 통일된 상단 바 */}
          <View
            style={[
              styles.topBarWrap,
              isSingleRowHeader && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: theme.border,
                marginBottom: isLandscape ? Spacing.one : Spacing.two,
                paddingBottom: isLandscape ? Spacing.one : Spacing.two,
              },
            ]}>
            <View style={[styles.topBarInner, isSingleRowHeader && styles.topBarWide]}>
              <View style={styles.topHeaderRow}>
                <View style={styles.topTitleRow}>
                  <Icon size={18} color={theme.text} strokeWidth={2} />
                  <ThemedText type="default" style={styles.topTitle} numberOfLines={1}>
                    {title}
                  </ThemedText>
                </View>

                {isSingleRowHeader ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    style={styles.wideToolsScroll}
                    contentContainerStyle={styles.wideToolsRow}>
                    {toolbar}
                  </ScrollView>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${title} 닫기`}
                  hitSlop={10}
                  onPress={onClose}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    isGlass && getGlassSurfaceStyle(resolvedScheme, 'pill'),
                    {
                      backgroundColor: isGlass
                        ? theme.backgroundElement
                        : theme.backgroundSelected,
                      borderColor: isGlass ? theme.border : 'transparent',
                      borderWidth: isGlass ? 1 : 0,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}>
                  <X size={18} color={theme.text} strokeWidth={2} />
                </Pressable>
              </View>

              {!isSingleRowHeader ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.narrowToolsRow}>
                  {toolbar}
                </ScrollView>
              ) : null}
            </View>
          </View>

          {/* 본문: 넓은 화면(웹/가로) 2단 콕핏 vs 모바일 세로 */}
          {isWide ? (
            <View style={styles.wideBody}>
              <View
                style={[
                  styles.wideLeftPane,
                  leftPaneCardStyle && [
                    styles.wideLeftCard,
                    {
                      backgroundColor: leftPaneCardStyle.backgroundColor,
                      borderColor: leftPaneCardStyle.borderColor,
                    },
                  ],
                ]}>
                {leftPane}
              </View>

              <ScrollView
                style={styles.wideRightPane}
                contentContainerStyle={styles.wideRightContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}>
                {rightPane}
              </ScrollView>
            </View>
          ) : (
            <ScrollView
              scrollEnabled={scrollEnabled}
              contentContainerStyle={styles.portraitContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}>
              {portraitBody}
            </ScrollView>
          )}
        </SafeBlurTargetView>

        {overlays}
        <ConfirmOverlaySlot />
      </View>
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    zIndex: 40,
    elevation: 12,
  },
  blurTarget: {
    flex: 1,
  },
  topBarWrap: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: Spacing.two,
  },
  topBarInner: {
    width: '100%',
    paddingHorizontal: Spacing.three,
    gap: 8,
  },
  topBarWide: {
    maxWidth: 1480,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  topTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  wideToolsScroll: {
    flex: 1,
    marginLeft: Spacing.two,
  },
  wideToolsRow: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  narrowToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  wideBody: {
    flex: 1,
    width: '100%',
    maxWidth: 1480,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  wideLeftPane: {
    flex: 1,
  },
  wideLeftCard: {
    borderRadius: Radius.large,
    borderWidth: 1,
    overflow: 'hidden',
  },
  wideRightPane: {
    width: 440,
    maxWidth: '40%',
  },
  wideRightContent: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  portraitContent: {
    width: '100%',
    maxWidth: 580,
    alignSelf: 'center',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
});
