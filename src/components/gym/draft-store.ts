import { useSyncExternalStore } from 'react';

import type { GymDraft } from '@/lib/gym-draft';
import { gymStore, subscribeGymStore, updateLive } from '@/lib/gym-store';

/**
 * 편집 화면이 고치는 "적는 중인 기록"을 담아 두는 곳.
 * 운동하는 중이면 기기에 저장되는 저장소(liveDraftStore)를, 지난 운동이나 루틴을 고칠 때는
 * 화면이 열려 있는 동안만 있는 저장소(createDraftStore)를 쓴다. 편집 화면은 둘을 구분하지 않는다.
 */
export type DraftStore = {
  get: () => GymDraft;
  update: (change: (draft: GymDraft) => GymDraft) => void;
  subscribe: (listener: () => void) => () => void;
};

export function createDraftStore(initial: GymDraft): DraftStore {
  let draft = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => draft,
    update: (change) => {
      draft = change(draft);
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const EMPTY_DRAFT: GymDraft = { id: '', title: '', memo: '', routineId: null, exercises: [] };

/** 지금 하고 있는 운동 */
export const liveDraftStore: DraftStore = {
  get: () => gymStore().live?.draft ?? EMPTY_DRAFT,
  update: updateLive,
  subscribe: subscribeGymStore,
};

export function useDraft(store: DraftStore): GymDraft {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
