import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabasePublishableKey, supabaseUrl } from './supabase';

/**
 * 오늘의 이슈 뉴스.
 *
 * 서버 함수(supabase/functions/news)가 구글 뉴스 한국판 "주요 뉴스"를 받아 정리해 준다.
 * 날씨처럼 로그인 없이 공개용 apikey 만으로 부르므로 오프라인 모드(기기 저장)에서도 볼 수 있다.
 */

export type NewsItem = {
  /** 기사 제목 */
  title: string;
  /** 언론사 이름. 예: "한겨레" */
  source: string;
  /** 기사 링크 (구글 뉴스를 거쳐 원래 기사로 이동) */
  link: string;
  /** 기사 시각 (ISO 문자열). 모르면 null */
  publishedAt: string | null;
};

export type NewsResult = {
  items: NewsItem[];
  /** 서버가 뉴스를 받아 온 시각 */
  fetchedAt: string;
};

/** 뉴스를 받아 온다. 15초 안에 답이 없으면 실패로 본다. */
export async function fetchNews(): Promise<NewsResult> {
  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error('뉴스: 서버 설정이 없습니다');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/news`, {
      method: 'POST',
      headers: { apikey: supabasePublishableKey },
      signal: controller.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body || !Array.isArray(body.items)) {
      throw new Error('뉴스를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
    // 서버가 구글 뉴스 링크만 주지만, 앱에서도 한 번 더 확인한다.
    const items = (body.items as NewsItem[]).filter(
      (item) =>
        typeof item.title === 'string' &&
        typeof item.link === 'string' &&
        item.link.startsWith('https://news.google.com/'),
    );
    return { items, fetchedAt: typeof body.fetchedAt === 'string' ? body.fetchedAt : new Date().toISOString() };
  } finally {
    clearTimeout(timer);
  }
}

/** "3시간 전"처럼 기사가 나온 지 얼마나 됐는지 짧게 적는다. */
export function timeAgo(iso: string | null, now: Date = new Date()): string {
  if (!iso) return '';
  const time = new Date(iso).getTime();
  if (Number.isNaN(time)) return '';
  const minutes = Math.max(0, Math.floor((now.getTime() - time) / 60_000));
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

/** 기사를 연다. 웹은 새 탭, 휴대폰은 앱 안 브라우저로 연다. */
export function openNews(item: NewsItem): void {
  if (!item.link.startsWith('https://news.google.com/')) return;
  if (Platform.OS === 'web') {
    window.open(item.link, '_blank', 'noopener,noreferrer');
    return;
  }
  WebBrowser.openBrowserAsync(item.link).catch(() => {});
}
