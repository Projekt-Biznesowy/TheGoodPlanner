import type { AuthSession } from '@/services/auth-types';
import { getSessionStorageKey, parseSession, serializeSession } from '@/services/session-storage-parse';

function getLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage != null) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/** Reads the persisted session from browser localStorage (safe on SSR). */
export async function loadSession(): Promise<AuthSession | null> {
  const storage = getLocalStorage();
  if (!storage) {
    return null;
  }
  try {
    return parseSession(storage.getItem(getSessionStorageKey(process.env.EXPO_PUBLIC_API_URL)));
  } catch {
    return null;
  }
}

/** Persists the current session in browser localStorage (safe on SSR). */
export async function saveSession(session: AuthSession): Promise<void> {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(getSessionStorageKey(process.env.EXPO_PUBLIC_API_URL), serializeSession(session));
  } catch {
    // Ignore storage quota or privacy mode errors on web.
  }
}

/** Removes the persisted session from browser localStorage (safe on SSR). */
export async function clearSession(): Promise<void> {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(getSessionStorageKey(process.env.EXPO_PUBLIC_API_URL));
  } catch {
    // Ignore storage access errors on web.
  }
}
