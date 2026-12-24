import { Linking } from 'react-native';

/**
 * GitHub Releases 최신 버전 확인 및 릴리즈 페이지 이동 유틸리티.
 *
 * - EAS Update로 패치할 수 없는 상위 버전이 GitHub Release에 올라와 있으면
 *   사용자에게 안내 팝업을 띄우고 최신 깃허브 릴리즈 페이지로 이동한다.
 */

const GITHUB_LATEST_RELEASE_API =
  'https://api.github.com/repos/TEAM-COPLE/meoreoseo/releases/latest';
export const GITHUB_LATEST_RELEASE_URL =
  'https://github.com/TEAM-COPLE/meoreoseo/releases/latest';

export type GithubReleaseInfo = {
  tagName: string;
  version: string;
  title: string;
  notes: string;
  htmlUrl: string;
};

export function extractVersionNumber(raw: string): string {
  const match = raw.trim().match(/(\d+(?:\.\d+){1,3})/);
  return match ? match[1] : raw.trim().replace(/^v/i, '');
}

export function compareSemver(a: string, b: string): number {
  const pa = extractVersionNumber(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = extractVersionNumber(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareSemver(candidate, current) > 0;
}

type RawGithubRelease = {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
};

export async function fetchLatestGithubRelease(): Promise<GithubReleaseInfo | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as RawGithubRelease;
    const tagName = (data.tag_name ?? '').trim();
    if (!tagName) return null;

    return {
      tagName,
      version: extractVersionNumber(tagName),
      title: (data.name ?? tagName).trim(),
      notes: (data.body ?? '').trim(),
      htmlUrl: data.html_url || GITHUB_LATEST_RELEASE_URL,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const ALLOWED_RELEASE_PREFIX = 'https://github.com/TEAM-COPLE/meoreoseo/releases/';

function safeReleaseUrl(raw?: string | null): string {
  if (typeof raw === 'string' && raw.startsWith(ALLOWED_RELEASE_PREFIX)) {
    return raw;
  }
  return GITHUB_LATEST_RELEASE_URL;
}

/** 최신 GitHub 릴리즈 페이지를 기본 브라우저로 연다. */
export async function openGithubReleasePage(release?: GithubReleaseInfo | null): Promise<void> {
  await Linking.openURL(safeReleaseUrl(release?.htmlUrl));
}
