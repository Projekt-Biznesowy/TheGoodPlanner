import { normalizeEmail } from '@/data/auth-rules';

export interface PendingVerificationEntry {
  password: string;
  name?: string;
  field?: string | null;
}

export interface PendingVerificationStore {
  set: (email: string, entry: PendingVerificationEntry) => void;
  get: (email: string) => PendingVerificationEntry | null;
  clear: (email: string) => void;
  clearAll: () => void;
}

/**
 * In-memory store for sign-up / unverified-sign-in passwords and optional profile hydration fields.
 * Never persists to device storage or Expo Router URL parameters.
 */
export function createPendingVerificationStore(): PendingVerificationStore {
  const entries = new Map<string, PendingVerificationEntry>();

  return {
    set(email, entry) {
      const normalized = normalizeEmail(email);
      if (!normalized || !entry.password) {
        return;
      }
      const existing = entries.get(normalized);
      const trimmedName = entry.name !== undefined ? entry.name.trim() || undefined : existing?.name;
      const resolvedField = entry.field !== undefined ? entry.field : existing?.field;
      entries.set(normalized, {
        password: entry.password,
        ...(trimmedName !== undefined ? { name: trimmedName } : {}),
        ...(resolvedField !== undefined ? { field: resolvedField } : {}),
      });
    },

    get(email) {
      const normalized = normalizeEmail(email);
      if (!normalized) {
        return null;
      }
      const entry = entries.get(normalized);
      return entry ? { ...entry } : null;
    },

    clear(email) {
      const normalized = normalizeEmail(email);
      if (!normalized) {
        return;
      }
      entries.delete(normalized);
    },

    clearAll() {
      entries.clear();
    },
  };
}

const defaultStore = createPendingVerificationStore();

export function setPendingVerification(email: string, entry: PendingVerificationEntry): void {
  defaultStore.set(email, entry);
}

export function getPendingVerification(email: string): PendingVerificationEntry | null {
  return defaultStore.get(email);
}

export function clearPendingVerification(email: string): void {
  defaultStore.clear(email);
}

export function clearAllPendingVerifications(): void {
  defaultStore.clearAll();
}
