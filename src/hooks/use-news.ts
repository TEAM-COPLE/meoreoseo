import { useQuery } from '@tanstack/react-query';

import { fetchNews } from '@/lib/news';

/** 뉴스는 10분 동안 다시 묻지 않는다(서버도 10분 동안 같은 결과를 준다). */
const NEWS_STALE_MS = 10 * 60 * 1000;

/** 오늘의 이슈 뉴스 목록. 오늘 화면 카드와 뉴스 화면이 같이 쓴다. */
export function useNews(enabled = true) {
  return useQuery({
    queryKey: ['news'],
    queryFn: fetchNews,
    enabled,
    staleTime: NEWS_STALE_MS,
    retry: 1,
  });
}
