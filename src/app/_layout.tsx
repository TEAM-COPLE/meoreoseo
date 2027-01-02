import { QueryClientProvider } from '@tanstack/react-query';
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  type ErrorBoundaryProps,
} from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { Colors, GlassColors } from '@/constants/theme';
import { ThemeModeProvider, useThemeMode } from '@/hooks/use-theme';
import { CommandPaletteHost } from '@/components/command-palette';
import { GymSync } from '@/components/gym-sync';
import { NotificationSync } from '@/components/notification-sync';
import { SafeBoundary } from '@/components/safe-boundary';
import { StudyModalHost } from '@/components/study/study-modal-host';
import { StudyTimerSync } from '@/components/study-timer-sync';
import { WidgetSync } from '@/components/widget-sync';
import { WebShell } from '@/components/web-shell';
import { ConfirmRootHost } from '@/components/ui/confirm-modal';
import { DatePickerRootHost } from '@/components/ui/date-picker-modal';
import { BlurTargetProvider, SafeBlurTargetView } from '@/components/ui/glass-surface';
import { TagEditorRootHost } from '@/components/ui/tag-editor-modal';
import { TimePickerRootHost } from '@/components/ui/time-picker-modal';
import { InitialDbLoadingOverlay } from '@/components/ui/loading-animation';
import { useAutoUpdateOnAppActive } from '@/lib/app-version';
import { AuthProvider, useAuth } from '@/lib/auth';
import { hydrateClockFormat } from '@/lib/clock-format';
import { installGlobalErrorHandler } from '@/lib/error-report';
import { notificationsSupported } from '@/lib/notifications';
import { queryClient } from '@/lib/query';

// 초기 상태를 확인할 때까지 시작 화면(스플래시)을 그대로 둔다.
SplashScreen.preventAutoHideAsync().catch(() => {});

// 앱이 멈출 정도의 큰 오류도 휴대폰 알림으로 알리고 DB 에 기록한다(src/lib/error-report.ts).
installGlobalErrorHandler();

/**
 * 화면을 그리다 생긴 오류로 앱이 종료되지 않게, Expo Router 가 이 화면을 대신 보여준다.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View style={fallbackStyles.root}>
      <Text style={fallbackStyles.title}>앱에서 문제가 발생했습니다</Text>
      <Text style={fallbackStyles.message} numberOfLines={8}>
        {__DEV__
          ? (error?.message ?? String(error))
          : '일시적인 오류가 발생했습니다. 다시 시도해 주세요.'}
      </Text>
      <Pressable accessibilityRole="button" onPress={retry} style={fallbackStyles.button}>
        <Text style={fallbackStyles.buttonText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

/**
 * 앱의 가장 바깥 틀.
 * 데이터 저장소, 로그인 상태(필수), 밝은/어두운 화면 설정을 모든 화면에 제공한다.
 */
export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeModeProvider>
          <AuthProvider>
            <ThemedRootNavigator />
          </AuthProvider>
        </ThemeModeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const AMOLED_DARK_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.dark.tint,
    background: Colors.dark.background,
    card: '#0A0A0C',
    text: Colors.dark.text,
    border: Colors.dark.border,
    notification: Colors.dark.tint,
  },
};

const CLEAN_LIGHT_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.light.tint,
    background: Colors.light.background,
    card: Colors.light.backgroundElement,
    text: Colors.light.text,
    border: Colors.light.border,
    notification: Colors.light.tint,
  },
};

const GLASS_DARK_THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: GlassColors.dark.tint,
    background: GlassColors.dark.background,
    card: '#08080B',
    text: GlassColors.dark.text,
    border: GlassColors.dark.border,
    notification: GlassColors.dark.tint,
  },
};

const GLASS_LIGHT_THEME = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: GlassColors.light.tint,
    background: GlassColors.light.background,
    card: '#FFFFFF',
    text: GlassColors.light.text,
    border: GlassColors.light.border,
    notification: GlassColors.light.tint,
  },
};

