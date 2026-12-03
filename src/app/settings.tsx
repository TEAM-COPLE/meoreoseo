import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import {
    Bell,
    Check,
    Download,
    Info,
    LayoutGrid,
    Link2,
    LogOut,
    Moon,
    Palette,
    Smartphone,
    Sun,
    User,
    WifiOff,
    type LucideIcon,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { GoogleCalendarCard } from "@/components/google-calendar-card";
import { NotificationSettingsCard } from "@/components/notification-settings-card";
import { ThemedText } from "@/components/themed-text";
import { Button } from "@/components/ui/button";
import { Card, Screen } from "@/components/ui/screen";
import { Segmented } from "@/components/ui/segmented";
import { GoogleIcon, KakaoIcon } from "@/components/ui/social-icons";
import { VersionInfoCard } from "@/components/version-info-card";
import { clearNativeWidgets } from "@/components/widget-sync";
import { Radius, Spacing } from "@/constants/theme";
import {
    cancelPendingHabitToggles,
    flushPendingHabitLogToggles,
} from "@/hooks/use-habits";
import { useTheme, useThemeMode, type ThemeMode } from "@/hooks/use-theme";
import {
    cancelPendingTodoToggles,
    flushPendingTodoToggles,
} from "@/hooks/use-todos";
import { exitOfflineMode, switchToOfflineMode, useAuth } from "@/lib/auth";
import { exportAllDataAsJson } from "@/lib/data-export";
import { confirm, errorMessage } from "@/lib/format";
import { DEV_USER_ID, clearLocalDb } from "@/lib/local-db";
import { cancelAllReminders } from "@/lib/notifications";
import {
    clearPersistedQueryCache,
    queryClient,
    startQueryPersistence,
} from "@/lib/query";
import { signInWith, type SocialProvider } from "@/lib/social-auth";
import { clearStudyPendingFor, stopStudy } from "@/lib/study-timer";
import { supabase } from "@/lib/supabase";
import { CUSTOMIZABLE_TABS, useTabPreferences } from "@/lib/tab-preferences";

const GOOGLE_COLORS = { background: "#FFFFFF", text: "#1F1F1F" };
const KAKAO_COLORS = { background: "#FEE500", text: "#191919" };

const THEME_OPTIONS: readonly {
  value: ThemeMode;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "dark", label: "다크", icon: Moon },
  { value: "light", label: "라이트", icon: Sun },
  { value: "system", label: "기기 설정", icon: Smartphone },
];

/** 로그인 방법 이름 (Supabase 가 알려주는 provider 값 → 화면 글자) */
const PROVIDER_LABEL: Record<string, string> = {
  google: "Google",
  kakao: "카카오",
  email: "이메일",
};

/** 이전 화면으로 돌아간다. 주소로 바로 열거나 새로고침한 경우에는 홈으로 이동한다. */
function leave() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace("/");
  }
}

/**
 * 설정 화면. 위에서부터 [내 계정] [화면] [알림] [앱 정보] 순서로 놓는다.
 * 화면 오른쪽 위의 "설정" 버튼으로 연다.
 */
