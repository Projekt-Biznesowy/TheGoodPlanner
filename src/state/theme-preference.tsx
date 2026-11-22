import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';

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

/** Holds the user's manual appearance choice ("Jasny" / "Ciemny" / "Systemowy") from Settings. */
export function ThemePreferenceProvider({ children }: { children: ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>('system');
  const systemScheme = useColorScheme();
  const resolvedScheme = resolveColorScheme(preference, systemScheme);

  const value = useMemo<ThemePreferenceValue>(
    () => ({
      preference,
      setPreference,
      resolvedScheme,
    }),
    [preference, resolvedScheme],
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
