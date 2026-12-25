import { Image } from 'expo-image';
import { Link, router, usePathname } from 'expo-router';
import {
  ArrowUpDown,
  BarChart3,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  GripVertical,
  ListChecks,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  StickyNote,
  Sun,
  Timer,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type PropsWithChildren } from 'react';
import {
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { openCommandPalette } from '@/components/command-palette';
import { ThemedText } from '@/components/themed-text';
import {
  GlassBackdrop,
  SharedGlassBackdropProvider,
  getGlassSurfaceStyle,
} from '@/components/ui/glass-surface';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { isSameNavOrder, moveNavItem, readNavOrder, saveNavOrder } from '@/lib/nav-order';
import {
  CUSTOMIZABLE_TABS,
  useTabPreferences,
  type CustomizableTabPath,
} from '@/lib/tab-preferences';

const DESKTOP_BREAKPOINT = 960;
/** 이보다 좁으면 위쪽 메뉴가 한 줄에 안 들어가서 아이콘을 뺀다. */
const COMPACT_TOP_BAR_WIDTH = 520;
const SIDEBAR_STORAGE_KEY = 'meoreoseo:web-sidebar-collapsed';

type NavHref =
  | '/'
  | '/todos'
  | '/calendar'
  | '/study'
  | '/notes'
  | '/habits'
  | '/routines'
  | '/workouts'
  | '/report'
  | '/settings';

type NavItem = {
  href: NavHref;
  label: string;
  Icon: LucideIcon;
  match: (pathname: string) => boolean;
};

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: '오늘', Icon: Sun, match: (p) => p === '/' },
  { href: '/todos', label: '할 일', Icon: CheckSquare, match: (p) => p === '/todos' },
  { href: '/calendar', label: '일정', Icon: Calendar, match: (p) => p === '/calendar' },
  {
    href: '/study',
    label: '공부',
    Icon: Timer,
    match: (p) => p === '/study' || p.startsWith('/study-group/'),
  },
  {
    href: '/notes',
    label: '메모',
    Icon: StickyNote,
    match: (p) => p === '/notes' || p.startsWith('/note/'),
  },
  // 습관과 루틴은 한 메뉴로 묶는다. 화면 위쪽 버튼(루틴 / 습관)으로 서로 오간다.
  {
    href: '/routines',
    label: '루틴·습관',
    Icon: ListChecks,
    match: (p) => p === '/routines' || p === '/habits',
  },
  {
    href: '/workouts',
    label: '운동',
    Icon: Dumbbell,
    match: (p) => p === '/workouts' || p.startsWith('/gym/'),
  },
  { href: '/report', label: '리포트', Icon: BarChart3, match: (p) => p === '/report' },
];

const DEFAULT_NAV_ORDER: readonly NavHref[] = NAV_ITEMS.map((item) => item.href);

/** 설정의 "탭 표시 설정"에서 끌 수 있는 메뉴 */
const HIDEABLE_TABS = new Set<string>(CUSTOMIZABLE_TABS.map((tab) => tab.path));

const SHELL_EXCLUDED_PATHS = new Set(['/sign-in', '/auth-callback']);

function readInitialCollapsed(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    }
  } catch {
    // ignore storage errors
  }
  return false;
}

/**
 * 웹 전용 영구 앱 셸.
 * - 로그인된 모든 화면(오늘·할 일·일정·공부·메모 + 습관·루틴·리포트·설정)에서
 *   왼쪽 사이드바가 끊김 없이 유지되며 부드럽게 접히고 펼쳐진다.
 * - 경로가 바뀔 때 본문 영역에 자연스러운 전환 애니메이션을 적용한다.
 */
