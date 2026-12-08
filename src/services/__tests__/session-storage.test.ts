import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import type { AuthSession } from '@/services/auth-types';
import { clearSession, loadSession, saveSession } from '@/services/session-storage';
import {
  clearSession as clearWebSession,
  loadSession as loadWebSession,
  saveSession as saveWebSession,
} from '@/services/session-storage.web';
import {
  getSessionStorageKey,
  parseSession,
  serializeSession,
  SESSION_STORAGE_KEY,
} from '@/services/session-storage-parse';

const mockSecureStoreMemory = new Map<string, string>();
let mockThrowOnSecureRead = false;

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => {
    if (mockThrowOnSecureRead) {
      throw new Error('Keychain locked');
    }
    return mockSecureStoreMemory.get(key) ?? null;
  }),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStoreMemory.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStoreMemory.delete(key);
  }),
}));

const sampleSession: AuthSession = {
  token: 'mock-token-u-4-1',
  user: {
    id: 'u-4',
    role: 'starosta',
    name: 'Marek Zieliński',
    email: 'marek.z@student.pk.edu.pl',
    field: INITIAL_CHOICE.field,
    groups: INITIAL_CHOICE,
  },
};

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;

beforeEach(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
});

afterEach(() => {
  if (originalApiUrl === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
  }
});

describe('parseSession and serializeSession', () => {
  test('round-trips a valid session for each role', () => {
    for (const role of ['student', 'starosta', 'lecturer', 'admin'] as const) {
      const session: AuthSession = {
        ...sampleSession,
        user: { ...sampleSession.user, role, groups: role === 'student' ? null : INITIAL_CHOICE },
      };
      expect(parseSession(serializeSession(session))).toEqual(session);
    }
  });

  test('rejects missing, malformed, or invalid payloads', () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession('')).toBeNull();
    expect(parseSession('{not-json')).toBeNull();
    expect(parseSession(JSON.stringify({ token: '', user: sampleSession.user }))).toBeNull();
    expect(parseSession(JSON.stringify({ token: 't', user: { ...sampleSession.user, role: 'superadmin' } }))).toBeNull();
    expect(
      parseSession(JSON.stringify({ token: 't', user: { ...sampleSession.user, groups: { deanGroup: 'GL1' } } })),
    ).toBeNull();
  });
});

describe('native secure storage session persistence', () => {
  beforeEach(() => {
    mockSecureStoreMemory.clear();
    mockThrowOnSecureRead = false;
  });

  test('saves and restores a session offline without network access', async () => {
    await saveSession(sampleSession);
    expect(mockSecureStoreMemory.has(SESSION_STORAGE_KEY)).toBe(true);
    await expect(loadSession()).resolves.toEqual(sampleSession);
  });

  test('clearSession removes the stored token', async () => {
    await saveSession(sampleSession);
    await clearSession();
    expect(mockSecureStoreMemory.has(SESSION_STORAGE_KEY)).toBe(false);
    await expect(loadSession()).resolves.toBeNull();
  });

  test('returns null if secure storage throws or contains corrupted data', async () => {
    mockSecureStoreMemory.set(SESSION_STORAGE_KEY, '{broken');
    await expect(loadSession()).resolves.toBeNull();

    mockThrowOnSecureRead = true;
    await expect(loadSession()).resolves.toBeNull();
  });
});

describe('web localStorage session persistence', () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  const setGlobalLocalStorage = (storage: Storage | undefined) => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: storage,
    });
  };

  beforeEach(() => {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  test('saves, restores, and clears the session in localStorage', async () => {
    const storage = createMemoryStorage();
    setGlobalLocalStorage(storage);

    await saveWebSession(sampleSession);
    await expect(loadWebSession()).resolves.toEqual(sampleSession);

    await clearWebSession();
    await expect(loadWebSession()).resolves.toBeNull();
  });

  test('handles SSR safely when localStorage is unavailable', async () => {
    setGlobalLocalStorage(undefined);
    await expect(saveWebSession(sampleSession)).resolves.toBeUndefined();
    await expect(loadWebSession()).resolves.toBeNull();
    await expect(clearWebSession()).resolves.toBeUndefined();
  });
});

describe('session storage origin and provider scoping', () => {
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

  beforeEach(() => {
    mockSecureStoreMemory.clear();
    mockThrowOnSecureRead = false;
  });

  afterEach(() => {
    if (originalLocalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalLocalStorage);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  });

  test('produces SecureStore-safe distinct keys per auth mode and API origin', () => {
    const mockKey = getSessionStorageKey(undefined);
    const blankKey = getSessionStorageKey('   ');
    const localKey = getSessionStorageKey('http://localhost:3000/');
    const prodKey = getSessionStorageKey('https://api.thegoodplanner.pl');
    const invalidKey = getSessionStorageKey('not-a-valid-url');

    expect(mockKey).toBe(SESSION_STORAGE_KEY);
    expect(blankKey).toBe(SESSION_STORAGE_KEY);
    expect(new Set([mockKey, localKey, prodKey, invalidKey]).size).toBe(4);
    for (const key of [mockKey, localKey, prodKey, invalidKey]) {
      expect(key).toMatch(/^[a-zA-Z0-9._-]+$/);
    }
  });

  test('does not restore a mock or other-origin session after switching EXPO_PUBLIC_API_URL', async () => {
    const webStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: webStorage,
    });

    delete process.env.EXPO_PUBLIC_API_URL;
    await saveSession(sampleSession);
    await saveWebSession(sampleSession);

    process.env.EXPO_PUBLIC_API_URL = 'https://api.thegoodplanner.pl';
    await expect(loadSession()).resolves.toBeNull();
    await expect(loadWebSession()).resolves.toBeNull();

    const httpSession: AuthSession = { ...sampleSession, token: 'real-bearer-token' };
    await saveSession(httpSession);
    await saveWebSession(httpSession);
    await expect(loadSession()).resolves.toEqual(httpSession);
    await expect(loadWebSession()).resolves.toEqual(httpSession);

    process.env.EXPO_PUBLIC_API_URL = 'http://localhost:3000';
    await expect(loadSession()).resolves.toBeNull();
    await expect(loadWebSession()).resolves.toBeNull();
  });
});
