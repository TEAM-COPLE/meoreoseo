/** 웹 브라우저에는 앱마다의 배터리 설정이 없다. 휴대폰 앱에서는 battery.ts 가 쓰인다. */

export async function isBatterySaved(): Promise<boolean> {
  return false;
}

export async function askToSkipBatterySaving(): Promise<void> {}