export function WebShell({
  enabled,
  children,
}: PropsWithChildren<{ enabled: boolean }>) {
  const pathname = usePathname();
  const { hiddenTabs } = useTabPreferences();
  const theme = useTheme();
  const { resolvedScheme: scheme, isGlass } = useThemeMode();
  const { width } = useWindowDimensions();
  const responsive = useResponsive();
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const [tooltip, setTooltip] = useState<{ label: string; top: number } | null>(null);
  const [navOrder, setNavOrder] = useState(() => readNavOrder(DEFAULT_NAV_ORDER));
  const [editingOrder, setEditingOrder] = useState(false);
  const [draggingHref, setDraggingHref] = useState<NavHref | null>(null);
  const navListRef = useRef<ComponentRef<typeof View>>(null);
  const contentRef = useRef<ComponentRef<typeof View>>(null);
  const prevPathRef = useRef(pathname);

  const showShell = enabled && !SHELL_EXCLUDED_PATHS.has(pathname);
  const isDesktop = width >= DESKTOP_BREAKPOINT;
  const isCompactTopBar = width < COMPACT_TOP_BAR_WIDTH;

  const visibleNavItems = useMemo(
    () =>
      navOrder
        .map((href) => NAV_ITEMS.find((item) => item.href === href))
        .filter((item): item is NavItem => item !== undefined)
        .filter(
          (item) =>
            !HIDEABLE_TABS.has(item.href) ||
            !hiddenTabs.has(item.href as CustomizableTabPath),
        ),
    [navOrder, hiddenTabs],
  );

  // 바꾼 메뉴 순서를 이 브라우저에 저장한다.
  useEffect(() => {
    saveNavOrder(navOrder, DEFAULT_NAV_ORDER);
  }, [navOrder]);

  // 순서 편집 중 메뉴를 끌면, 포인터가 있는 줄로 바로 옮긴다.
  useEffect(() => {
    if (!draggingHref) return;
    const visible = visibleNavItems.map((item) => item.href);

    const handleMove = (event: PointerEvent) => {
      const list = navListRef.current as unknown as HTMLElement | null;
      if (!list) return;
      const rect = list.getBoundingClientRect();
      if (rect.height <= 0) return;
      const index = Math.floor(((event.clientY - rect.top) / rect.height) * visible.length);
      setNavOrder((prev) => moveNavItem(prev, visible, draggingHref, index));
    };
    const handleEnd = () => setDraggingHref(null);

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleEnd);
    window.addEventListener('pointercancel', handleEnd);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleEnd);
      window.removeEventListener('pointercancel', handleEnd);
    };
  }, [draggingHref, visibleNavItems]);

  // 웹 전역 스크롤바 숨김 (스크롤 기능은 유지)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const styleId = 'meoreoseo-hide-scrollbars';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent =
      '* { scrollbar-width: none !important; -ms-overflow-style: none !important; }\n' +
      '*::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }';
    document.head.appendChild(style);
  }, []);

  // 경로 전환 시 본문 영역에 자연스러운 페이드/슬라이드 전환 애니메이션을 재생한다.
  useEffect(() => {
    if (!showShell) {
      prevPathRef.current = pathname;
      return;
    }
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    const el = contentRef.current as unknown as HTMLElement | null;
    if (!el || typeof el.style === 'undefined') return;
    el.style.animation = 'none';
    // 브라우저 리플로우를 유도해 같은 키프레임 애니메이션을 매 전환마다 새로 시작한다.
    void el.offsetHeight;
    el.style.animation = isGlass
      ? 'meoreoseo-page-enter-glass 240ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'meoreoseo-page-enter 280ms cubic-bezier(0.22, 1, 0.36, 1)';
  }, [pathname, isGlass, showShell]);

  if (!showShell) {
    return <>{children}</>;
  }

  function toggleCollapsed() {
    setTooltip(null);
    setEditingOrder(false);
    setCollapsed((prev) => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
        }
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function toggleOrderEditing() {
    // 접힌 사이드바에는 편집 버튼을 놓을 자리가 없어서 먼저 펼친다.
    if (!editingOrder && collapsed) toggleCollapsed();
    setTooltip(null);
    setEditingOrder(!editingOrder);
  }

  function stepNavItem(href: NavHref, index: number, direction: -1 | 1) {
    const visible = visibleNavItems.map((item) => item.href);
    setNavOrder((prev) => moveNavItem(prev, visible, href, index + direction));
  }

  function showTooltip(label: string, event: unknown) {
    if (!collapsed) return;
    const target = (event as { currentTarget?: HTMLElement } | null)?.currentTarget;
    if (!target || typeof target.getBoundingClientRect !== 'function') return;
    const rect = target.getBoundingClientRect();
    setTooltip({ label, top: rect.top + rect.height / 2 });
  }

  function hideTooltip() {
    setTooltip(null);
  }

  function go(href: NavHref) {
    setTooltip(null);
    if (pathname === href) return;
    router.navigate(href);
  }

  const visibleTopBarTabs = visibleNavItems.filter(
    (item) => item.href === '/' || HIDEABLE_TABS.has(item.href),
  );

  const isDark = scheme === 'dark';
  const headerGlass = isGlass ? getGlassSurfaceStyle(scheme, 'header') : null;
  const surfaceBg = headerGlass
    ? headerGlass.backgroundColor
    : isDark
      ? '#0A0A0B'
      : '#FFFFFF';

  const activeBg = isGlass
    ? isDark
      ? 'rgba(255, 255, 255, 0.10)'
      : 'rgba(9, 9, 11, 0.07)'
    : isDark
      ? '#18181B'
      : '#F4F4F5';
  const activeBorder = isGlass
    ? isDark
      ? 'rgba(255, 255, 255, 0.14)'
      : 'rgba(9, 9, 11, 0.08)'
    : isDark
      ? '#27272A'
      : '#E4E4E7';

  const CollapseIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const isSettingsActive = pathname === '/settings' || pathname === '/account';

  function renderSidebarButton(item: NavItem) {
    const active = item.match(pathname);
    const fg = active ? (isDark ? theme.text : theme.tint) : theme.textSecondary;
    const Icon = item.Icon;
    return (
      <Pressable
        key={item.href}
        accessibilityRole="link"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: active }}
        onPress={() => go(item.href)}
        onHoverIn={(e) => showTooltip(item.label, e)}
        onHoverOut={hideTooltip}
        style={({ pressed, hovered }) => [
          styles.sidebarItem,
          styles.smoothItem,
          {
            backgroundColor: active
              ? activeBg
              : hovered || pressed
                ? theme.backgroundSelected
                : 'transparent',
            borderColor: active ? activeBorder : 'transparent',
            borderWidth: 1,
          },
          pressed && styles.pressed,
        ]}>
        <View style={styles.iconSlot}>
          <Icon size={17} color={fg} strokeWidth={active ? 2.1 : 1.8} />
        </View>
        <View
          pointerEvents={collapsed ? 'none' : 'auto'}
          style={[
            styles.labelWrap,
            collapsed ? styles.labelHidden : styles.labelVisible,
          ]}>
          <ThemedText
            type={active ? 'smallBold' : 'small'}
            themeColor={active ? (isDark ? 'text' : 'tint') : 'textSecondary'}
            numberOfLines={1}
            style={styles.noWrapText}>
            {item.label}
          </ThemedText>
        </View>
      </Pressable>
    );
  }

  /** 순서 편집 중에 보이는 줄. 끌거나 위·아래 버튼으로 옮긴다. */
  function renderOrderRow(item: NavItem, index: number) {
    const Icon = item.Icon;
    const dragging = draggingHref === item.href;
    const isFirst = index === 0;
    const isLast = index === visibleNavItems.length - 1;
    return (
      <View
        key={item.href}
        style={[
          styles.sidebarItem,
          {
            backgroundColor: dragging ? theme.backgroundSelected : 'transparent',
            borderColor: dragging ? theme.tint : theme.border,
            borderWidth: 1,
          },
        ]}>
        <View
          onPointerDown={(event) => {
            if (event.nativeEvent.button === 0) setDraggingHref(item.href);
          }}
          style={[styles.dragArea, dragging ? styles.dragAreaActive : null]}>
          <GripVertical size={14} color={theme.textSecondary} strokeWidth={2} />
          <Icon size={16} color={theme.text} strokeWidth={1.8} />
          <ThemedText type="small" numberOfLines={1} style={[styles.noWrapText, styles.dragLabel]}>
            {item.label}
          </ThemedText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.label} 위로 옮기기`}
          disabled={isFirst}
          onPress={() => stepNavItem(item.href, index, -1)}
          style={({ pressed }) => [
            styles.orderBtn,
            { opacity: isFirst ? 0.25 : pressed ? 0.6 : 1 },
          ]}>
          <ChevronUp size={15} color={theme.text} strokeWidth={2.2} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.label} 아래로 옮기기`}
          disabled={isLast}
          onPress={() => stepNavItem(item.href, index, 1)}
          style={({ pressed }) => [
            styles.orderBtn,
            { opacity: isLast ? 0.25 : pressed ? 0.6 : 1 },
          ]}>
          <ChevronDown size={15} color={theme.text} strokeWidth={2.2} />
        </Pressable>
      </View>
    );
  }

  /** 사이드바 아래쪽의 작은 동작 버튼(순서 편집, 기본 순서 등) */
  function renderSidebarAction(label: string, Icon: LucideIcon, onPress: () => void) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        onHoverIn={(e) => showTooltip(label, e)}
        onHoverOut={hideTooltip}
        style={({ pressed, hovered }) => [
          styles.sidebarItem,
          styles.smoothItem,
          {
            backgroundColor: hovered || pressed ? theme.backgroundSelected : 'transparent',
            borderColor: 'transparent',
            borderWidth: 1,
          },
          pressed && styles.pressed,
        ]}>
        <View style={styles.iconSlot}>
          <Icon size={16} color={theme.textSecondary} strokeWidth={1.85} />
        </View>
        <View
          pointerEvents={collapsed ? 'none' : 'auto'}
          style={[styles.labelWrap, collapsed ? styles.labelHidden : styles.labelVisible]}>
          <ThemedText
            type="small"
            themeColor="textSecondary"
            numberOfLines={1}
            style={styles.noWrapText}>
            {label}
          </ThemedText>
        </View>
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.root,
        isDesktop && styles.rootDesktop,
        { backgroundColor: theme.background },
      ]}>
      <GlassBackdrop />

      {isDesktop ? (
        <View
          style={[
            styles.sidebar,
            collapsed
              ? styles.sidebarCollapsed
              : { width: responsive.sidebarWidth },
            styles.sidebarTransition,
            headerGlass,
            {
              backgroundColor: surfaceBg,
              borderRightColor: theme.border,
            },
          ]}>
          <View style={styles.sidebarHeader}>
            <HomeLogo
              collapsed={collapsed}
              onHoverIn={(e) => showTooltip('멀어서 홈', e)}
              onHoverOut={hideTooltip}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="전역 검색 및 빠른 추가 열기"
            onPress={() => {
              hideTooltip();
              openCommandPalette();
            }}
            onHoverIn={(e) => showTooltip('검색 · 추가 (⌘K)', e)}
            onHoverOut={hideTooltip}
            style={({ pressed, hovered }) => [
              styles.sidebarCmdBtn,
              styles.smoothItem,
              isGlass && getGlassSurfaceStyle(scheme, 'pill'),
              {
                backgroundColor: isGlass
                  ? theme.backgroundElement
                  : isDark
                    ? '#121214'
                    : theme.backgroundSelected,
                borderColor: hovered ? theme.tint : theme.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}>
            <View style={styles.iconSlot}>
              <Search size={14} color={theme.textSecondary} strokeWidth={2} />
            </View>
            <View
              pointerEvents={collapsed ? 'none' : 'auto'}
              style={[
                styles.cmdLabelWrap,
                collapsed ? styles.labelHidden : styles.labelVisible,
              ]}>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                numberOfLines={1}
                style={[styles.noWrapText, { flex: 1 }]}>
                검색 · 추가
              </ThemedText>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                style={[styles.kbdHint, styles.noWrapText]}>
                ⌘K
              </ThemedText>
            </View>
          </Pressable>

          <View ref={navListRef} style={styles.sidebarNavList}>
            {visibleNavItems.map(editingOrder ? renderOrderRow : renderSidebarButton)}
          </View>

          <View style={styles.sidebarSpacer} />

          <View style={[styles.sidebarFooter, { borderTopColor: theme.border }]}>
            {editingOrder && !isSameNavOrder(navOrder, DEFAULT_NAV_ORDER)
              ? renderSidebarAction('기본 순서로', RotateCcw, () =>
                  setNavOrder([...DEFAULT_NAV_ORDER]),
                )
              : null}
            {editingOrder
              ? renderSidebarAction('편집 완료', Check, toggleOrderEditing)
              : renderSidebarAction('메뉴 순서 편집', ArrowUpDown, toggleOrderEditing)}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
              onPress={toggleCollapsed}
              onHoverIn={(e) => showTooltip('사이드바 펼치기', e)}
              onHoverOut={hideTooltip}
              style={({ pressed, hovered }) => [
                styles.sidebarItem,
                styles.smoothItem,
                {
                  backgroundColor:
                    hovered || pressed ? theme.backgroundSelected : 'transparent',
                  borderColor: 'transparent',
                  borderWidth: 1,
                },
                pressed && styles.pressed,
              ]}>
              <View style={styles.iconSlot}>
                <CollapseIcon size={16} color={theme.textSecondary} strokeWidth={1.85} />
              </View>
              <View
                pointerEvents={collapsed ? 'none' : 'auto'}
                style={[
                  styles.labelWrap,
                  collapsed ? styles.labelHidden : styles.labelVisible,
                ]}>
                <ThemedText
                  type="small"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  style={styles.noWrapText}>
                  사이드바 접기
                </ThemedText>
              </View>
            </Pressable>

            <Pressable
              accessibilityRole="link"
              accessibilityLabel="설정"
              accessibilityState={{ selected: isSettingsActive }}
              onPress={() => go('/settings')}
              onHoverIn={(e) => showTooltip('설정', e)}
              onHoverOut={hideTooltip}
              style={({ pressed, hovered }) => [
                styles.sidebarItem,
                styles.smoothItem,
                {
                  backgroundColor: isSettingsActive
                    ? activeBg
                    : hovered || pressed
                      ? theme.backgroundSelected
                      : 'transparent',
                  borderColor: isSettingsActive ? activeBorder : 'transparent',
                  borderWidth: 1,
                },
                pressed && styles.pressed,
              ]}>
              <View style={styles.iconSlot}>
                <Settings
                  size={16}
                  color={isSettingsActive ? (isDark ? theme.text : theme.tint) : theme.textSecondary}
                  strokeWidth={isSettingsActive ? 2.1 : 1.85}
                />
              </View>
              <View
                pointerEvents={collapsed ? 'none' : 'auto'}
                style={[
                  styles.labelWrap,
                  collapsed ? styles.labelHidden : styles.labelVisible,
                ]}>
                <ThemedText
                  type={isSettingsActive ? 'smallBold' : 'small'}
                  themeColor={isSettingsActive ? (isDark ? 'text' : 'tint') : 'textSecondary'}
                  numberOfLines={1}
                  style={styles.noWrapText}>
                  설정
                </ThemedText>
              </View>
            </Pressable>
          </View>
        </View>
      ) : (
        <View
          style={[
            styles.bar,
            headerGlass,
            {
              backgroundColor: surfaceBg,
              borderBottomColor: theme.border,
            },
          ]}>
          <View style={[styles.barInner, { maxWidth: MaxContentWidth }]}>
            <HomeLogo collapsed inTopBar />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="전역 검색 및 빠른 추가 열기"
              onPress={openCommandPalette}
              style={({ pressed }) => [
                styles.cmdBtn,
                isGlass && getGlassSurfaceStyle(scheme, 'pill'),
                {
                  backgroundColor: isGlass
                    ? theme.backgroundElement
                    : isDark
                      ? '#141418'
                      : theme.backgroundSelected,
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
            <View style={styles.tabs}>
              {visibleTopBarTabs.map((item) => {
                const active = item.match(pathname);
                const fg = active ? (isDark ? theme.text : theme.tint) : theme.textSecondary;
                const Icon = item.Icon;
                return (
                  <Pressable
                    key={item.href}
                    accessibilityRole="link"
                    accessibilityState={{ selected: active }}
                    onPress={() => go(item.href)}
                    style={({ pressed }) => [
                      styles.tabButton,
                      isCompactTopBar && styles.tabButtonCompact,
                      styles.smoothItem,
                      {
                        backgroundColor: active ? activeBg : 'transparent',
                        borderColor: active ? activeBorder : 'transparent',
                        borderWidth: 1,
                      },
                      pressed && styles.pressed,
                    ]}>
                    {isCompactTopBar ? null : (
                      <Icon size={15} color={fg} strokeWidth={active ? 2.1 : 1.75} />
                    )}
                    <ThemedText
                      type={active ? 'smallBold' : 'small'}
                      themeColor={active ? (isDark ? 'text' : 'tint') : 'textSecondary'}>
                      {item.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      )}

      <SharedGlassBackdropProvider>
        <View ref={contentRef} style={styles.slot}>
          {children}
        </View>
      </SharedGlassBackdropProvider>

      {isDesktop && collapsed && tooltip ? (
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            {
              top: tooltip.top,
              backgroundColor: isDark ? '#1B1B22' : '#111318',
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.16)'
                : 'rgba(15, 23, 42, 0.14)',
            },
          ]}>
          <ThemedText type="smallBold" style={styles.tooltipText} numberOfLines={1}>
            {tooltip.label}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

/** 멀어서 로고. 누르면 첫 화면(오늘)으로 간다. */
function HomeLogo({
  collapsed,
  inTopBar = false,
  onHoverIn,
  onHoverOut,
}: {
  collapsed: boolean;
  inTopBar?: boolean;
  onHoverIn?: (event: unknown) => void;
  onHoverOut?: () => void;
}) {
  const scheme = useColorScheme();
  const logoSource =
    scheme === 'dark'
      ? require('@/assets/images/meoreoseo-white-logo.png')
      : require('@/assets/images/meoreoseo-black-logo.png');

  return (
    <View style={inTopBar ? styles.brandTopBar : styles.brandSidebar}>
      <Link href="/" asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="멀어서 홈으로"
          onHoverIn={onHoverIn}
          onHoverOut={onHoverOut}
          style={styles.logoButton}>
          <View style={inTopBar ? undefined : styles.logoSlot}>
            <Image
              source={logoSource}
              style={styles.logo}
              contentFit="contain"
            />
          </View>
          {!inTopBar ? (
            <View
              pointerEvents={collapsed ? 'none' : 'auto'}
              style={[
                styles.labelWrap,
                collapsed ? styles.labelHidden : styles.labelVisible,
              ]}>
              <ThemedText
                type="default"
                style={[styles.brandTitle, styles.noWrapText]}
                numberOfLines={1}>
                멀어서
              </ThemedText>
            </View>
          ) : null}
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  rootDesktop: {
    flexDirection: 'row',
  },
  slot: {
    flex: 1,
    minWidth: 0,
  },
  // ── Desktop Sidebar ──
  sidebar: {
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.three,
    paddingHorizontal: 12,
    gap: Spacing.three,
    overflow: 'hidden',
    flexShrink: 0,
  },
  sidebarExpanded: {
    width: 232,
  },
  sidebarCollapsed: {
    width: 68,
  },
  sidebarTransition: {
    transitionProperty: 'width',
    transitionDuration: '260ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as unknown as ViewStyle,
  smoothItem: {
    transitionProperty: 'background-color, border-color, color, opacity',
    transitionDuration: '180ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as unknown as ViewStyle,
  iconSlot: {
    width: 42,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  logoSlot: {
    width: 44,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  labelWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
    overflow: 'hidden',
    transitionProperty: 'opacity, transform',
    transitionDuration: '220ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as unknown as ViewStyle,
  cmdLabelWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
    transitionProperty: 'opacity, transform',
    transitionDuration: '220ms',
    transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
  } as unknown as ViewStyle,
  labelVisible: {
    opacity: 1,
    transform: [{ translateX: 0 }],
  },
  labelHidden: {
    opacity: 0,
    transform: [{ translateX: -10 }],
  },
  noWrapText: {
    whiteSpace: 'nowrap',
  } as unknown as ViewStyle,
  sidebarHeader: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  sidebarCmdBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    height: 38,
    borderRadius: Radius.medium,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sidebarNavList: {
    width: '100%',
    gap: 3,
  },
  sidebarItem: {
    width: '100%',
    minHeight: 38,
    borderRadius: Radius.medium,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  dragArea: {
    flex: 1,
    minWidth: 0,
    height: 36,
    paddingLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    cursor: 'grab',
    userSelect: 'none',
    touchAction: 'none',
  } as unknown as ViewStyle,
  dragAreaActive: {
    cursor: 'grabbing',
  } as unknown as ViewStyle,
  dragLabel: {
    flexShrink: 1,
  },
  orderBtn: {
    width: 26,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sidebarSpacer: {
    flex: 1,
  },
  sidebarFooter: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two + 2,
    gap: 3,
  },
  // ── Narrow Web Top Bar ──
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
  brandTopBar: {
    marginRight: 'auto',
  },
  brandSidebar: {
    width: '100%',
    minWidth: 0,
  },
  logoButton: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.small,
    overflow: 'hidden',
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: Radius.small,
    flexShrink: 0,
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  cmdBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: Radius.medium,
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
    borderRadius: Radius.medium,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  tabButtonCompact: {
    paddingHorizontal: 9,
  },
  pressed: {
    opacity: 0.7,
  },
  tooltip: {
    position: 'fixed',
    left: 78,
    transform: [{ translateY: '-50%' }],
    zIndex: 1000,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.small,
    borderWidth: 1,
    boxShadow: '0 8px 20px rgba(0, 0, 0, 0.28)',
    pointerEvents: 'none',
  } as unknown as ViewStyle,
  tooltipText: {
    color: '#FFFFFF',
    fontSize: 12,
    whiteSpace: 'nowrap',
  } as unknown as ViewStyle,
});
