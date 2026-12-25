import { ChevronDown, Delete } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useResponsive } from '@/hooks/use-responsive';
import { useTheme } from '@/hooks/use-theme';
import { RPE_OPTIONS } from '@/lib/gym';

import { IconButton } from './common';

/**
 * 손가락으로 쓰는 화면이면 true. 이때는 휴대폰 자판 대신 아래의 헬스 전용 숫자판을 띄운다.
 * 자판이 올라왔다 내려가며 화면이 출렁이지 않고, 무게를 2.5kg 씩 바로 올릴 수 있다.
 */
export function usePadInput(): boolean {
  const { isMobile } = useResponsive();
  if (Platform.OS !== 'web') return true;
  return isMobile && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
}

/** 화면 아래에 뜨는 숫자판 */
export function NumberPad({
  title,
  extra,
  decimal,
  stepLabel,
  nextLabel,
  onKey,
  onStep,
  onNext,
  onClose,
}: {
  /** 지금 어느 칸을 적는지. 예: "벤치프레스 1세트 · kg" */
  title: string;
  /** 제목 아래에 보여 줄 것. 예: 원판 계산 */
  extra?: ReactNode;
  /** 소수점을 적을 수 있는 칸인지 */
  decimal: boolean;
  /** ＋/− 한 번에 바뀌는 크기. 예: "2.5" */
  stepLabel: string;
  /** 오른쪽 아래 큰 단추의 글자. "다음" 또는 "세트 완료" */
  nextLabel: string;
  onKey: (key: string) => void;
  onStep: (direction: 1 | -1) => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const digit = (key: string) => (
    <PadKey key={key} label={key} onPress={() => onKey(key)}>
      <ThemedText style={styles.digit}>{key}</ThemedText>
    </PadKey>
  );
  return (
    <PadFrame title={title} extra={extra} onClose={onClose}>
      <View style={styles.row}>
        {['1', '2', '3'].map(digit)}
        <PadKey label="지우기" soft onPress={() => onKey('back')}>
          <Delete size={20} color={theme.text} strokeWidth={1.9} />
        </PadKey>
      </View>
      <View style={styles.row}>
        {['4', '5', '6'].map(digit)}
        <PadKey label={`${stepLabel} 더하기`} soft onPress={() => onStep(1)}>
          <ThemedText type="smallBold">+{stepLabel}</ThemedText>
        </PadKey>
      </View>
      <View style={styles.row}>
        {['7', '8', '9'].map(digit)}
        <PadKey label={`${stepLabel} 빼기`} soft onPress={() => onStep(-1)}>
          <ThemedText type="smallBold">−{stepLabel}</ThemedText>
        </PadKey>
      </View>
      <View style={styles.row}>
        <PadKey label="소수점" disabled={!decimal} onPress={() => onKey('.')}>
          <ThemedText style={styles.digit}>{decimal ? '.' : ''}</ThemedText>
        </PadKey>
        {digit('0')}
        <PadKey label={nextLabel} strong wide onPress={onNext}>
          <ThemedText type="smallBold" themeColor="onTint" style={styles.next}>
            {nextLabel}
          </ThemedText>
        </PadKey>
      </View>
    </PadFrame>
  );
}

/** 힘든 정도(RPE)를 고르는 판 */
export function RpePad({
  title,
  value,
  nextLabel,
  onPick,
  onNext,
  onClose,
}: {
  title: string;
  value: number | null;
  nextLabel: string;
  onPick: (value: number | null) => void;
  onNext: () => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const chosen = RPE_OPTIONS.find((option) => option.value === value);
  return (
    <PadFrame title={title} onClose={onClose}>
      <View style={styles.rpeGrid}>
        {RPE_OPTIONS.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={`RPE ${option.value}, ${option.description}`}
              accessibilityState={{ selected }}
              onPress={() => onPick(selected ? null : option.value)}
              style={({ pressed }) => [
                styles.rpeKey,
                {
                  backgroundColor: selected ? theme.tint : theme.backgroundSelected,
                  opacity: pressed ? 0.6 : 1,
                },
              ]}>
              <ThemedText style={[styles.digit, { color: selected ? theme.onTint : theme.text }]}>
                {option.value}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.rpeHelp}>
        {chosen
          ? `${chosen.value} · ${chosen.description}`
          : '10 은 "더는 한 번도 못 했다"예요. 숫자가 1 줄면 한 번 더 할 수 있었다는 뜻이에요.'}
      </ThemedText>
      <View style={styles.row}>
        <PadKey label={nextLabel} strong onPress={onNext}>
          <ThemedText type="smallBold" themeColor="onTint" style={styles.next}>
            {nextLabel}
          </ThemedText>
        </PadKey>
      </View>
    </PadFrame>
  );
}

function PadFrame({
  title,
  extra,
  onClose,
  children,
}: {
  title: string;
  extra?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.frame}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {title}
          </ThemedText>
          {extra}
        </View>
        <IconButton icon={ChevronDown} label="숫자판 닫기" color={theme.text} onPress={onClose} />
      </View>
      {children}
    </View>
  );
}

function PadKey({
  label,
  soft = false,
  strong = false,
  wide = false,
  disabled = false,
  onPress,
  children,
}: {
  label: string;
  /** 숫자가 아닌 보조 글쇠 */
  soft?: boolean;
  /** 눈에 띄는 큰 글쇠 */
  strong?: boolean;
  wide?: boolean;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        wide && styles.keyWide,
        {
          backgroundColor: strong ? theme.tint : soft ? 'transparent' : theme.backgroundSelected,
          borderColor: soft ? theme.border : 'transparent',
          opacity: disabled ? 0.25 : pressed ? 0.55 : 1,
        },
      ]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: {
    gap: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 38,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 6,
  },
  key: {
    flex: 1,
    height: 46,
    borderRadius: Radius.small + 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 옆의 두 글쇠와 그 사이 간격만큼 넓게
  keyWide: {
    flex: 2,
    marginLeft: 0,
  },
  digit: {
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  next: {
    fontSize: 16,
  },
  rpeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  rpeKey: {
    flexGrow: 1,
    flexBasis: '22%',
    height: 46,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rpeHelp: {
    minHeight: 40,
    textAlign: 'center',
  },
});
