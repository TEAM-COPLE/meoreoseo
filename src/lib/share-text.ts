import { Platform, Share } from 'react-native';

/**
 * 글을 다른 앱으로 보낸다. 휴대폰은 공유 창을 띄우고, 공유 창이 없는 브라우저에서는 글을 복사한다.
 * @returns 'copied' 면 화면에 "복사했어요"라고 알려 주면 된다. 'none' 은 취소했거나 보낼 방법이 없을 때다
 */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'none'> {
  try {
    if (Platform.OS !== 'web') {
      const result = await Share.share({ message: text });
      return result.action === Share.dismissedAction ? 'none' : 'shared';
    }
    const nav = globalThis.navigator as Navigator | undefined;
    if (nav?.share) {
      await nav.share({ text });
      return 'shared';
    }
    if (nav?.clipboard) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // 공유 창을 그냥 닫은 경우다.
  }
  return 'none';
}
