import { FunctionsHttpError } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { isDevMode } from './auth';
import { authStorage } from './auth-storage';
import { queryClient } from './query';
import { hasSupabaseConfig, supabase } from './supabase';

const GOOGLE_CAL_NONCE_KEY = 'meoreoseo.google-calendar-nonce';
const GOOGLE_CAL_NONCE_TTL_MS = 10 * 60_000;
let calendarOAuthNonce: string | null = null;

async function saveCalendarNonce(nonce: string): Promise<void> {
  calendarOAuthNonce = nonce;
  const payload = JSON.stringify({ nonce, expiresAt: Date.now() + GOOGLE_CAL_NONCE_TTL_MS });
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(GOOGLE_CAL_NONCE_KEY, payload);
    } catch {
      // 무시
    }
  } else {
    await authStorage.setItem(GOOGLE_CAL_NONCE_KEY, payload).catch(() => {});
  }
}

async function takeCalendarNonce(): Promise<string | null> {
  let nonce = calendarOAuthNonce;
  calendarOAuthNonce = null;
  let raw: string | null = null;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      raw = window.sessionStorage.getItem(GOOGLE_CAL_NONCE_KEY);
      window.sessionStorage.removeItem(GOOGLE_CAL_NONCE_KEY);
    } catch {
      // 무시
    }
  } else {
    try {
      raw = await authStorage.getItem(GOOGLE_CAL_NONCE_KEY);
      await authStorage.removeItem(GOOGLE_CAL_NONCE_KEY);
    } catch {
      // 무시
    }
  }
  if (!nonce && raw) {
    try {
      const parsed = JSON.parse(raw) as { nonce?: unknown; expiresAt?: unknown };
      if (
        typeof parsed.nonce === 'string' &&
        typeof parsed.expiresAt === 'number' &&
        parsed.expiresAt > Date.now()
      ) {
        nonce = parsed.nonce;
      }
    } catch {
      // 무시
    }
  }
  return nonce;
}

/**
 * 구글 캘린더 연동.
 *
 * 실제 일은 서버 함수(supabase/functions/google-calendar)가 한다.
 * 앱은 "연결해 줘 / 지금 맞춰 줘 / 끊어 줘" 하고 부탁만 한다.
 * 구글 토큰은 서버에만 있고 앱에는 절대 오지 않는다.
 */

export type GoogleCalendarStatus = {
  /** 서버에 구글 비밀 값이 들어가 있는지 (없으면 연결 버튼을 눌러도 소용없다) */
  configured: boolean;
  connected: boolean;
  /** 'reauth' 이면 구글에서 권한이 끊겨 다시 연결해야 한다 */
  status: 'ok' | 'reauth' | null;
  email: string | null;
  calendarName: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  /** 다른 캘린더를 고를 권한을 받았는지 (예전에 연결했으면 다시 연결해야 한다) */
  canPickCalendars: boolean;
  /** "멀어서" 말고 함께 맞추기로 고른 캘린더들 */
  calendars: { id: string; name: string; color: string | null }[];
};

/** 고를 수 있는 구글 캘린더 하나 */
export type GoogleCalendarChoice = {
  id: string;
  name: string;
  /** 구글 캘린더에서 쓰는 색 (예: '#9fe1e7') */
  color: string | null;
  /** 'owner' | 'writer' 면 앱에서도 고칠 수 있고, 'reader' 면 보기만 된다 */
  accessRole: string;
  /** 기본 캘린더(내 이름으로 된 캘린더)인지 */
  primary: boolean;
  selected: boolean;
};

export const GOOGLE_STATUS_KEY = ['google-calendar-status'];

/** 사람마다 따로 기억하는 연결 상태의 이름 */
export function googleStatusKey(userId: string | null) {
  return [...GOOGLE_STATUS_KEY, userId];
}

/** 서버 함수를 부르고, 실패하면 서버가 준 한국어 안내를 담아 오류를 던진다. */
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('google-calendar', {
    body,
    timeout: 60_000,
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const detail = await error.context.json().catch(() => null);
      if (detail?.message) throw new Error(detail.message);
    }
    throw error;
  }
  return data as T;
}

export function fetchGoogleStatus(): Promise<GoogleCalendarStatus> {
  return call<GoogleCalendarStatus>({ action: 'status' });
}

/** 구글 로그인을 마치고 돌아올 주소 (설정 화면) */
function returnUrl(): string {
  if (Platform.OS === 'web') return `${window.location.origin}/settings`;
  return Linking.createURL('settings');
}

/**
 * 구글 캘린더 연결을 시작한다.
 * 웹: 페이지가 구글 로그인으로 이동했다가 /settings?google=finish&google_ticket=… 로 돌아와 finishGoogleCalendar 로 마무리한다.
 * 휴대폰: 앱 위에 브라우저 창을 띄우고, 끝나면 nonce+티켓을 서버로 검증해 연결을 마무리한다.
 * @returns 휴대폰에서 연결이 끝났으면 'connected' 같은 결과, 창을 닫았으면 null
 */
