import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import {
    Bell,
    Check,
    ChevronRight,
    Clock,
    Download,
    FileText,
    Info,
    Layers,
    LayoutGrid,
    Link2,
    LogOut,
    Moon,
    Palette,
    Pencil,
    Shield,
    Smartphone,
    Sparkles,
    Sun,
    User,
    WifiOff,
    type LucideIcon,
} from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
    Linking,
    Platform,
    Pressable,
    StyleSheet,
    View,
    useWindowDimensions,
} from "react-native";

import { GoogleCalendarCard } from "@/components/google-calendar-card";
import { NotificationSettingsCard } from "@/components/notification-settings-card";
import { ThemedText } from "@/components/themed-text";
import { Button } from "@/components/ui/button";
import {
    GlassBackdrop,
    getGlassSurfaceStyle,
} from "@/components/ui/glass-surface";
import { Card, Screen } from "@/components/ui/screen";
import { Segmented } from "@/components/ui/segmented";
import { GoogleIcon, KakaoIcon } from "@/components/ui/social-icons";
import { VersionInfoCard } from "@/components/version-info-card";
import { clearNativeWidgets } from "@/components/widget-sync";
import { COPYRIGHT_TEXT } from "@/constants/legal";
import { Colors, Radius, Spacing, WebColors } from "@/constants/theme";
import {
    cancelPendingHabitToggles,
    flushPendingHabitLogToggles,
} from "@/hooks/use-habits";
import {
    useTheme,
    useThemeMode,
    type ThemeDesign,
    type ThemeMode,
} from "@/hooks/use-theme";
import {
    cancelPendingTodoToggles,
    flushPendingTodoToggles,
} from "@/hooks/use-todos";
import { exitOfflineMode, switchToOfflineMode, useAuth } from "@/lib/auth";
import { exportAllDataAsJson } from "@/lib/data-export";
import { confirm, errorMessage } from "@/lib/format";
import { clearGymDeviceData, flushGymStore } from "@/lib/gym-store";
import { DEV_USER_ID, clearLocalDb, localListWorkouts } from "@/lib/local-db";
import { deleteRoutes } from "@/lib/run-routes";
import { cancelAllReminders } from "@/lib/notifications";
import { PROFILE_ICONS, useProfileIcon } from "@/lib/profile-icon";
import {
    clearPersistedQueryCache,
    queryClient,
    startQueryPersistence,
} from "@/lib/query";
import { signInWith, type SocialProvider } from "@/lib/social-auth";
import { clearRelayCoursesDeviceData } from "@/lib/study-relay";
import { clearStudyPendingFor, stopStudy } from "@/lib/study-timer";
import { supabase } from "@/lib/supabase";
import { clearTimetableDeviceData } from "@/lib/timetable";
import { useClockFormat } from "@/hooks/use-clock-format";
import { useWidgetSettings } from "@/hooks/use-widget-settings";
import type { ClockFormat } from "@/lib/clock-format";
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

const DESIGN_OPTIONS: readonly {
  value: ThemeDesign;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: "default", label: "기본", icon: Layers },
  { value: "glass", label: "글래스모피즘", icon: Sparkles },
];

