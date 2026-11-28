import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  DEFAULT_PREFERENCES,
  type NotificationPreferenceKey,
  parsePreferences,
  type Preferences,
  PREFERENCES_STORAGE_KEY,
  type ReminderLeadMinutes,
  serializePreferences,
} from '@/data/preferences';
import { clearStoredValue, loadStoredValue, saveStoredValue } from '@/services/preferences-storage';
import { useThemePreference } from '@/state/theme-preference';

interface PreferencesValue {
  preferences: Preferences;
  setNotification: (key: NotificationPreferenceKey, on: boolean) => void;
  setReminderLead: (minutes: ReminderLeadMinutes) => void;
  /** Back to the defaults on this device, theme included (used when the account is deleted). */
  resetPreferences: () => Promise<void>;
}

const PreferencesContext = createContext<PreferencesValue | null>(null);

/** Notification switches and the reminder lead time from Settings, kept on the device. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { setPreference: setThemePreference } = useThemePreference();
  const [preferences, setPreferences] = useState<Preferences>(DEFAULT_PREFERENCES);
  const latest = useRef<Preferences>(DEFAULT_PREFERENCES);
  const changedBeforeLoad = useRef(false);

  useEffect(() => {
    let active = true;
    loadStoredValue(PREFERENCES_STORAGE_KEY).then((raw) => {
      if (active && !changedBeforeLoad.current) {
        const loaded = parsePreferences(raw);
        latest.current = loaded;
        setPreferences(loaded);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const update = useCallback((change: (current: Preferences) => Preferences) => {
    changedBeforeLoad.current = true;
    const next = change(latest.current);
    latest.current = next;
    setPreferences(next);
    void saveStoredValue(PREFERENCES_STORAGE_KEY, serializePreferences(next));
  }, []);

  const value = useMemo<PreferencesValue>(
    () => ({
      preferences,
      setNotification: (key, on) =>
        update((current) => ({ ...current, notifications: { ...current.notifications, [key]: on } })),
      setReminderLead: (minutes) => update((current) => ({ ...current, reminderLeadMinutes: minutes })),
      resetPreferences: async () => {
        changedBeforeLoad.current = true;
        latest.current = DEFAULT_PREFERENCES;
        setPreferences(DEFAULT_PREFERENCES);
        setThemePreference('system');
        await clearStoredValue(PREFERENCES_STORAGE_KEY);
      },
    }),
    [preferences, update, setThemePreference],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesValue {
  const value = useContext(PreferencesContext);
  if (!value) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return value;
}
