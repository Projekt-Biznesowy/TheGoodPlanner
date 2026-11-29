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

/** Reads a small saved value (preferences, theme) from browser localStorage (safe on SSR). */
export async function loadStoredValue(key: string): Promise<string | null> {
  try {
    return getLocalStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export async function saveStoredValue(key: string, value: string): Promise<void> {
  try {
    getLocalStorage()?.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy mode errors on web.
  }
}

export async function clearStoredValue(key: string): Promise<void> {
  try {
    getLocalStorage()?.removeItem(key);
  } catch {
    // Ignore storage access errors on web.
  }
}
