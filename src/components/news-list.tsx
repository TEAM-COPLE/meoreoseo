import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { openNews, timeAgo, type NewsItem } from '@/lib/news';

/**
 * 뉴스 기사 목록. 줄을 누르면 기사가 열린다.
 * 오늘 화면의 뉴스 카드와 뉴스 화면(src/app/news.tsx)이 같이 쓴다.
 */
export function NewsList({ items, limit }: { items: NewsItem[]; limit?: number }) {
  const theme = useTheme();
  const shown = limit ? items.slice(0, limit) : items;
  return (
    <View>
      {shown.map((item, index) => {
        const ago = timeAgo(item.publishedAt);
        const meta = [item.source, ago].filter(Boolean).join(' · ');
        return (
          <Pressable
            key={item.link}
            accessibilityRole="link"
            accessibilityLabel={`${item.title}, ${meta}`}
            onPress={() => openNews(item)}
            style={({ pressed }) => [
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border },
              pressed && { opacity: 0.6 },
            ]}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.rank}>
              {index + 1}
            </ThemedText>
            <View style={styles.body}>
              <ThemedText numberOfLines={2}>{item.title}</ThemedText>
              {meta ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {meta}
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  rank: {
    width: 18,
    textAlign: 'right',
    paddingTop: 2,
  },
  body: {
    flex: 1,
    gap: 2,
  },
});
