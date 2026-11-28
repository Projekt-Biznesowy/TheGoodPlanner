import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { parseThemePreference, THEME_STORAGE_KEY } from '@/data/preferences';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { loadStoredValue, saveStoredValue } from '@/services/preferences-storage';

export type ThemePreference = 'light' | 'dark' | 'system';
export type ResolvedColorScheme = 'light' | 'dark';

export function resolveColorScheme(
  preference: ThemePreference,
  systemScheme: string | null | undefined,
): ResolvedColorScheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  return systemScheme === 'dark' ? 'dark' : 'light';
}

interface ThemePreferenceValue {
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
  resolvedScheme: ResolvedColorScheme;
}

const ThemePreferenceContext = createContext<ThemePreferenceValue | null>(null);

/** Holds the user's manual appearance choice ("Jasny" / "Ciemny" / "Systemowy") from Settings, kept on the device. */
export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const chosenBeforeLoad = useRef(false);
  const systemScheme = useColorScheme();

  useEffect(() => {
    let active = true;
    loadStoredValue(THEME_STORAGE_KEY).then((raw) => {
      if (active && !chosenBeforeLoad.current) {
        setPreferenceState(parseThemePreference(raw));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback((next: ThemePreference) => {
    chosenBeforeLoad.current = true;
    setPreferenceState(next);
    void saveStoredValue(THEME_STORAGE_KEY, next);
  }, []);
  const resolvedScheme = resolveColorScheme(preference, systemScheme);

  const value = useMemo<ThemePreferenceValue>(
    () => ({
      preference,
      setPreference,
      resolvedScheme,
    }),
    [preference, setPreference, resolvedScheme],
  );

  return <ThemePreferenceContext.Provider value={value}>{children}</ThemePreferenceContext.Provider>;
}

export function useThemePreference(): ThemePreferenceValue {
  const value = useContext(ThemePreferenceContext);
  if (!value) {
    throw new Error('useThemePreference must be used inside ThemePreferenceProvider');
  }
  return value;
}

export function useResolvedColorScheme(): ResolvedColorScheme {
  const value = useContext(ThemePreferenceContext);
  const systemScheme = useColorScheme();
  return value ? value.resolvedScheme : resolveColorScheme('system', systemScheme);
}
