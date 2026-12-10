import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/screen';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { applyLatestVersion, canSelfUpdate, useVersionInfo } from '@/lib/app-version';
import { errorMessage } from '@/lib/format';

/** 비교할 GitHub 저장소와 브랜치 (공개 저장소라 로그인 없이 읽을 수 있다) */
const GITHUB_MAIN = 'https://api.github.com/repos/TEAM-COPLE/meoreoseo/commits/main';
const COMMIT_SHA_RE = /^[0-9a-f]{7,40}$/i;

/** GitHub main 브랜치의 가장 최근 커밋 번호 */
async function latestMainCommit(): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(GITHUB_MAIN, {
      headers: { Accept: 'application/vnd.github.sha' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`최신 버전을 확인하지 못했습니다 (${response.status})`);
    }
    const sha = (await response.text()).trim();
    if (!COMMIT_SHA_RE.test(sha)) {
      throw new Error('올바른 버전 정보를 받지 못했습니다.');
    }
    return sha;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 설정 화면의 "앱 정보" 카드.
 * 앱 버전만 깔끔하게 표시하며, 최신 버전 확인(EAS Update / GitHub 확인) 기능은 유지한다.
 */
export function VersionInfoCard() {
  const theme = useTheme();
  const info = useVersionInfo();
  const isDebug = info.source === 'dev';
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<{ text: string; ok: boolean } | null>(null);
  // 웹에서 GitHub 가 더 최신이면 새로고침 버튼을 보여준다.
  const [canReload, setCanReload] = useState(false);

  async function check() {
    setChecking(true);
    setResult(null);
    setCanReload(false);
    try {
      // 휴대폰: 받을 수 있는 EAS 업데이트가 있으면 받아서 앱을 다시 시작한다.
      if (info.platform !== 'web' && canSelfUpdate) {
        if ((await applyLatestVersion()) === 'restarting') {
          setResult({ ok: true, text: '새 업데이트를 받아 앱을 다시 시작하는 중이에요…' });
          return;
        }
      }
      const main = await latestMainCommit();
      if (info.commit && main === info.commit) {
        setResult({ ok: true, text: '최신 버전을 사용 중이에요.' });
      } else if (info.platform === 'web' && canSelfUpdate) {
        setCanReload(true);
        setResult({
          ok: false,
          text: '새 버전이 배포되었어요. 새로고침해서 최신 버전을 받아 주세요.',
        });
      } else if (info.platform !== 'web' && canSelfUpdate) {
        setResult({ ok: true, text: '현재 최신 업데이트를 사용 중이에요.' });
      } else if (info.platform !== 'web' && !canSelfUpdate) {
        setResult({
          ok: false,
          text: '새 버전이 있어요. 최신 설치 파일로 업데이트해 주세요.',
        });
      } else {
        setResult({ ok: false, text: '개발 환경에서는 최신 코드를 직접 반영해 주세요.' });
      }
    } catch (e) {
      setResult({ ok: false, text: errorMessage(e) });
    } finally {
      setChecking(false);
    }
  }

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.versionCol}>
          <View style={styles.versionGroup}>
            <ThemedText type="small" themeColor="textSecondary">
              앱 버전
            </ThemedText>
            <ThemedText type="smallBold" selectable>
              {info.displayVersion}
            </ThemedText>
          </View>
          <View style={styles.buildRow}>
            <ThemedText type="small" themeColor="textSecondary">
              빌드
            </ThemedText>
            <View
              style={[
                styles.buildBadge,
                {
                  backgroundColor: isDebug ? theme.backgroundSelected : theme.tintSoft,
                  borderColor: theme.border,
                },
              ]}>
              <View
                style={[
                  styles.buildDot,
                  { backgroundColor: isDebug ? theme.accentWarm : theme.success },
                ]}
              />
              <ThemedText
                type="small"
                themeColor={isDebug ? 'accentWarm' : 'text'}
                style={styles.buildBadgeText}>
                {isDebug ? '디버그 (Debug)' : '릴리즈 (Release)'}
              </ThemedText>
            </View>
          </View>
        </View>
        <Button
          label="최신 버전 확인"
          variant="secondary"
          size="small"
          onPress={check}
          loading={checking}
        />
      </View>

      {canReload ? (
        <View style={styles.buttons}>
          <Button label="새로고침해서 받기" size="small" onPress={() => applyLatestVersion()} />
        </View>
      ) : null}

      {result ? (
        <ThemedText type="small" themeColor={result.ok ? 'tint' : 'textSecondary'}>
          {result.text}
        </ThemedText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  versionCol: {
    gap: 6,
    flexShrink: 1,
  },
  versionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    flexShrink: 1,
  },
  buildRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  buildBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  buildDot: {
    width: 6,
    height: 6,
    borderRadius: Radius.full,
  },
  buildBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
});
