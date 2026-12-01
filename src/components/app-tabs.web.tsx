import { Image } from 'expo-image';
import { Link, usePathname } from 'expo-router';
import {
  TabList,
  TabSlot,
  TabTrigger,
  Tabs,
  type TabListProps,
  type TabTriggerSlotProps,
} from 'expo-router/ui';
import {
  Calendar,
  CheckSquare,
  Search,
  StickyNote,
  Sun,
  Timer,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, StyleSheet, useWindowDimensions, View, type PressableProps } from 'react-native';

import { openCommandPalette } from '@/components/command-palette';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme } from '@/hooks/use-theme';
import { useTabPreferences } from '@/lib/tab-preferences';

import { ThemedText } from './themed-text';

/** 웹용 위쪽 메뉴. 휴대폰 탭 막대와 같은 화면으로 이동한다. */
export default function AppTabs() {
  const { hiddenTabs } = useTabPreferences();

  return (
    <Tabs style={styles.root}>
      <TabList asChild>
        <TabBar>
          <TabTrigger name="today" href="/" asChild>
            <TabButton Icon={Sun}>오늘</TabButton>
          </TabTrigger>
          {!hiddenTabs.has('/todos') ? (
            <TabTrigger name="todos" href="/todos" asChild>
              <TabButton Icon={CheckSquare}>할 일</TabButton>
            </TabTrigger>
          ) : null}
          {!hiddenTabs.has('/calendar') ? (
            <TabTrigger name="calendar" href="/calendar" asChild>
              <TabButton Icon={Calendar}>일정</TabButton>
            </TabTrigger>
          ) : null}
          {!hiddenTabs.has('/study') ? (
            <TabTrigger name="study" href="/study" asChild>
              <TabButton Icon={Timer}>공부</TabButton>
            </TabTrigger>
          ) : null}
          {!hiddenTabs.has('/notes') ? (
            <TabTrigger name="notes" href="/notes" asChild>
              <TabButton Icon={StickyNote}>메모</TabButton>
            </TabTrigger>
          ) : null}
          {!hiddenTabs.has('/money') ? (
            <TabTrigger name="money" href="/money" asChild>
              <TabButton Icon={Wallet}>가계부</TabButton>
            </TabTrigger>
          ) : null}
        </TabBar>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

function TabButton({
  children,
  isFocused,
  Icon,
  ...props
}: TabTriggerSlotProps & { Icon: LucideIcon }) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const fg = isFocused ? (isDark ? theme.text : theme.tint) : theme.textSecondary;

  return (
    <Pressable
      // TabTrigger 가 넘겨주는 속성(누르면 이동 등)을 그대로 버튼에 전달한다.
      {...(props as PressableProps)}
      style={({ pressed }) => [
        styles.tabButton,
        {
          backgroundColor: isFocused ? (isDark ? '#1E1E24' : theme.tintSoft) : 'transparent',
          borderColor: isFocused && isDark ? '#2C2C34' : 'transparent',
          borderWidth: 1,
        },
        pressed && styles.pressed,
      ]}>
      <Icon size={15} color={fg} strokeWidth={isFocused ? 2.1 : 1.75} />
      <ThemedText
        type={isFocused ? 'smallBold' : 'small'}
        themeColor={isFocused ? (isDark ? 'text' : 'tint') : 'textSecondary'}>
        {children}
      </ThemedText>
    </Pressable>
  );
}

function TabBar(props: TabListProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const wideRoute = pathname === '/' || pathname === '/notes' || pathname === '/money';
  const barMaxWidth = wideRoute && width >= 960 ? 1080 : MaxContentWidth;

  return (
    <View
      {...props}
      style={[
        styles.bar,
        {
          backgroundColor: scheme === 'dark' ? '#0A0A0C' : theme.backgroundElement,
          borderBottomColor: theme.border,
        },
      ]}>
      <View style={[styles.barInner, { maxWidth: barMaxWidth }]}>
        <HomeLogo />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="전역 검색 및 빠른 추가 열기"
          onPress={openCommandPalette}
          style={({ pressed }) => [
            styles.cmdBtn,
            {
              backgroundColor: scheme === 'dark' ? '#141418' : theme.backgroundSelected,
              borderColor: theme.border,
              opacity: pressed ? 0.72 : 1,
            },
          ]}>
          <Search size={13} color={theme.textSecondary} strokeWidth={2} />
          <ThemedText type="small" themeColor="textSecondary">
            검색 · 추가
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.kbdHint}>
            ⌘K
          </ThemedText>
        </Pressable>
        <View style={styles.tabs}>{props.children}</View>
      </View>
    </View>
  );
}

/** 멀어서 로고. 누르면 첫 화면(오늘)으로 간다. */
function HomeLogo() {
  // Link 가 버튼의 모양(style)을 덮어쓰지 않도록, 자리 잡기는 바깥 View 가 맡는다.
  return (
    <View style={styles.brand}>
      <Link href="/" asChild>
        <Pressable accessibilityRole="link" accessibilityLabel="멀어서 홈으로" style={styles.logoButton}>
          <Image
            source={require('@/assets/images/logo-mark.png')}
            style={styles.logo}
            contentFit="contain"
          />
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  bar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
  barInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: Spacing.three,
    rowGap: Spacing.one,
  },
  // 로고 버튼은 왼쪽 끝, 메뉴는 오른쪽 끝에 둔다.
  brand: {
    marginRight: 'auto',
  },
  logoButton: {
    borderRadius: Radius.small,
    overflow: 'hidden',
  },
  logo: {
    width: 36,
    height: 36,
  },
  cmdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  kbdHint: {
    fontSize: 11,
    opacity: 0.75,
  },
  tabs: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  tabButton: {
    minHeight: 36,
    paddingHorizontal: Spacing.three - 4,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pressed: {
    opacity: 0.7,
  },
});
