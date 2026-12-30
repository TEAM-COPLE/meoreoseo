/** 웹에서 그림(PNG)을 공유한다. 공유 창이 없는 브라우저에서는 파일로 내려받는다. */

export const canShareImage = true;

export async function shareImage(
  base64: string,
  name: string,
): Promise<'shared' | 'saved' | 'none'> {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  const file = new File([bytes], `${name}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      // 공유 창을 그냥 닫은 경우다. 다른 까닭이면 아래에서 내려받는다.
      if (error instanceof DOMException && error.name === 'AbortError') return 'none';
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
