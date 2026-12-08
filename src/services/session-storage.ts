import * as SecureStore from 'expo-secure-store';

import type { AuthSession } from '@/services/auth-types';
import { getSessionStorageKey, parseSession, serializeSession } from '@/services/session-storage-parse';

/** Reads the persisted session from device secure storage. */
export async function loadSession(): Promise<AuthSession | null> {
  try {
    const raw = await SecureStore.getItemAsync(getSessionStorageKey(process.env.EXPO_PUBLIC_API_URL));
    return parseSession(raw);
  } catch {
    return null;
  }
}

/** Persists the current session in device secure storage. */
export async function saveSession(session: AuthSession): Promise<void> {
  await SecureStore.setItemAsync(getSessionStorageKey(process.env.EXPO_PUBLIC_API_URL), serializeSession(session));
}

/** Removes the persisted session from device secure storage. */
export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(getSessionStorageKey(process.env.EXPO_PUBLIC_API_URL));
}
