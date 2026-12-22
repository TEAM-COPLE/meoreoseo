import { useCallback, useSyncExternalStore } from 'react';

import {
  getWidgetDesignSettingsSnapshot,
  saveWidgetDesignSettings,
  subscribeWidgetDesignSettings,
  type WidgetDesignSettings,
} from '@/lib/widget-settings';

export function useWidgetSettings() {
  const settings = useSyncExternalStore(
    subscribeWidgetDesignSettings,
    getWidgetDesignSettingsSnapshot,
    getWidgetDesignSettingsSnapshot,
  );

  const saveSettings = useCallback(async (next: WidgetDesignSettings) => {
    return saveWidgetDesignSettings(next);
  }, []);

  return { settings, saveSettings };
}
