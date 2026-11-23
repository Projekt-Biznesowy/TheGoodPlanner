import { normalizeEmail, validateSignUp } from '@/data/auth-rules';
import type { GroupChoice } from '@/data/groups';
import { MOCK_ACCOUNTS, type MockAccount } from '@/data/mock-accounts';
import type { AuthService, AuthUser } from '@/services/auth-types';

interface AuthMockOptions {
  accounts?: MockAccount[];
  /** Simulated network delay, so the screens can show their loading state. */
  delayMs?: number;
}

function copyGroups(groups: GroupChoice | null): GroupChoice | null {
  return groups ? { ...groups } : null;
}

function toUser(account: MockAccount): AuthUser {
  return {
    id: account.id,
    role: account.role,
    name: account.name,
    email: account.email,
    field: account.field,
    groups: copyGroups(account.groups),
  };
}

/** In-memory auth service. Each instance has its own copy of the accounts. */
export function createAuthMock({ accounts = MOCK_ACCOUNTS, delayMs = 400 }: AuthMockOptions = {}): AuthService {
  const store: MockAccount[] = accounts.map((account) => ({ ...account, groups: copyGroups(account.groups) }));
  let nextId = store.length + 1;

  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());
  const findByEmail = (email: string) => store.find((account) => account.email === normalizeEmail(email));

  return {
    async signIn(email, password) {
      await wait();
      const account = findByEmail(email);
      if (!account || account.password !== password) {
        return { ok: false, error: 'invalid-credentials' };
      }
      return { ok: true, user: toUser(account) };
    },

    async signUp(input) {
      await wait();
      if (Object.keys(validateSignUp(input)).length > 0) {
        return { ok: false, error: 'invalid-input' };
      }
      if (findByEmail(input.email)) {
        return { ok: false, error: 'email-taken' };
      }
      const account: MockAccount = {
        id: `u-${nextId++}`,
        role: input.role,
        name: input.name.trim(),
        email: normalizeEmail(input.email),
        password: input.password,
        field: input.role === 'student' ? input.field : null,
        groups: null,
      };
      store.push(account);
      return { ok: true, user: toUser(account) };
    },

    async requestPasswordReset() {
      // No e-mail is sent on the mock; the screen only confirms the request.
      await wait();
    },

    async saveGroupChoice(userId, choice) {
      await wait();
      const account = store.find((candidate) => candidate.id === userId);
      if (!account) {
        throw new Error(`Unknown user ${userId}`);
      }
      account.groups = { ...choice };
      return toUser(account);
    },
  };
}

/** Shared instance used by the screens. SCRUM-44 swaps it for the real service. */
export const authService = createAuthMock();