export default function SettingsScreen() {
  const theme = useTheme();
  const { mode, resolvedScheme, setMode } = useThemeMode();
  const { session, isDevMode } = useAuth();
  const { hiddenTabs, toggleTabVisible, resetTabs } = useTabPreferences();
  const [busy, setBusy] = useState(false);
  const [socialBusy, setSocialBusy] = useState<SocialProvider | null>(null);
  const [offlineSwitchBusy, setOfflineSwitchBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleExportJson() {
    if (exportBusy) return;
    setExportBusy(true);
    setExportNotice(null);
    try {
      await exportAllDataAsJson();
      setExportNotice("전체 데이터 JSON 백업을 내보냈어요.");
    } catch (e) {
      setExportNotice(errorMessage(e));
    } finally {
      setExportBusy(false);
    }
  }

  const email = session?.user.email ?? null;
  const provider = session?.user.app_metadata?.provider as string | undefined;
  const providerLabel = provider
    ? (PROVIDER_LABEL[provider] ?? provider)
    : null;
  // 동그란 프로필 칸에 넣을 첫 글자
  const initial = isDevMode ? "오" : (email ?? "멀").charAt(0).toUpperCase();

  async function connectSocialFromOffline(provider: SocialProvider) {
    if (busy || socialBusy) return;
    setSocialBusy(provider);
    setError(null);
    try {
      await Promise.allSettled([
        flushPendingTodoToggles(),
        flushPendingHabitLogToggles(),
        stopStudy(),
      ]);
      const msg = await signInWith(provider);
      if (msg) setError(msg);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSocialBusy(null);
    }
  }

  async function handleSwitchToOffline() {
    if (busy || offlineSwitchBusy) return;
    const ok = await confirm({
      title: "오프라인 모드로 전환할까요?",
      message:
        "현재 계정의 데이터를 이 기기에 복사한 뒤 로그아웃합니다. 이후부터는 서버(DB)에 저장하지 않고 이 기기에만 저장돼요.",
      confirmLabel: "오프라인 전환",
      destructive: false,
    });
    if (!ok) return;
    setOfflineSwitchBusy(true);
    setError(null);
    try {
      await Promise.allSettled([
        flushPendingTodoToggles(),
        flushPendingHabitLogToggles(),
        stopStudy(),
      ]);
      await switchToOfflineMode();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setOfflineSwitchBusy(false);
    }
  }

  async function signOut() {
    const ok = await confirm(
      isDevMode
        ? {
            title: "오프라인 모드를 종료할까요?",
            message:
              "기기에 저장된 데이터는 그대로 남아 있어, 로그인하면 계정에 자동으로 옮겨 저장할 수 있어요.",
            confirmLabel: "종료",
            destructive: false,
          }
        : {
            title: "로그아웃할까요?",
            message:
              "데이터는 계정에 그대로 저장되어 있어서, 다시 로그인하면 이어서 쓸 수 있어요.",
            confirmLabel: "로그아웃",
            destructive: false,
          },
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    await Promise.allSettled([
      flushPendingTodoToggles(),
      flushPendingHabitLogToggles(),
      stopStudy(),
    ]);
    clearNativeWidgets(resolvedScheme);
    if (isDevMode) {
      await cancelAllReminders().catch(() => {});
      await exitOfflineMode();
      setBusy(false);
      return;
    }
    const prevUserId = session?.user.id;
    const { error: signOutError } = await supabase.auth.signOut();
    if (!signOutError) {
      await Promise.allSettled([
        clearPersistedQueryCache(prevUserId),
        cancelAllReminders(),
      ]);
    }
    setBusy(false);
    if (signOutError) setError(errorMessage(signOutError));
  }

  async function resetOfflineData() {
    const ok = await confirm({
      title: "기기 내 오프라인 데이터를 초기화할까요?",
      message:
        "기기에 저장된 할 일, 일정, 습관, 메모, 공부 기록, 태그가 모두 삭제됩니다.",
      confirmLabel: "초기화",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      cancelPendingTodoToggles();
      cancelPendingHabitToggles();
      await Promise.allSettled([
        stopStudy(),
        clearStudyPendingFor(DEV_USER_ID),
        clearLocalDb(),
        clearPersistedQueryCache(DEV_USER_ID),
        AsyncStorage.multiRemove([`meoreoseo:today-layout:${DEV_USER_ID}`]),
        cancelAllReminders(),
      ]);
      clearNativeWidgets(resolvedScheme);
      queryClient.clear();
      await startQueryPersistence(DEV_USER_ID);
      await queryClient.invalidateQueries();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="설정" onBack={leave} hideSettings>
      <Section title="내 계정" icon={User}>
        <Card>
          <View style={styles.profile}>
            <View style={[styles.avatar, { backgroundColor: theme.tintSoft }]}>
              <ThemedText
                type="default"
                style={[styles.avatarText, { color: theme.tint }]}
              >
                {initial}
              </ThemedText>
            </View>
            <View style={styles.profileText}>
              <ThemedText type="default" numberOfLines={1} style={styles.email}>
                {isDevMode
                  ? "오프라인 모드 (기기 내 저장)"
                  : (email ?? "로그인된 계정")}
              </ThemedText>
              {isDevMode ? (
                <ThemedText type="small" themeColor="textSecondary">
                  DB에 저장하지 않고 이 기기에만 저장 중
                </ThemedText>
              ) : providerLabel ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {`${providerLabel}로 로그인함`}
                </ThemedText>
              ) : null}
            </View>
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {isDevMode
              ? "할 일, 일정, 습관, 메모, 공부 기록이 서버 전송 없이 이 기기에만 저장됩니다. 소셜 로그인하면 기기 데이터를 계정에 자동으로 옮겨 저장해요."
              : "할 일, 일정, 습관, 메모, 공부 기록은 이 계정에 저장되어 웹과 휴대폰에서 함께 보여요."}
          </ThemedText>
          {error ? (
            <ThemedText type="small" themeColor="danger">
              {error}
            </ThemedText>
          ) : null}
          {isDevMode ? (
            <>
              <Button
                label="Google 계정으로 로그인"
                icon={<GoogleIcon size={16} />}
                colors={GOOGLE_COLORS}
                style={[styles.outlined, { borderColor: theme.border }]}
                size="small"
                onPress={() => connectSocialFromOffline("google")}
                loading={socialBusy === "google"}
                disabled={busy || socialBusy !== null}
              />
              <Button
                label="카카오 계정으로 로그인"
                icon={(color) => <KakaoIcon size={16} color={color} />}
                colors={KAKAO_COLORS}
                size="small"
                onPress={() => connectSocialFromOffline("kakao")}
                loading={socialBusy === "kakao"}
                disabled={busy || socialBusy !== null}
              />
            </>
          ) : (
            <Button
              label="오프라인 모드로 전환 (데이터 기기에 복사)"
              icon={(color) => (
                <WifiOff size={14} color={color} strokeWidth={2} />
              )}
              variant="secondary"
              size="small"
              onPress={handleSwitchToOffline}
              loading={offlineSwitchBusy}
              disabled={busy || offlineSwitchBusy}
            />
          )}
          <Button
            label={isDevMode ? "오프라인 모드 종료" : "로그아웃"}
            icon={(color) => <LogOut size={14} color={color} strokeWidth={2} />}
            variant="secondary"
            size="small"
            onPress={signOut}
            loading={busy}
            disabled={offlineSwitchBusy || socialBusy !== null}
          />
          {isDevMode ? (
            <Button
              label="기기 내 데이터 초기화"
              variant="danger"
              size="small"
              onPress={resetOfflineData}
              disabled={busy || socialBusy !== null}
            />
          ) : null}
        </Card>
      </Section>

      <Section title="화면" icon={Palette}>
        <Card>
          <ThemedText type="default" style={styles.cardTitle}>
            테마
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {mode === "system"
              ? `기기 설정을 따라 지금은 ${resolvedScheme === "dark" ? "다크" : "라이트"} 모드예요.`
              : `${resolvedScheme === "dark" ? "다크" : "라이트"} 모드로 고정돼 있어요.`}
          </ThemedText>
          <Segmented
            options={THEME_OPTIONS}
            value={mode}
            onChange={setMode}
            singleLine
          />
        </Card>

        <Card>
          <View style={styles.tabHeaderRow}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <LayoutGrid
                size={15}
                color={theme.textSecondary}
                strokeWidth={2}
              />
              <ThemedText type="default" style={styles.cardTitle}>
                탭 표시 설정
              </ThemedText>
            </View>
            {hiddenTabs.size > 0 ? (
              <Button
                label="전체 켜기"
                variant="secondary"
                size="small"
                onPress={resetTabs}
              />
            ) : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            자주 쓰는 탭만 하단·상단 메뉴에 남길 수 있어요. (오늘 탭은 항상
            표시)
          </ThemedText>
          <View style={styles.tabChipRow}>
            {CUSTOMIZABLE_TABS.map((item) => {
              const visible = !hiddenTabs.has(item.path);
              return (
                <Pressable
                  key={item.path}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: visible }}
                  onPress={() => toggleTabVisible(item.path)}
                  style={({ pressed }) => [
                    styles.tabChip,
                    {
                      backgroundColor: visible
                        ? theme.tint
                        : theme.backgroundElement,
                      borderColor: visible ? theme.tint : theme.border,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  {visible ? (
                    <Check size={13} color={theme.onTint} strokeWidth={2.4} />
                  ) : null}
                  <ThemedText
                    type="smallBold"
                    numberOfLines={1}
                    style={{
                      color: visible ? theme.onTint : theme.textSecondary,
                    }}
                  >
                    {item.label}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </Card>
      </Section>

      <Section title="데이터 백업" icon={Download}>
        <Card>
          <ThemedText type="small" themeColor="textSecondary">
            할 일·메모·습관·루틴·공부 기록을 파일로 내려받거나 공유할 수 있어요.
          </ThemedText>
          <View style={styles.exportRow}>
            <Button
              label="전체 JSON 백업"
              variant="secondary"
              size="small"
              loading={exportBusy}
              disabled={exportBusy}
              onPress={handleExportJson}
            />
          </View>
          {exportNotice ? (
            <ThemedText type="small" themeColor="tint">
              {exportNotice}
            </ThemedText>
          ) : null}
        </Card>
      </Section>

      <Section title="알림" icon={Bell}>
        <NotificationSettingsCard />
      </Section>

      <Section title="연동" icon={Link2}>
        <GoogleCalendarCard />
      </Section>

      <Section title="앱 정보" icon={Info}>
        <VersionInfoCard />
      </Section>
    </Screen>
  );
}

/** 회색 작은 제목 아래에 상자를 놓는 묶음 */
function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        {Icon ? (
          <Icon size={14} color={theme.textSecondary} strokeWidth={1.9} />
        ) : null}
        <ThemedText type="smallBold" themeColor="textSecondary">
          {title}
        </ThemedText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.two,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: Spacing.one,
  },
  cardTitle: {
    fontWeight: 700,
  },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 20,
    fontWeight: 700,
  },
  profileText: {
    flex: 1,
    gap: Spacing.half,
  },
  email: {
    fontWeight: 700,
  },
  outlined: {
    borderWidth: 1,
  },
  tabHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.two,
  },
  tabChipRow: {
    flexDirection: "row",
    gap: 6,
  },
  tabChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  exportRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
});
