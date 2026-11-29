import { beforeEach, describe, expect, jest, test } from '@jest/globals';

import { clearStoredValue, loadStoredValue, saveStoredValue } from '@/services/preferences-storage';
import {
  clearStoredValue as clearWebValue,
  loadStoredValue as loadWebValue,
  saveStoredValue as saveWebValue,
} from '@/services/preferences-storage.web';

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

const KEY = 'thegoodplanner.preferences.v1';

describe('native preferences storage', () => {
  beforeEach(() => {
    mockSecureStoreMemory.clear();
    mockThrowOnSecureRead = false;
  });

  test('a saved value reads back', async () => {
    await saveStoredValue(KEY, '{"reminderLeadMinutes":30}');
    await expect(loadStoredValue(KEY)).resolves.toBe('{"reminderLeadMinutes":30}');
  });

  test('a cleared value reads back as nothing', async () => {
    await saveStoredValue(KEY, 'dark');
    await clearStoredValue(KEY);
    await expect(loadStoredValue(KEY)).resolves.toBeNull();
  });

  test('a failing read gives nothing instead of an error', async () => {
    mockThrowOnSecureRead = true;
    await expect(loadStoredValue(KEY)).resolves.toBeNull();
  });
});

describe('web preferences storage', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: createMemoryStorage(),
    });
  });

  test('a value is saved, read back and cleared in localStorage', async () => {
    await saveWebValue(KEY, 'dark');
    await expect(loadWebValue(KEY)).resolves.toBe('dark');
    await clearWebValue(KEY);
    await expect(loadWebValue(KEY)).resolves.toBeNull();
  });

  test('without localStorage nothing is read and saving does not fail', async () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: undefined });
    await expect(saveWebValue(KEY, 'dark')).resolves.toBeUndefined();
    await expect(loadWebValue(KEY)).resolves.toBeNull();
  });
});
