import * as SecureStore from 'expo-secure-store';

/** Reads a small saved value (preferences, theme) from device storage; a failed read gives null. */
export async function loadStoredValue(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

/** Saves a small value in device storage; a failed write is ignored so the screen keeps working. */
export async function saveStoredValue(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // The choice still applies for this session.
  }
}

export async function clearStoredValue(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Nothing to clear.
  }
}
