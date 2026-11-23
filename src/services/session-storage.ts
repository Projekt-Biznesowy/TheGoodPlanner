import * as SecureStore from 'expo-secure-store';

import type { AuthSession } from '@/services/auth-types';
import { parseSession, serializeSession, SESSION_STORAGE_KEY } from '@/services/session-storage-parse';

/** Reads the persisted session from device secure storage. */
export async function loadSession(): Promise<AuthSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_STORAGE_KEY);
    return parseSession(raw);
  } catch {
    return null;
  }
}

/** Persists the current session in device secure storage. */
export async function saveSession(session: AuthSession): Promise<void> {
  await SecureStore.setItemAsync(SESSION_STORAGE_KEY, serializeSession(session));
}

/** Removes the persisted session from device secure storage. */
export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(SESSION_STORAGE_KEY);
}