const CLOCK_FORMAT_OPTIONS: readonly {
  value: ClockFormat;
  label: string;
}[] = [
  { value: "12h", label: "12시간제" },
  { value: "24h", label: "24시간제" },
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
  const { width } = useWindowDimensions();
  const isWideWeb = width >= 960;
  const { mode, resolvedScheme, setMode, design, setDesign } = useThemeMode();
  const { session, isDevMode } = useAuth();
  const { hiddenTabs, toggleTabVisible, resetTabs } = useTabPreferences();
  const { settings: widgetSettings } = useWidgetSettings();
  const { format: clockFormat, setFormat: setClockFormat } = useClockFormat();
  const {
    iconId: profileIconId,
    Icon: ProfileIcon,
    setProfileIcon,
  } = useProfileIcon();
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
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
      flushGymStore(),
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
        prevUserId ? clearStudyPendingFor(prevUserId) : Promise.resolve(),
        prevUserId ? clearTimetableDeviceData(prevUserId) : Promise.resolve(),
        prevUserId ? clearRelayCoursesDeviceData(prevUserId) : Promise.resolve(),
        prevUserId
          ? AsyncStorage.removeItem(`meoreoseo:today-layout:${prevUserId}`)
          : Promise.resolve(),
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
        "기기에 저장된 할 일, 일정, 습관, 메모, 공부 기록, 운동 기록, 성적, 태그가 모두 삭제됩니다.",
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
        clearGymDeviceData(DEV_USER_ID),
        // 길 그림은 기록의 id 로 찾으므로, 기록을 지우기 전에 id 를 읽는다.
        localListWorkouts("0000-01-01", "9999-12-31")
          .then((rows) => deleteRoutes(rows.map((row) => row.id)))
          .finally(clearLocalDb),
        clearTimetableDeviceData(DEV_USER_ID),
        clearRelayCoursesDeviceData(DEV_USER_ID),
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
    <Screen title="설정" wide={isWideWeb} onBack={leave} hideSettings>
      <View style={isWideWeb ? styles.webColumns : styles.stackCol}>
        <View style={isWideWeb ? styles.webCol : styles.stackCol}>
          <Section title="내 계정" icon={User}>
            <Card>
              <View style={styles.profile}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="프로필 아이콘 변경"
                  accessibilityState={{ expanded: iconPickerOpen }}
                  onPress={() => setIconPickerOpen((prev) => !prev)}
                  style={({ pressed }) => [
                    styles.avatar,
                    {
                      backgroundColor: theme.tintSoft,
                      borderColor: iconPickerOpen ? theme.tint : theme.border,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <ProfileIcon size={22} color={theme.tint} strokeWidth={2} />
                  <View
                    style={[
                      styles.avatarEditBadge,
                      {
                        backgroundColor: theme.backgroundElement,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Pencil
                      size={9}
                      color={theme.textSecondary}
                      strokeWidth={2.2}
                    />
                  </View>
                </Pressable>
                <View style={styles.profileText}>
                  <ThemedText
                    type="default"
                    selectable
                    numberOfLines={1}
                    style={styles.email}
                  >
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    iconPickerOpen ? "아이콘 선택 닫기" : "아이콘 변경"
                  }
                  onPress={() => setIconPickerOpen((prev) => !prev)}
                  style={({ pressed }) => [
                    styles.avatarChangeBtn,
                    {
                      backgroundColor: iconPickerOpen
                        ? theme.tintSoft
                        : theme.backgroundSelected,
                      borderColor: iconPickerOpen ? theme.tint : theme.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <ThemedText
                    type="small"
                    themeColor={iconPickerOpen ? "tint" : "textSecondary"}
                  >
                    {iconPickerOpen ? "닫기" : "아이콘"}
                  </ThemedText>
                </Pressable>
              </View>
              {iconPickerOpen ? (
                <View
                  style={[
                    styles.iconPickerPanel,
                    {
                      backgroundColor: theme.backgroundSelected,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <ThemedText type="small" themeColor="textSecondary">
                    프로필 아이콘 선택
                  </ThemedText>
                  <View style={styles.iconGrid}>
                    {PROFILE_ICONS.map(({ id, label, Icon }) => {
                      const selected = id === profileIconId;
                      return (
                        <Pressable
                          key={id}
                          accessibilityRole="button"
                          accessibilityLabel={`${label} 아이콘 선택`}
                          accessibilityState={{ selected }}
                          onPress={() => {
                            setProfileIcon(id);
                            setIconPickerOpen(false);
                          }}
                          style={({ pressed }) => [
                            styles.iconOption,
                            {
                              backgroundColor: selected
                                ? theme.tint
                                : theme.backgroundElement,
                              borderColor: selected ? theme.tint : theme.border,
                              opacity: pressed ? 0.78 : 1,
                            },
                          ]}
                        >
                          <Icon
                            size={18}
                            color={selected ? theme.onTint : theme.text}
                            strokeWidth={selected ? 2.1 : 1.85}
                          />
                          <ThemedText
                            type="small"
                            numberOfLines={1}
                            style={[
                              styles.iconOptionLabel,
                              {
                                color: selected
                                  ? theme.onTint
                                  : theme.textSecondary,
                              },
                            ]}
                          >
                            {label}
                          </ThemedText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}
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
                icon={(color) => (
                  <LogOut size={14} color={color} strokeWidth={2} />
                )}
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
                  <Clock
                    size={15}
                    color={theme.textSecondary}
                    strokeWidth={2}
                  />
                  <ThemedText type="default" style={styles.cardTitle}>
                    시간 표시 형식
                  </ThemedText>
                </View>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {clockFormat === "12h"
                  ? "12시간제(오전 9:00 · 오후 2:30)로 시간표, 일정, 루틴, 날씨, 위젯을 표시해요."
                  : "24시간제(09:00 · 14:30)로 시간표, 일정, 루틴, 날씨, 위젯을 표시해요."}
              </ThemedText>
              <Segmented
                options={CLOCK_FORMAT_OPTIONS}
                value={clockFormat}
                onChange={setClockFormat}
                singleLine
              />
            </Card>

            <Card>
              <View style={styles.tabHeaderRow}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Sparkles
                    size={15}
                    color={theme.textSecondary}
                    strokeWidth={2}
                  />
                  <ThemedText type="default" style={styles.cardTitle}>
                    디자인 스타일
                  </ThemedText>
                </View>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {design === "glass"
                  ? "다크·라이트 배경에 맞춰 프로스티드 유리 질감과 고대비 솔리드 포인트가 적용돼 있어요."
                  : "깔끔한 단색 카드 스타일을 쓰고 있어요. 글래스모피즘으로 바꿀 수 있어요."}
              </ThemedText>
              <Segmented
                options={DESIGN_OPTIONS}
                value={design}
                onChange={setDesign}
                singleLine
              />
              <View style={styles.designPreviewRow}>
                {(
                  [
                    { value: "default", label: "기본" },
                    { value: "glass", label: "글래스모피즘" },
                  ] as const
                ).map((item) => {
                  const selected = design === item.value;
                  const isGlassPreview = item.value === "glass";
                  const solidPalette =
                    Platform.OS === "web"
                      ? WebColors[resolvedScheme]
                      : Colors[resolvedScheme];
                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setDesign(item.value)}
                      style={({ pressed }) => [
                        styles.designPreviewTile,
                        {
                          backgroundColor: isGlassPreview
                            ? "transparent"
                            : solidPalette.background,
                          borderColor: selected ? theme.tint : theme.border,
                          borderWidth: selected ? 1.5 : 1,
                          opacity: pressed ? 0.8 : 1,
                        },
                      ]}
                    >
                      {isGlassPreview ? (
                        <GlassBackdrop schemeOverride={resolvedScheme} />
                      ) : null}
                      <View
                        style={[
                          styles.designPreviewMiniCard,
                          isGlassPreview
                            ? getGlassSurfaceStyle(resolvedScheme, "card")
                            : {
                                backgroundColor: solidPalette.backgroundElement,
                                borderColor: solidPalette.border,
                              },
                        ]}
                      >
                        <View style={styles.designPreviewMiniHeader}>
                          <View
                            style={[
                              styles.designPreviewLinePrimary,
                              {
                                backgroundColor: isGlassPreview
                                  ? resolvedScheme === "dark"
                                    ? "#FFFFFF"
                                    : "#111318"
                                  : solidPalette.text,
                              },
                            ]}
                          />
                          {isGlassPreview ? (
                            <View
                              style={[
                                styles.designPreviewAccentDot,
                                {
                                  backgroundColor:
                                    resolvedScheme === "dark"
                                      ? "rgba(255, 255, 255, 0.85)"
                                      : "rgba(17, 19, 24, 0.78)",
                                },
                              ]}
                            />
                          ) : null}
                        </View>
                        <View
                          style={[
                            styles.designPreviewLineSecondary,
                            {
                              backgroundColor: isGlassPreview
                                ? resolvedScheme === "dark"
                                  ? "rgba(255, 255, 255, 0.45)"
                                  : "rgba(99, 107, 122, 0.50)"
                                : solidPalette.textSecondary,
                            },
                          ]}
                        />
                      </View>
                      <View style={styles.designPreviewFooter}>
                        <ThemedText
                          type="smallBold"
                          style={{
                            color: selected ? theme.tint : theme.textSecondary,
                          }}
                        >
                          {item.label}
                        </ThemedText>
                        {selected ? (
                          <Check
                            size={13}
                            color={theme.tint}
                            strokeWidth={2.5}
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            {Platform.OS !== "web" ? (
              <Card>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="홈 화면 위젯 설정 열기"
                  onPress={() => router.push("/widget-settings")}
                  style={({ pressed }) => [
                    styles.legalRow,
                    { opacity: pressed ? 0.72 : 1 },
                  ]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Smartphone
                        size={15}
                        color={theme.textSecondary}
                        strokeWidth={2}
                      />
                      <ThemedText type="default" style={styles.cardTitle}>
                        홈 화면 위젯 디자인
                      </ThemedText>
                    </View>
                    <ThemedText type="small" themeColor="textSecondary">
                      {`배경 ${
                        widgetSettings.backgroundMode === "dark"
                          ? "다크"
                          : widgetSettings.backgroundMode === "light"
                            ? "라이트"
                            : widgetSettings.backgroundMode === "weather"
                              ? "날씨"
                              : "시스템"
                      } · 투명도 ${widgetSettings.transparency}% · 글자 ${
                        widgetSettings.textColorMode === "white"
                          ? "흰색"
                          : widgetSettings.textColorMode === "black"
                            ? "검은색"
                            : "자동"
                      }`}
                    </ThemedText>
                  </View>
                  <ChevronRight
                    size={16}
                    color={theme.textSecondary}
                    strokeWidth={2}
                  />
                </Pressable>
              </Card>
            ) : null}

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
                        <Check
                          size={13}
                          color={theme.onTint}
                          strokeWidth={2.4}
                        />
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
        </View>

        <View style={isWideWeb ? styles.webCol : styles.stackCol}>
          <Section title="연동" icon={Link2}>
            <GoogleCalendarCard />
          </Section>

          <Section title="데이터 백업" icon={Download}>
            <Card>
              <ThemedText type="small" themeColor="textSecondary">
                할 일·메모·습관·루틴·공부 기록을 파일로 내려받거나 공유할 수
                있어요.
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

          {Platform.OS !== "web" ? (
            <Section title="알림" icon={Bell}>
              <NotificationSettingsCard />
            </Section>
          ) : null}

          <Section title="앱 정보" icon={Info}>
            <VersionInfoCard />
            <Card>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="개인정보처리방침"
                onPress={() => router.push("/privacy")}
                style={({ pressed }) => [
                  styles.legalRow,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <Shield
                  size={16}
                  color={theme.textSecondary}
                  strokeWidth={1.9}
                />
                <ThemedText type="small" style={styles.legalRowLabel}>
                  개인정보처리방침
                </ThemedText>
                <ChevronRight
                  size={15}
                  color={theme.textSecondary}
                  strokeWidth={2}
                />
              </Pressable>
              <View
                style={[styles.legalDivider, { backgroundColor: theme.border }]}
              />
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="서비스 이용약관"
                onPress={() => router.push("/terms")}
                style={({ pressed }) => [
                  styles.legalRow,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <FileText
                  size={16}
                  color={theme.textSecondary}
                  strokeWidth={1.9}
                />
                <ThemedText type="small" style={styles.legalRowLabel}>
                  서비스 이용약관
                </ThemedText>
                <ChevronRight
                  size={15}
                  color={theme.textSecondary}
                  strokeWidth={2}
                />
              </Pressable>
            </Card>
            <Card>
              <ThemedText type="smallBold" themeColor="textSecondary">
                3D 모델 라이선스 (CC BY 4.0)
              </ThemedText>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={{ fontSize: 12, lineHeight: 18 }}
              >
                &quot;Boeing 777-300ER Model&quot; (
                <ThemedText
                  type="small"
                  themeColor="tint"
                  style={{ fontSize: 12, textDecorationLine: "underline" }}
                  onPress={() => Linking.openURL("https://skfb.ly/oSUMt")}
                >
                  https://skfb.ly/oSUMt
                </ThemedText>
                ) by hakai315 is licensed under Creative Commons Attribution (
                <ThemedText
                  type="small"
                  themeColor="tint"
                  style={{ fontSize: 12, textDecorationLine: "underline" }}
                  onPress={() =>
                    Linking.openURL(
                      "http://creativecommons.org/licenses/by/4.0/",
                    )
                  }
                >
                  http://creativecommons.org/licenses/by/4.0/
                </ThemedText>
                ).
              </ThemedText>
            </Card>
          </Section>
        </View>
      </View>

      <ThemedText
        type="small"
        themeColor="textSecondary"
        style={styles.copyright}
      >
        {COPYRIGHT_TEXT}
      </ThemedText>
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
  stackCol: {
    gap: Spacing.three,
  },
  webColumns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.four,
  },
  webCol: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.three,
  },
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
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  avatarEditBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarChangeBtn: {
    paddingHorizontal: Spacing.two + 2,
    paddingVertical: 6,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  iconPickerPanel: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.two + 4,
    gap: Spacing.two,
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  iconOption: {
    width: 68,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: Radius.medium,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  iconOptionLabel: {
    fontSize: 11,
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
    borderRadius: Radius.small + 2,
    borderWidth: 1,
  },
  exportRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.two,
  },
  designPreviewRow: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  designPreviewTile: {
    flex: 1,
    borderRadius: Radius.medium,
    padding: Spacing.two + 2,
    gap: Spacing.two,
    overflow: "hidden",
  },
  designPreviewMiniCard: {
    borderRadius: Radius.medium,
    borderWidth: 1,
    padding: Spacing.two,
    gap: 5,
  },
  designPreviewMiniHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  designPreviewAccentDot: {
    width: 7,
    height: 7,
    borderRadius: Radius.full,
  },
  designPreviewLinePrimary: {
    width: "66%",
    height: 7,
    borderRadius: Radius.full,
  },
  designPreviewLineSecondary: {
    width: "44%",
    height: 5,
    borderRadius: Radius.full,
    opacity: 0.7,
  },
  designPreviewFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  legalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two + 2,
    paddingVertical: 4,
  },
  legalRowLabel: {
    flex: 1,
  },
  legalDivider: {
    height: StyleSheet.hairlineWidth,
  },
  copyright: {
    textAlign: "center",
    fontSize: 12,
    opacity: 0.72,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.three,
  },
});