function ThemedRootNavigator() {
  const { resolvedScheme: colorScheme, isGlass } = useThemeMode();
  const { session, isDevMode, loading } = useAuth();
  const signedIn = session !== null || isDevMode;
  const backgroundSyncReady = useDeferredReady(signedIn && !loading);
  const rootBlurTargetRef = useRef<ComponentRef<typeof View>>(null);
  useAutoUpdateOnAppActive();

  useEffect(() => {
    void hydrateClockFormat();
  }, []);

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  // 모든 화면에서 기기 설정에 따라 가로·세로 자동 회전을 허용한다.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    ScreenOrientation.unlockAsync().catch(() => {});
  }, []);

  const baseNavigationTheme = isGlass
    ? colorScheme === 'dark'
      ? GLASS_DARK_THEME
      : GLASS_LIGHT_THEME
    : colorScheme === 'dark'
      ? AMOLED_DARK_THEME
      : CLEAN_LIGHT_THEME;

  // 웹 글래스모피즘에서는 WebShell 이 최상위에 공용 GlassBackdrop 을 깔아 두므로,
  // React Navigation Stack 의 화면 컨테이너 배경을 투명하게 두어야 배경 그라데이션·오브가 비친다.
  const navigationTheme =
    Platform.OS === 'web' && isGlass
      ? {
          ...baseNavigationTheme,
          colors: {
            ...baseNavigationTheme.colors,
            background: 'transparent',
          },
        }
      : baseNavigationTheme;

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      {/* 로그인된 상태에서 휴대폰의 예약 알림과 홈 화면 위젯을 데이터와 맞춘다. 화면에는 보이지 않는다.
          로그인·첫 화면 전환이 끝난 뒤에 시작해, 실행 직후 부담과 충돌을 줄인다. */}
      {backgroundSyncReady && notificationsSupported ? (
        <SafeBoundary name="notification-sync">
          <NotificationSync />
        </SafeBoundary>
      ) : null}
      {backgroundSyncReady ? (
        <SafeBoundary name="widget-sync">
          <WidgetSync />
        </SafeBoundary>
      ) : null}
      {/* 공부 타이머: 앱을 벗어나면 멈추기, 못 보낸 기록 다시 보내기 */}
      {signedIn ? (
        <SafeBoundary name="study-timer-sync">
          <StudyTimerSync />
        </SafeBoundary>
      ) : null}
      {/* 헬스 기록: 하던 운동 되살리기, 쉬는 시간 알림, 못 보낸 기록 다시 보내기 */}
      {signedIn ? (
        <SafeBoundary name="gym-sync">
          <GymSync />
        </SafeBoundary>
      ) : null}

      <BlurTargetProvider targetRef={rootBlurTargetRef}>
        <SafeBlurTargetView ref={rootBlurTargetRef} style={{ flex: 1 }}>
          {!loading ? (
            <WebShell enabled={signedIn}>
              <Stack
                screenOptions={{
                  headerShown: false,
                  animation: Platform.OS === 'web' ? 'none' : 'ios_from_right',
                  animationDuration: 260,
                  gestureEnabled: true,
                  contentStyle:
                    Platform.OS === 'web' && isGlass
                      ? { backgroundColor: 'transparent' }
                      : undefined,
                }}>
                <Stack.Protected guard={signedIn} redirectTo="/sign-in">
                  <Stack.Screen
                    name="(tabs)"
                    options={
                      Platform.OS !== 'web'
                        ? { animation: 'fade', animationDuration: 200 }
                        : undefined
                    }
                  />
                  {/* 메모장. 탭 위에 전체 화면으로 열린다. */}
                  <Stack.Screen name="note/[id]" />
                  {/* 습관 관리. 오늘 화면에서 연다. */}
                  <Stack.Screen name="habits" />
                  {/* 하루 루틴 관리. 오늘 화면에서 연다. */}
                  <Stack.Screen name="routines" />
                  {/* 운동 기록. 오늘 화면의 운동 카드에서 연다. */}
                  <Stack.Screen name="workouts" />
                  {/* 헬스 기록 적기와 루틴 만들기. 적던 중에 실수로 밀어서 나가지 않게 막아 둔다. */}
                  <Stack.Screen name="gym/session" options={{ gestureEnabled: false }} />
                  <Stack.Screen name="gym/routine" options={{ gestureEnabled: false }} />
                  {/* 끝낸 헬스 기록 보기 · 종목별 기록 보기 */}
                  <Stack.Screen name="gym/workout" />
                  <Stack.Screen name="gym/exercise" />
                  {/* 러닝 기록 자세히 보기 */}
                  <Stack.Screen name="run" />
                  {/* 러닝 실시간 측정 · 삼성 헬스에서 운동 가져오기 */}
                  <Stack.Screen name="run-live" />
                  <Stack.Screen name="health-import" />
                  {/* 주간·월간 통합 회고 리포트. */}
                  <Stack.Screen name="report" />
                  {/* 오늘의 이슈 뉴스. 아침 뉴스 알림이나 오늘 화면 뉴스 카드에서 연다. */}
                  <Stack.Screen name="news" />
                  {/* 스터디 그룹 자세히 보기. 공부 탭에서 연다. */}
                  <Stack.Screen name="study-group/[id]" />
                  {/* 설정 화면. 자체 헤더와 뒤로 가기 버튼을 사용해 웹 새로고침 후에도 유지된다. */}
                  <Stack.Screen name="settings" />
                  {/* 홈 화면 위젯 디자인 커스텀 설정 */}
                  <Stack.Screen
                    name="widget-settings"
                    options={
                      Platform.OS !== 'web'
                        ? { animation: 'slide_from_bottom', animationDuration: 280 }
                        : undefined
                    }
                  />
                  {/* 예전 주소. 설정 화면으로 바로 넘어간다. */}
                  <Stack.Screen name="account" />
                </Stack.Protected>

                <Stack.Protected guard={!signedIn} redirectTo="/">
                  <Stack.Screen
                    name="sign-in"
                    options={{
                      headerShown: false,
                      animation: Platform.OS === 'web' ? 'none' : 'fade',
                      animationDuration: 220,
                    }}
                  />
                </Stack.Protected>

                {/* 구글·카카오 로그인을 마치고 돌아오는 화면 */}
                <Stack.Screen name="auth-callback" />
                {/* 개인정보처리방침 · 서비스 이용약관 (로그인 전/후 모두 열람 가능) */}
                <Stack.Screen name="privacy" />
                <Stack.Screen name="terms" />
              </Stack>
            </WebShell>
          ) : null}
        </SafeBlurTargetView>
        <TagEditorRootHost />
        <TimePickerRootHost />
        <DatePickerRootHost />
        <ConfirmRootHost />
        <CommandPaletteHost enabled={signedIn && !loading} />
        <StudyModalHost enabled={signedIn && !loading} />
        <InitialDbLoadingOverlay authLoading={loading} signedIn={signedIn} />
      </BlurTargetProvider>
    </ThemeProvider>
  );
}

/**
 * active 가 true 가 된 뒤, 화면 전환 애니메이션이 끝날 만큼 잠시 기다렸다가 true 를 돌려준다.
 * active 가 false 가 되면 즉시 false 로 돌아간다.
 */
function useDeferredReady(active: boolean, delayMs = 1500): boolean {
  const [ready, setReady] = useState(false);
  const [prevActive, setPrevActive] = useState(active);

  if (active !== prevActive) {
    setPrevActive(active);
    if (!active) setReady(false);
  }

  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setReady(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);

  return active && ready;
}

const fallbackStyles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
    backgroundColor: '#000000',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  message: {
    fontSize: 13,
    color: '#8B8B96',
    textAlign: 'center',
  },
  button: {
    marginTop: 4,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  buttonText: {
    color: '#000000',
    fontWeight: '700',
  },
});
