import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { GlassBackdrop } from '@/components/ui/glass-surface';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** 보여 줄 것이 없거나 아직 불러오는 중일 때의 화면 */
export function EmptyScreen({ text, children }: PropsWithChildren<{ text?: string }>) {
  const theme = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <GlassBackdrop />
      {text ? (
        <ThemedText themeColor="textSecondary" style={styles.text}>
          {text}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  text: {
    textAlign: 'center',
  },
});
