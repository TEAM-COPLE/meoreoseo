import type { LucideIcon } from 'lucide-react-native';
import { Minus, Plus, Trophy } from 'lucide-react-native';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ConfirmOverlaySlot } from '@/components/ui/confirm-modal';
import { getGlassSurfaceStyle } from '@/components/ui/glass-surface';
import { ModalHeader, ThemedModal } from '@/components/ui/themed-modal';
import { Radius, Spacing } from '@/constants/theme';
import { useColorScheme, useTheme, useThemeMode } from '@/hooks/use-theme';
import { groupLetter } from '@/lib/gym';

/** 헬스 화면들이 함께 쓰는 작은 부품들 */

/** 최고 기록을 나타내는 금색. 밝은 화면에서는 글자가 읽히도록 더 진하게 쓴다. */
export function useGold(): string {
  return useColorScheme() === 'dark' ? '#FBBF24' : '#B45309';
}

/** 슈퍼세트 묶음마다 다른 색. 묶음이 많으면 처음 색부터 다시 쓴다. */
const GROUP_COLORS = {
  light: ['#2563EB', '#C2410C', '#7C3AED', '#0F766E'],
  dark: ['#60A5FA', '#FB923C', '#A78BFA', '#2DD4BF'],
} as const;

export function useGroupColor(group: number | null | undefined): string | null {
  const scheme = useColorScheme();
  if (!group) return null;
  const colors = GROUP_COLORS[scheme];
  return colors[(group - 1) % colors.length];
}

/** 슈퍼세트 묶음 글자. 예: "슈퍼세트 A" */
export function GroupBadge({ group }: { group: number }) {
  const color = useGroupColor(group) ?? undefined;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <ThemedText type="smallBold" style={[styles.badgeText, { color }]}>
        슈퍼세트 {groupLetter(group)}
      </ThemedText>
    </View>
  );
}

/** 최고 기록 표시. 예: 🏆 최고 무게 */
export function RecordBadge({ label }: { label: string }) {
  const gold = useGold();
  return (
    <View style={[styles.badge, { borderColor: gold }]}>
      <Trophy size={11} color={gold} strokeWidth={2.2} />
      <ThemedText type="smallBold" style={[styles.badgeText, { color: gold }]}>
        {label}
      </ThemedText>
    </View>
  );
}

/** 고르거나 켜고 끄는 알약 모양 단추 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon: Icon,
  disabled = false,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const color = selected ? theme.onTint : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? theme.tint : theme.backgroundSelected,
          borderColor: selected ? theme.tint : theme.border,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}>
      {Icon ? <Icon size={13} color={color} strokeWidth={2} /> : null}
      <ThemedText type={selected ? 'smallBold' : 'small'} style={[styles.chipText, { color }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

/** 단추가 많으면 다음 줄로 넘어가는 알약 묶음 */
export function ChipRow({ children }: PropsWithChildren) {
  return <View style={styles.chipRow}>{children}</View>;
}

/** 아이콘만 있는 네모 단추 */
export function IconButton({
  icon: Icon,
  label,
  onPress,
  disabled = false,
  color,
  plain = false,
}: {
  icon: LucideIcon;
  /** 화면 낭독기가 읽어 줄 이름 */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  color?: string;
  /** true 면 바탕 없이 아이콘만 보인다 */
  plain?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        {
          backgroundColor: plain ? 'transparent' : theme.backgroundSelected,
          opacity: disabled ? 0.3 : pressed ? 0.6 : 1,
        },
      ]}>
      <Icon size={17} color={color ?? theme.text} strokeWidth={2} />
    </Pressable>
  );
}

/** 화면 가운데에 뜨는 창. 바깥을 누르면 닫힌다. 내용이 길면 안에서 스크롤된다. */
export function Sheet({
  title,
  icon,
  onClose,
  footer,
  maxWidth = 440,
  scroll = true,
  children,
}: PropsWithChildren<{
  title: string;
  icon?: ReactNode;
  onClose: () => void;
  /** 스크롤되지 않고 아래에 늘 보이는 단추들 */
  footer?: ReactNode;
  maxWidth?: number;
  /** false 면 안의 목록이 직접 스크롤한다 */
  scroll?: boolean;
}>) {
  return (
    <ThemedModal
      visible
      onClose={onClose}
      maxWidth={maxWidth}
      dismissOnBackdrop
      overlaySlot={<ConfirmOverlaySlot />}>
      <ModalHeader title={title} icon={icon} onClose={onClose} />
      {scroll ? (
        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        children
      )}
      {footer}
    </ThemedModal>
  );
}

