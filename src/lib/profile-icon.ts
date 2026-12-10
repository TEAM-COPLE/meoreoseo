import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BookOpen,
  Cat,
  Coffee,
  Compass,
  Dog,
  Flame,
  Heart,
  Leaf,
  Moon,
  Music,
  Rocket,
  Smile,
  Sparkles,
  Star,
  Sun,
  User,
  type LucideIcon,
} from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';

export const PROFILE_ICONS = [
  { id: 'user', label: '기본', Icon: User },
  { id: 'smile', label: '스마일', Icon: Smile },
  { id: 'sparkles', label: '반짝이', Icon: Sparkles },
  { id: 'rocket', label: '로켓', Icon: Rocket },
  { id: 'flame', label: '불꽃', Icon: Flame },
  { id: 'sun', label: '태양', Icon: Sun },
  { id: 'moon', label: '달', Icon: Moon },
  { id: 'star', label: '별', Icon: Star },
  { id: 'heart', label: '하트', Icon: Heart },
  { id: 'coffee', label: '커피', Icon: Coffee },
  { id: 'book-open', label: '독서', Icon: BookOpen },
  { id: 'music', label: '음악', Icon: Music },
  { id: 'leaf', label: '나뭇잎', Icon: Leaf },
  { id: 'cat', label: '고양이', Icon: Cat },
  { id: 'dog', label: '강아지', Icon: Dog },
  { id: 'compass', label: '나침반', Icon: Compass },
] as const;

export type ProfileIconId = (typeof PROFILE_ICONS)[number]['id'];

const DEFAULT_ICON_ID: ProfileIconId = 'user';
const STORAGE_KEY = 'meoreoseo:profile_icon_v1';

const ICON_MAP = new Map<ProfileIconId, LucideIcon>(
  PROFILE_ICONS.map((item) => [item.id, item.Icon]),
);

const listeners = new Set<(id: ProfileIconId) => void>();
let cachedIconId: ProfileIconId = DEFAULT_ICON_ID;
let loaded = false;

function parseIconId(raw: string | null): ProfileIconId {
  if (raw && ICON_MAP.has(raw as ProfileIconId)) {
    return raw as ProfileIconId;
  }
  return DEFAULT_ICON_ID;
}

export function getProfileIconComponent(id: ProfileIconId): LucideIcon {
  return ICON_MAP.get(id) ?? User;
}

export function useProfileIcon() {
  const [iconId, setIconIdState] = useState<ProfileIconId>(cachedIconId);

  useEffect(() => {
    listeners.add(setIconIdState);
    if (!loaded) {
      loaded = true;
      AsyncStorage.getItem(STORAGE_KEY)
        .then((raw) => {
          cachedIconId = parseIconId(raw);
          listeners.forEach((fn) => fn(cachedIconId));
        })
        .catch(() => {});
    }
    return () => {
      listeners.delete(setIconIdState);
    };
  }, []);

  const setProfileIcon = useCallback((next: ProfileIconId) => {
    cachedIconId = next;
    listeners.forEach((fn) => fn(next));
    AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  }, []);

  return {
    iconId,
    Icon: getProfileIconComponent(iconId),
    setProfileIcon,
  };
}
