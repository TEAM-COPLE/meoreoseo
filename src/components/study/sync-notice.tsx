import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** 서버에 저장하지 못했을 때 보여주는 한 줄 안내. message 가 없으면 아무것도 그리지 않는다. */
export function SyncNotice({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View style={styles.row}>
      <ThemedText type="small" style={[styles.text, { color: theme.danger }]}>
        {message}
      </ThemedText>
      <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8}>
        <ThemedText type="smallBold" style={[styles.retry, { color: theme.tint }]}>
          다시 시도
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  text: { flex: 1, fontSize: 12 },
  retry: { fontSize: 12 },
});