export async function connectGoogleCalendar(): Promise<string | null> {
  const target = returnUrl();
  const { url, nonce } = await call<{ url: string; nonce?: string }>({
    action: 'start',
    returnTo: target,
  });
  if (!url.startsWith('https://accounts.google.com/')) {
    throw new Error('구글 로그인 주소가 올바르지 않습니다.');
  }
  if (typeof nonce === 'string' && nonce.length > 0) {
    await saveCalendarNonce(nonce);
  }

  if (Platform.OS === 'web') {
    window.location.assign(url);
    return null;
  }
  const result = await WebBrowser.openAuthSessionAsync(url, target);
  if (result.type !== 'success') return null;
  try {
    const parsed = new URL(result.url);
    const status = parsed.searchParams.get('google');
    const ticket = parsed.searchParams.get('google_ticket');
    if (status === 'finish' && ticket) {
      return await finishGoogleCalendar(ticket);
    }
    return status;
  } catch {
    const match = /[?&]google=([a-z]+)/.exec(result.url);
    return match?.[1] ?? null;
  }
}

/** OAuth 콜백 티켓과 로컬 nonce 로 구글 캘린더 연동을 안전하게 마무리한다. */
export async function finishGoogleCalendar(ticket: string): Promise<string> {
  const nonce = await takeCalendarNonce();
  if (!nonce || !ticket) return 'error';
  try {
    const { result } = await call<{ result: string }>({
      action: 'finish',
      ticket,
      nonce,
    });
    return result || 'error';
  } catch {
    return 'error';
  }
}

export async function disconnectGoogleCalendar(): Promise<void> {
  await call({ action: 'disconnect' });
}

/** 구글 계정에 있는 캘린더 목록 ("멀어서" 캘린더는 늘 맞추므로 빠져 있다) */
export async function fetchGoogleCalendars(): Promise<GoogleCalendarChoice[]> {
  const { calendars } = await call<{ calendars: GoogleCalendarChoice[] }>({ action: 'calendars' });
  return calendars;
}

/**
 * 함께 맞출 캘린더를 정한다. 고른 캘린더의 일정은 바로 앱으로 가져오고,
 * 빼 버린 캘린더의 일정은 앱에서만 사라진다(구글에는 그대로 있다).
 */
export async function selectGoogleCalendars(calendarIds: string[]): Promise<void> {
  await call({ action: 'select', calendarIds });
  await queryClient.invalidateQueries({ queryKey: ['events'] });
  await queryClient.invalidateQueries({ queryKey: GOOGLE_STATUS_KEY });
}

/** 돌아온 주소의 google=… 값을 사람이 읽을 문장으로 */
export function describeGoogleResult(result: string | null | undefined): string | null {
  switch (result) {
    case 'connected':
      return '구글 캘린더에 연결했어요. 구글 캘린더에 "멀어서" 캘린더가 생기고, 일정이 곧 옮겨집니다.';
    case 'denied':
      return '구글 연결을 취소했어요.';
    case 'scope':
      return '캘린더 권한에 체크하지 않아 연결하지 못했어요. 다시 연결하고 권한을 허용해 주세요.';
    case 'expired':
      return '연결 시간이 지났어요. 다시 시도해 주세요.';
    case 'error':
      return '구글 연결 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    default:
      return null;
  }
}

// ───────────────────────── 지금 맞추기 ─────────────────────────

let timer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let again = false;

async function runSync(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) return;
    // 연결되지 않은 사람은 서버를 부르지 않는다. (상태는 10분 동안 기억해 둔다)
    const known = await queryClient.fetchQuery({
      queryKey: googleStatusKey(userId),
      queryFn: fetchGoogleStatus,
      staleTime: 10 * 60 * 1000,
    });
    if (!known.connected || known.status !== 'ok') return;
    await call({ action: 'sync' }).catch(() => undefined);
    // 구글에서 받아 온 일정이 화면에 보이도록 다시 불러온다.
    await queryClient.invalidateQueries({ queryKey: ['events'] });
    await queryClient.invalidateQueries({ queryKey: GOOGLE_STATUS_KEY });
  } catch {
    // 연동은 덤이다. 실패해도 앱 사용을 막지 않는다. (5분마다 서버가 다시 맞춘다)
  }
}

/**
 * 구글 캘린더와 곧 맞추도록 부탁한다. 여러 번 불러도 잠깐 모았다가 한 번만 맞춘다.
 * 일정을 저장·삭제한 뒤, 그리고 캘린더 화면을 열 때 부른다.
 */
export function requestGoogleSync(delayMs = 1500): void {
  if (!hasSupabaseConfig || isDevMode()) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    if (running) {
      again = true;
      return;
    }
    running = runSync().finally(() => {
      running = null;
      if (again) {
        again = false;
        requestGoogleSync(0);
      }
    });
  }, delayMs);
}
