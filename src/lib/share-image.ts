import { requireOptionalNativeModule } from 'expo';
import type * as FileSystemModule from 'expo-file-system';
import type * as SharingModule from 'expo-sharing';

/**
 * 그림(PNG)을 다른 앱으로 보낸다. 휴대폰의 공유 창이 뜨고, 거기서 인스타그램 스토리를 고를 수 있다.
 * 웹에서는 이 파일 대신 share-image.web.ts 가 쓰인다.
 */

/** 예전 앱에는 이 기능이 들어 있지 않다. */
export const canShareImage =
  requireOptionalNativeModule('ExpoSharing') !== null &&
  requireOptionalNativeModule('FileSystem') !== null;

/**
 * @param base64 PNG 그림을 글자로 바꾼 것
 * @returns 'saved' 는 웹에서 그림 파일로 내려받았을 때다
 */
export async function shareImage(
  base64: string,
  name: string,
): Promise<'shared' | 'saved' | 'none'> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { File, Paths } = require('expo-file-system') as typeof FileSystemModule;
  const Sharing = require('expo-sharing') as typeof SharingModule;
  /* eslint-enable @typescript-eslint/no-require-imports */
  // 늘 같은 이름으로 덮어써서 임시 그림이 쌓이지 않게 한다.
  const file = new File(Paths.cache, `${name}.png`);
  file.create({ overwrite: true });
  await file.write(base64, { encoding: 'base64' });
  await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: '러닝 카드 공유' });
  return 'shared';
}
