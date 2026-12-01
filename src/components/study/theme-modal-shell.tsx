import { X, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ConfirmOverlaySlot } from '@/components/ui/confirm-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  visible: boolean;
  title: string;
  Icon: LucideIcon;
  /** 상단 툴바 버튼들 (넓은 웹에서는 1행 우측, 모바일에서는 2행 가로 스크롤로 배치) */
  toolbar: ReactNode;
  /** 넓은 화면/가로 모드 사용 여부 (미지정 시 width >= 900 자동 판별) */
  wide?: boolean;
  /** 세로 모드 스크롤 잠금 (3D 지도 드래그 중) */
  scrollEnabled?: boolean;
  /** 좌측 메인 뷰포트 (3D 태양계 / 3D 지구본 / 지하철 LCD 전광판) */
  leftPane: ReactNode;
  /** 좌측 메인 뷰포트에 다크 콕핏 카드 테두리를 씌울지 여부 */
  leftPaneCardStyle?: { backgroundColor: string; borderColor: string } | null;
  /** 우측 관제 사이드바 (넓은 화면) */
  rightPane: ReactNode;
  /** 세로 모드 본문 (모바일) */
  portraitBody: ReactNode;
  /** 모달 위 오버레이들 (카운트다운, 도착 축하, 오디오 팝업 등) */
  overlays?: ReactNode;
  /** 시스템 뒤로가기(Android 백 버튼·제스처) 처리. 미지정 시 onClose 호출 */
  onRequestClose?: () => void;
  onClose: () => void;
};

/**
 * 우주선 · 비행기 · 지하철 공부 타이머 모달의 공통 UI 셸.
 * 웹(넓은 화면)에서는 1행 통합 헤더 + 좌측 대형 메인 뷰포트 + 우측 420px 관제 사이드바로
 * 세 모드의 레이아웃·간격·테두리·닫기 버튼 규격을 완벽하게 통일한다.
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
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = wide ?? width >= 900;
  const isSingleRowHeader = width >= 900;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      supportedOrientations={['portrait', 'landscape', 'landscape-left', 'landscape-right']}
      onRequestClose={onRequestClose ?? onClose}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: theme.background,
            paddingTop: insets.top + (Platform.OS === 'web' ? 12 : Spacing.two),
            paddingBottom: insets.bottom + Spacing.two,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}>
        {/* 통일된 상단 바 */}
        <View
          style={[
            styles.topBarWrap,
            isSingleRowHeader && {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: theme.border,
              marginBottom: Spacing.two,
            },
          ]}>
          <View style={[styles.topBarInner, isSingleRowHeader && styles.topBarWide]}>
            <View style={styles.topHeaderRow}>
              <View style={styles.topTitleRow}>
                <Icon size={18} color={theme.text} strokeWidth={2} />
                <ThemedText type="default" style={styles.topTitle}>
                  {title}
                </ThemedText>
              </View>

              {isSingleRowHeader ? (
                <View style={styles.wideToolsRow}>{toolbar}</View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title} 닫기`}
                hitSlop={10}
                onPress={onClose}
                style={({ pressed }) => [
                  styles.closeBtn,
                  { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.7 : 1 },
                ]}>
                <X size={18} color={theme.text} strokeWidth={2} />
              </Pressable>
            </View>

            {!isSingleRowHeader ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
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
              showsVerticalScrollIndicator={false}>
              {rightPane}
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            scrollEnabled={scrollEnabled}
            contentContainerStyle={styles.portraitContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {portraitBody}
          </ScrollView>
        )}

        {overlays}
        <ConfirmOverlaySlot />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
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
    maxWidth: 1440,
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
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  wideToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
    marginRight: Spacing.two,
  },
  narrowToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  wideBody: {
    flex: 1,
    width: '100%',
    maxWidth: 1440,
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
    width: 420,
    maxWidth: '42%',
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
