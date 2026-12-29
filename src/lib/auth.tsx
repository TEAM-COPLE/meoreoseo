import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { showConfirm } from '@/components/ui/confirm-modal';
import { DEV_USER_ID } from './local-db';
import {
  downloadCloudDataToOffline,
  hasOfflineData,
  migrateOfflineDataToCloud,
} from './offline-sync';
import {
  clearPersistedQueryCache,
  queryClient,
  startQueryPersistence,
  stopQueryPersistence,
} from './query';
import { hasSupabaseConfig, supabase } from './supabase';

const DEV_MODE_KEY = 'meoreoseo:dev-mode';

type AuthState = {
  /** 로그인되어 있으면 세션, 아니면 null */
  session: Session | null;
  /** 기기 내 데이터만 사용하는 오프라인 모드 여부 */
  isDevMode: boolean;
  /** 현재 활성 사용자 id (로그인 계정 또는 오프라인 모드) */
  userId: string | null;
  /** 기기에 저장된 로그인 정보를 아직 읽는 중이면 true */
  loading: boolean;
};

const AuthContext = createContext<AuthState>({
  session: null,
  isDevMode: false,
  userId: null,
  loading: true,
});

let activeSession: Session | null = null;
let devModeActive = false;
let authStateListener: ((next: AuthState) => void) | null = null;
let pendingMigration: Promise<void> | null = null;
const migrationPromptedForUser = new Set<string>();

/** 현재 오프라인 모드(기기 내 데이터 전용)인지 알려준다. */
export function isDevMode(): boolean {
  return devModeActive;
}

/** 현재 계정에 로그인되어 있거나 오프라인 모드여서 데이터를 쓸 수 있는지 알려준다. */
export function hasActiveSession(): boolean {
  return activeSession !== null || devModeActive;
}

/** 현재 로그인된 사용자 id (오프라인 모드면 로컬 id, 로그인되지 않았으면 null). */
export function activeUserId(): string | null {
  return activeSession?.user.id ?? (devModeActive ? DEV_USER_ID : null);
}

/** 현재 로그인된 사용자 id 를 돌려준다. 로그인되지 않았으면 예외를 던진다. */
export function requireUserId(): string {
  const userId = activeUserId();
  if (!userId) throw new Error('로그인이 필요합니다.');
  return userId;
}

/**
 * 화면 없이 깨어났을 때(앱이 꺼진 채로 알림 버튼을 누른 경우) 저장된 로그인 정보를 읽어 온다.
 * 화면이 떠 있으면 AuthProvider 가 이미 읽어 두었으므로 그대로 쓴다.
 * @returns 사용자 id. 로그인하지 않았거나, 인터넷이 끊겨 로그인을 확인할 수 없으면 null
 */
export async function restoreAuthForBackground(): Promise<string | null> {
  if (hasActiveSession()) return activeUserId();
  if ((await AsyncStorage.getItem(DEV_MODE_KEY).catch(() => null)) === '1') {
    devModeActive = true;
  } else if (hasSupabaseConfig) {
    const { data } = await supabase.auth.getSession();
    // 확인하는 사이에 화면이 떠서 먼저 정했으면 건드리지 않는다.
    if (!hasActiveSession()) activeSession = data.session;
  }
  return activeUserId();
}

/** 로그인 없이 기기 내 데이터만 사용하는 오프라인 모드로 전환한다. */
export async function enterDevMode(): Promise<void> {
  await AsyncStorage.setItem(DEV_MODE_KEY, '1');
  devModeActive = true;
  activeSession = null;
  stopQueryPersistence();
  queryClient.clear();
  await startQueryPersistence(DEV_USER_ID);
  authStateListener?.({
    session: null,
    isDevMode: true,
    userId: DEV_USER_ID,
    loading: false,
  });
}

export const enterOfflineMode = enterDevMode;

/** 오프라인 모드를 종료하고 로그인 화면으로 돌아간다. (기기에 저장된 오프라인 데이터는 유지된다.) */
export async function exitDevMode(): Promise<void> {
  await AsyncStorage.removeItem(DEV_MODE_KEY);
  devModeActive = false;
  stopQueryPersistence();
  queryClient.clear();
  authStateListener?.({
    session: activeSession,
    isDevMode: false,
    userId: activeSession?.user.id ?? null,
    loading: false,
  });
}

export const exitOfflineMode = exitDevMode;

/**
 * 로그인된 계정의 클라우드(DB) 데이터를 기기에 복사한 뒤 오프라인 모드로 전환한다.
 * 전환 도중 로그인 화면이 깜빡이지 않도록 먼저 오프라인 플래그를 켜고 로그아웃한다.
 */
export async function switchToOfflineMode(): Promise<void> {
  const prevUserId = activeSession?.user.id;
  if (!prevUserId) {
    await enterDevMode();
    return;
  }
  await downloadCloudDataToOffline(prevUserId);
  await AsyncStorage.setItem(DEV_MODE_KEY, '1');
  devModeActive = true;
  activeSession = null;
  stopQueryPersistence();
  queryClient.clear();
  await Promise.allSettled([
    supabase.auth.signOut(),
    clearPersistedQueryCache(prevUserId),
  ]);
  await startQueryPersistence(DEV_USER_ID);
  authStateListener?.({
    session: null,
    isDevMode: true,
    userId: DEV_USER_ID,
    loading: false,
  });
}

