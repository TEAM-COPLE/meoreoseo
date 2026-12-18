import { router } from 'expo-router';

import { NewsList } from '@/components/news-list';
import { ThemedText } from '@/components/themed-text';
import { Card, ListStatus, Screen } from '@/components/ui/screen';
import { useNews } from '@/hooks/use-news';
import { timeAgo } from '@/lib/news';

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

/**
 * 오늘의 이슈 뉴스 화면.
 * 아침 뉴스 알림을 누르거나, 오늘 화면의 뉴스 카드에서 "더보기"를 누르면 열린다.
 * 열 때마다 최신 주요 뉴스(구글 뉴스 한국판)를 보여 준다. 아래로 당기면 새로고침된다.
 */
export default function NewsScreen() {
  const news = useNews();
  const items = news.data?.items ?? [];

  return (
    <Screen title="오늘의 이슈 뉴스" onBack={goBack} onRefresh={() => news.refetch()}>
      <ListStatus
        loading={news.isPending}
        error={news.error}
        empty={news.data !== undefined && items.length === 0}
        emptyText="지금은 보여 줄 뉴스가 없습니다."
        onRetry={() => news.refetch()}
      />
      {items.length > 0 ? (
        <Card>
          <NewsList items={items} />
        </Card>
      ) : null}
      {news.data ? (
        <ThemedText type="small" themeColor="textSecondary">
          출처: Google 뉴스 주요 뉴스 · {timeAgo(news.data.fetchedAt) || '방금'} 업데이트
        </ThemedText>
      ) : null}
    </Screen>
  );
}