/** 메뉴 한 줄. 오른쪽에 지금 값을 보여 줄 수 있다. */
export function MenuRow({
  icon: Icon,
  label,
  description,
  value,
  onPress,
  danger = false,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  description?: string;
  value?: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const color = danger ? theme.danger : theme.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        {
          backgroundColor: pressed ? theme.backgroundSelected : 'transparent',
          opacity: disabled ? 0.4 : 1,
        },
      ]}>
      <Icon size={18} color={color} strokeWidth={1.9} />
      <View style={styles.flexBody}>
        <ThemedText type="small" style={[styles.menuLabel, { color }]}>
          {label}
        </ThemedText>
        {description ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {description}
          </ThemedText>
        ) : null}
      </View>
      {value ? (
        <ThemedText type="smallBold" themeColor="textSecondary">
          {value}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

/** 켜고 끄는 설정 한 줄 */
export function SwitchRow({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.switchRow}>
      <View style={styles.flexBody}>
        <ThemedText type="small" style={styles.menuLabel}>
          {label}
        </ThemedText>
        {description ? (
          <ThemedText type="small" themeColor="textSecondary" style={styles.caption}>
            {description}
          </ThemedText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.backgroundSelected, true: theme.success }}
        thumbColor="#FFFFFF"
        {...(Platform.OS === 'web' ? { activeThumbColor: '#FFFFFF' } : null)}
      />
    </View>
  );
}

/** − 값 + 로 숫자를 고르는 칸 */
export function Stepper({
  label,
  text,
  onPressText,
  onMinus,
  onPlus,
  minusDisabled = false,
  plusDisabled = false,
}: {
  /** 화면 낭독기가 읽어 줄 이름. 예: "운동 시간" */
  label: string;
  text: string;
  /** 넘기면 가운데 글자를 눌러 바로 고를 수 있다 */
  onPressText?: () => void;
  onMinus: () => void;
  onPlus: () => void;
  minusDisabled?: boolean;
  plusDisabled?: boolean;
}) {
  return (
    <View style={styles.stepper}>
      <IconButton icon={Minus} label={`${label} 줄이기`} onPress={onMinus} disabled={minusDisabled} />
      <Pressable
        accessibilityRole={onPressText ? 'button' : undefined}
        accessibilityLabel={onPressText ? `${label} ${text}. 바꾸기` : undefined}
        disabled={!onPressText}
        onPress={onPressText}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
        <ThemedText
          type="smallBold"
          style={[styles.stepperText, onPressText && styles.stepperLink]}>
          {text}
        </ThemedText>
      </Pressable>
      <IconButton icon={Plus} label={`${label} 늘리기`} onPress={onPlus} disabled={plusDisabled} />
    </View>
  );
}

/** 숫자 하나를 크게 보여 주는 칸 */
export function StatTile({
  label,
  value,
  note,
  style,
}: {
  label: string;
  value: string;
  /** 값 아래의 작은 설명. 예: "지난주보다 +2" */
  note?: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const { resolvedScheme, isGlass } = useThemeMode();
  const glass = isGlass ? getGlassSurfaceStyle(resolvedScheme, 'card') : null;
  return (
    <View
      style={[
        styles.tile,
        glass,
        {
          backgroundColor: glass?.backgroundColor ?? theme.backgroundElement,
          borderColor: glass?.borderColor ?? theme.border,
        },
        style,
      ]}>
      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.caption}>
        {label}
      </ThemedText>
      <ThemedText style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </ThemedText>
      {note ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.caption}>
          {note}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function TileRow({ children }: PropsWithChildren) {
  return <View style={styles.tileRow}>{children}</View>;
}

/** 카드 안에서 제목과 오른쪽 단추를 한 줄에 놓는다. */
export function CardTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <View style={styles.titleRow}>
      <ThemedText type="smallBold" style={styles.flexBody}>
        {title}
      </ThemedText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 15,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chipText: {
    fontSize: 13,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  iconButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  sheetBody: {
    gap: Spacing.three,
  },
  menuRow: {
    minHeight: 46,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    borderRadius: Radius.small + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  menuLabel: {
    fontWeight: '600',
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
  },
  flexBody: {
    flex: 1,
    minWidth: 0,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 40,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  stepperText: {
    minWidth: 76,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  stepperLink: {
    textDecorationLine: 'underline',
  },
  tileRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 0,
    paddingHorizontal: Spacing.three - 2,
    paddingVertical: Spacing.two + 4,
    borderRadius: Radius.medium + 2,
    borderWidth: 1,
    gap: 1,
  },
  tileValue: {
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
