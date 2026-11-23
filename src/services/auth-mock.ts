import { normalizeEmail, validateSignUp } from '@/data/auth-rules';
import { type GroupChoice, INITIAL_CHOICE } from '@/data/groups';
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
  let tokenSeq = 0;

  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());
  const findByEmail = (email: string) => store.find((account) => account.email === normalizeEmail(email));
  const issueToken = (userId: string) => `mock-token-${userId}-${++tokenSeq}`;

  return {
    async signIn(email, password) {
      await wait();
      const account = findByEmail(email);
      if (!account || account.password !== password) {
        return { ok: false, error: 'invalid-credentials' };
      }
      return { ok: true, session: { token: issueToken(account.id), user: toUser(account) } };
    },

    async signInDemo(role) {
      await wait();
      const account = store.find((candidate) => candidate.role === role);
      if (!account) {
        throw new Error(`No demo account configured for role ${role}`);
      }
      const user = toUser(account);
      // Demo shortcuts jump straight to the role's home screen even when the student account starts without groups.
      if ((role === 'student' || role === 'starosta') && !user.groups) {
        user.groups = { ...INITIAL_CHOICE };
      }
      return { token: issueToken(account.id), user };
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
      return { ok: true, session: { token: issueToken(account.id), user: toUser(account) } };
    },

    async signOut(_token) {
      await wait();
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

/** Shared instance used through `src/services/auth.ts`. */
export const authService = createAuthMock();