async function runOfflineMigrationIfNeeded(userId: string): Promise<boolean> {
  if (pendingMigration) {
    await pendingMigration;
    return false;
  }
  if (migrationPromptedForUser.has(userId)) return false;

  let migrated = false;
  const task = (async () => {
    try {
      if (!(await hasOfflineData())) return;
      migrationPromptedForUser.add(userId);
      const ok = await showConfirm({
        title: '오프라인 데이터를 옮길까요?',
        message:
          '이 기기에 저장된 오프라인 데이터가 있습니다. 지금 로그인한 계정으로 합칠까요?\n취소하면 로컬에만 남겨둡니다.',
        confirmLabel: '계정으로 옮기기',
        cancelLabel: '나중에',
        destructive: false,
      });
      if (!ok) return;
      // 확인 창 대기 중 다른 계정으로 바뀌었거나 로그아웃했으면 중단한다.
      if (activeSession?.user.id !== userId || devModeActive) return;
      const result = await migrateOfflineDataToCloud(userId);
      migrated = result.migrated;
      if (result.migrated) {
        await clearPersistedQueryCache(DEV_USER_ID).catch(() => {});
        void queryClient.invalidateQueries();
      }
    } catch (e) {
      console.warn('[오프라인 동기화] 로컬 데이터를 DB 로 옮기지 못했습니다.', e);
    }
  })();
  pendingMigration = task;
  try {
    await task;
  } finally {
    if (pendingMigration === task) {
      pendingMigration = null;
    }
  }
  return migrated;
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({
    session: null,
    isDevMode: false,
    userId: null,
    loading: true,
  });

  useEffect(() => {
    let currentUserId: string | undefined;
    let alive = true;
    let applySeq = 0;
    let applyQueue: Promise<void> = Promise.resolve();

    authStateListener = (next) => {
      applySeq += 1;
      currentUserId = next.userId ?? undefined;
      if (alive) setState(next);
    };

    const runApplySession = async (session: Session | null, seq: number) => {
      if (!alive || seq !== applySeq) return;
      // 오프라인 모드가 켜져 있는 동안은 Supabase 미로그인 상태를 덮어쓰지 않는다.
      if (devModeActive && !session) {
        setState({ session: null, isDevMode: true, userId: DEV_USER_ID, loading: false });
        return;
      }
      if (session && devModeActive) {
        await AsyncStorage.removeItem(DEV_MODE_KEY).catch(() => {});
        if (!alive || seq !== applySeq) return;
        devModeActive = false;
      }
      activeSession = session;
      const nextUserId = session?.user.id;
      // 사용자가 바뀌면(로그인·로그아웃·계정 전환 포함) 이전 데이터를 화면과 저장소에 남기지 않게 비운다.
      if (currentUserId !== nextUserId) {
        const prevUserId = currentUserId;
        stopQueryPersistence();
        queryClient.clear();
        if (prevUserId && prevUserId !== DEV_USER_ID) {
          await clearPersistedQueryCache(prevUserId).catch(() => {});
          migrationPromptedForUser.delete(prevUserId);
        }
        if (!alive || seq !== applySeq) return;
        currentUserId = nextUserId;
        if (nextUserId) {
          await startQueryPersistence(nextUserId);
          if (!alive || seq !== applySeq) return;
        }
      }
      setState({
        session,
        isDevMode: false,
        userId: nextUserId ?? null,
        loading: false,
      });
      // 로그인 완료 후 UI가 열린 상태에서 오프라인 데이터 이관 여부를 사용자에게 확인한다.
      if (nextUserId) {
        void runOfflineMigrationIfNeeded(nextUserId);
      }
    };

    const applySession = (session: Session | null): Promise<void> => {
      const seq = ++applySeq;
      applyQueue = applyQueue
        .catch(() => {})
        .then(() => runApplySession(session, seq));
      return applyQueue;
    };

    let unsubscribe: (() => void) | undefined;

    (async () => {
      const savedDev = await AsyncStorage.getItem(DEV_MODE_KEY).catch(() => null);
      if (!alive) return;

      if (savedDev === '1') {
        devModeActive = true;
        currentUserId = DEV_USER_ID;
        await startQueryPersistence(DEV_USER_ID);
        if (!alive) return;
        setState({ session: null, isDevMode: true, userId: DEV_USER_ID, loading: false });
      } else if (!hasSupabaseConfig) {
        setState({ session: null, isDevMode: false, userId: null, loading: false });
      } else {
        try {
          const { data } = await supabase.auth.getSession();
          await applySession(data.session);
        } catch {
          if (alive) {
            setState({ session: null, isDevMode: false, userId: null, loading: false });
          }
        }
      }

      if (hasSupabaseConfig && alive) {
        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
          applySession(session);
        });
        unsubscribe = () => data.subscription.unsubscribe();
      }
    })();

    return () => {
      alive = false;
      authStateListener = null;
      unsubscribe?.();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
