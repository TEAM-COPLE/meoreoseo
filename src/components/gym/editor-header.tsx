import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { IconButton } from './common';

/** 기록·루틴 편집 화면의 맨 위 줄: 뒤로, 제목, 오른쪽 단추들 */
export function EditorHeader({
  title,
  onBack,
  children,
}: {
  title: ReactNode;
  onBack: () => void;
  children?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <IconButton icon={ChevronLeft} label="뒤로" onPress={onBack} />
      <View style={styles.title}>
        {typeof title === 'string' ? (
          <ThemedText accessibilityRole="header" numberOfLines={1} style={styles.titleText}>
            {title}
          </ThemedText>
        ) : (
          title
        )}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 40,
  },
  title: {
    flex: 1,
    minWidth: 0,
  },
  titleText: {
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '700',
  },
});
