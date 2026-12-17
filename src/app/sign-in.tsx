import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { GlassBackdrop } from '@/components/ui/glass-surface';
import { GoogleIcon, KakaoIcon } from '@/components/ui/social-icons';
import { COPYRIGHT_TEXT } from '@/constants/legal';
import { Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { enterOfflineMode, useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/format';
import { signInWith, type SocialProvider } from '@/lib/social-auth';

// 각 회사가 정해 둔 버튼 색. 밝은 화면·어두운 화면에서 똑같이 쓴다.
const GOOGLE_COLORS = { background: '#FFFFFF', text: '#1F1F1F' };
const KAKAO_COLORS = { background: '#FEE500', text: '#191919' };

export default function SignInScreen() {
  const theme = useTheme();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const logoSource =
    scheme === 'dark'
      ? require('@/assets/images/meoreoseo-white-logo.png')
      : require('@/assets/images/meoreoseo-black-logo.png');
  const { session, isDevMode } = useAuth();
  // 지금 로그인을 진행 중인 서비스. 아무것도 안 하고 있으면 null.
  const [busy, setBusy] = useState<SocialProvider | 'offline' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (session || isDevMode) return null;

  async function signIn(provider: SocialProvider) {
    setBusy(provider);
    setError(null);
    try {
      setError(await signInWith(provider));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function startOfflineMode() {
    setBusy('offline');
    setError(null);
    try {
      await enterOfflineMode();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top + Spacing.three,
          paddingBottom: insets.bottom + Spacing.five,
        },
      ]}>
      <GlassBackdrop />
      <View style={styles.content}>
        <View style={styles.heading}>
          <Image source={logoSource} style={styles.brandLogo} contentFit="contain" />
          <ThemedText accessibilityRole="header" style={styles.brand}>
            멀어서
          </ThemedText>
          <ThemedText type="default" themeColor="textSecondary">
            계정에 로그인하면 할 일, 일정, 습관, 메모를 온라인에 안전하게 저장하고 여러 기기에서
            이어서 쓸 수 있습니다.
          </ThemedText>
        </View>

        <View style={styles.actions}>
          <Button
            label="Google 계정으로 계속하기"
            icon={<GoogleIcon size={18} />}
            colors={GOOGLE_COLORS}
            // 흰 버튼이 밝은 배경에 묻히지 않게 테두리를 준다.
            style={[styles.outlined, { borderColor: theme.border }]}
            onPress={() => signIn('google')}
            loading={busy === 'google'}
            disabled={busy !== null}
          />
          <Button
            label="카카오 로그인"
            icon={(color) => <KakaoIcon size={18} color={color} />}
            colors={KAKAO_COLORS}
            onPress={() => signIn('kakao')}
            loading={busy === 'kakao'}
            disabled={busy !== null}
          />
          <Button
            label="오프라인 모드로 시작 (기기 내 저장)"
            variant="secondary"
            onPress={startOfflineMode}
            loading={busy === 'offline'}
            disabled={busy !== null}
          />
          {error ? (
            <ThemedText type="small" themeColor="danger">
              {error}
            </ThemedText>
          ) : null}
        </View>

        {/* 구글이 "홈페이지에서 개인정보처리방침으로 갈 수 있어야 한다"고 요구해서 둔 링크 */}
        <View style={styles.footer}>
          <View style={styles.links}>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              accessibilityRole="link"
              style={styles.link}
              onPress={() => router.push('/privacy')}>
              개인정보처리방침
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              ·
            </ThemedText>
            <ThemedText
              type="small"
              themeColor="textSecondary"
              accessibilityRole="link"
              style={styles.link}
              onPress={() => router.push('/terms')}>
              서비스 이용약관
            </ThemedText>
          </View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.copyright}>
            {COPYRIGHT_TEXT}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  content: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    gap: Spacing.five,
  },
  heading: {
    gap: Spacing.two,
  },
  brandLogo: {
    width: 52,
    height: 52,
    marginBottom: Spacing.one,
  },
  brand: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: 700,
  },
  actions: {
    gap: Spacing.three,
  },
  outlined: {
    borderWidth: 1,
  },
  footer: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  links: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  link: {
    textDecorationLine: 'underline',
  },
  copyright: {
    fontSize: 12,
    opacity: 0.72,
    textAlign: 'center',
  },
});
