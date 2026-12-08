import {
  CODE_TTL_SECONDS,
  MAX_CODE_ATTEMPTS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  normalizeVerificationCode,
  RESEND_COOLDOWN_SECONDS,
  roleForEmail,
  validateNewPassword,
  validateResetEmail,
  validateVerificationCode,
} from '@/data/auth-rules';
import { copyGroupChoice, type GroupChoice, INITIAL_CHOICE } from '@/data/groups';
import { MOCK_ACCOUNTS, type MockAccount } from '@/data/mock-accounts';
import { effectiveRole } from '@/data/role-assignments';
import type {
  AuthService,
  AuthUser,
  CodeDispatchResult,
  VerificationPurpose,
} from '@/services/auth-types';
import { type MockDirectory, mockDirectory } from '@/services/mock-directory';

export const MOCK_VERIFICATION_CODE = '123456';

export type MockAccountSeed = MockAccount & { verified?: boolean };

export interface AuthMockOptions {
  accounts?: MockAccountSeed[];
  /** Simulated network delay, so the screens can show their loading state. */
  delayMs?: number;
  /** Injected clock returning epoch milliseconds (used by expiry and cooldown tests). */
  now?: () => number;
  /** Custom 6-digit code generator; defaults to `MOCK_VERIFICATION_CODE`. */
  codeGenerator?: (context: { email: string; purpose: VerificationPurpose; sequence: number }) => string;
  /** Shared mock state; when given, the role comes from the starosta and admin assignments (SCRUM-75). */
  directory?: MockDirectory;
}

interface StoredMockAccount extends MockAccount {
  verified: boolean;
}

interface VerificationRecord {
  code: string;
  expiresAtMs: number;
  attempts: number;
}

interface ActiveTokenRecord {
  userId: string;
  fallbackGroups: GroupChoice | null;
}

/** The account a mock token was issued for (`mock-token-<userId>-<n>`, demo tokens too), or null. */
export function parseSeededToken(token: string): { isDemo: boolean; userId: string } | null {
  if (!token.startsWith('mock-token-')) {
    return null;
  }
  const withoutPrefix = token.slice('mock-token-'.length);
  const isDemo = withoutPrefix.startsWith('demo-');
  const body = isDemo ? withoutPrefix.slice('demo-'.length) : withoutPrefix;
  const lastDash = body.lastIndexOf('-');
  if (lastDash <= 0) {
    return null;
  }
  const userId = body.slice(0, lastDash);
  const seq = body.slice(lastDash + 1);
  if (!/^\d+$/.test(seq)) {
    return null;
  }
  return { isDemo, userId };
}

function copyGroups(groups: GroupChoice | null): GroupChoice | null {
  if (!groups) {
    return null;
  }
  return copyGroupChoice(groups);
}

function toUser(account: StoredMockAccount, fallbackGroups: GroupChoice | null = null): AuthUser {
  return {
    id: account.id,
    role: account.role,
    name: account.name,
    email: account.email,
    field: account.field,
    groups: copyGroups(account.groups ?? fallbackGroups),
  };
}

function codeKey(email: string, purpose: VerificationPurpose): string {
  return `${purpose}:${email}`;
}

/** In-memory auth service. Each instance has its own copy of accounts, codes, and active tokens. */
export function createAuthMock({
  accounts = MOCK_ACCOUNTS,
  delayMs = 400,
  now = () => Date.now(),
  codeGenerator = () => MOCK_VERIFICATION_CODE,
  directory,
}: AuthMockOptions = {}): AuthService {
  const store: StoredMockAccount[] = accounts.map((account) => ({
    ...account,
    email: normalizeEmail(account.email),
    groups: copyGroups(account.groups),
    verified: account.verified ?? true,
  }));
  directory?.attachAccounts(() =>
    store.map((account) => ({
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      groups: copyGroups(account.groups),
    })),
  );
  // The role an account works with right now; without a directory it is the stored role.
  const asUser = (account: StoredMockAccount, fallbackGroups: GroupChoice | null = null): AuthUser => {
    const user = toUser(account, fallbackGroups);
    return directory ? { ...user, role: effectiveRole(account.id, account.role, directory.assignments()) } : user;
  };
  const seededVerifiedIds = new Set(store.filter((account) => account.verified).map((account) => account.id));
  const activeTokens = new Map<string, ActiveTokenRecord>();
  const revokedTokens = new Set<string>();
  const revokedSeedUsers = new Set<string>();
  const codes = new Map<string, VerificationRecord>();
  const resendCooldowns = new Map<string, number>();

  let nextId = store.length + 1;
  let tokenSeq = 0;
  let codeSeq = 0;

  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());
  const findByEmail = (email: string) => store.find((account) => account.email === normalizeEmail(email));

  const issueToken = (userId: string, fallbackGroups: GroupChoice | null = null, isDemo = false) => {
    const token = isDemo ? `mock-token-demo-${userId}-${++tokenSeq}` : `mock-token-${userId}-${++tokenSeq}`;
    activeTokens.set(token, { userId, fallbackGroups: copyGroups(fallbackGroups) });
    return token;
  };

  const revokeAllTokensFor = (userId: string) => {
    revokedSeedUsers.add(userId);
    for (const [token, session] of activeTokens.entries()) {
      if (session.userId === userId) {
        activeTokens.delete(token);
        revokedTokens.add(token);
      }
    }
  };

  const recordResendCooldown = (email: string, purpose: VerificationPurpose) => {
    resendCooldowns.set(codeKey(email, purpose), now() + RESEND_COOLDOWN_SECONDS * 1000);
  };

  const issueCode = (email: string, purpose: VerificationPurpose) => {
    const currentTime = now();
    const record: VerificationRecord = {
      code: codeGenerator({ email, purpose, sequence: ++codeSeq }),
      expiresAtMs: currentTime + CODE_TTL_SECONDS * 1000,
      attempts: 0,
    };
    codes.set(codeKey(email, purpose), record);
  };

  const checkResendCooldown = (email: string, purpose: VerificationPurpose): CodeDispatchResult | null => {
    const availableAtMs = resendCooldowns.get(codeKey(email, purpose));
    const currentTime = now();
    if (availableAtMs !== undefined && currentTime < availableAtMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((availableAtMs - currentTime) / 1000));
      return { ok: false, error: 'resend-cooldown', retryAfterSeconds };
    }
    return null;
  };

  const consumeCode = (
    email: string,
    purpose: VerificationPurpose,
    normalizedCode: string,
  ): { ok: true } | { ok: false; error: 'invalid-code' | 'code-expired' | 'code-blocked' } => {
    const key = codeKey(email, purpose);
    const record = codes.get(key);
    if (!record) {
      return { ok: false, error: 'invalid-code' };
    }
    if (record.attempts >= MAX_CODE_ATTEMPTS) {
      return { ok: false, error: 'code-blocked' };
    }
    if (now() >= record.expiresAtMs) {
      return { ok: false, error: 'code-expired' };
    }
    if (normalizedCode !== record.code) {
      record.attempts += 1;
      if (record.attempts >= MAX_CODE_ATTEMPTS) {
        return { ok: false, error: 'code-blocked' };
      }
      return { ok: false, error: 'invalid-code' };
    }
    codes.delete(key);
    return { ok: true };
  };

  return {
    async signIn(email, password) {
      await wait();
      const normalized = normalizeEmail(email);
      if (!normalized || !password) {
        return { ok: false, error: 'invalid-input' };
      }
      const account = findByEmail(normalized);
      if (!account || account.password !== password) {
        return { ok: false, error: 'invalid-credentials' };
      }
      if (!account.verified) {
        return { ok: false, error: 'unverified' };
      }
      return { ok: true, session: { token: issueToken(account.id), user: asUser(account) } };
    },

    async signInDemo(role) {
      await wait();
      const account = store.find((candidate) => candidate.role === role);
      if (!account) {
        throw new Error(`No demo account configured for role ${role}`);
      }
      // Demo shortcuts jump straight to the role's home screen even when the student account starts without groups.
      const fallbackGroups =
        (role === 'student' || role === 'starosta') && !account.groups ? { ...INITIAL_CHOICE } : null;
      return { token: issueToken(account.id, fallbackGroups, true), user: asUser(account, fallbackGroups) };
    },

    async signUp(input) {
      await wait();
      const email = normalizeEmail(input.email);
      const name = input.name.trim();
      if (
        !name ||
        validateResetEmail(email) ||
        input.password.length < MIN_PASSWORD_LENGTH ||
        input.password.length > MAX_PASSWORD_LENGTH
      ) {
        return { ok: false, error: 'invalid-input' };
      }
      const cooldown = checkResendCooldown(email, 'email-verify');
      if (cooldown && !cooldown.ok && cooldown.error === 'resend-cooldown') {
        return cooldown;
      }
      const role = roleForEmail(email);
      if (!role) {
        return { ok: false, error: 'unsupported-domain' };
      }
      if (findByEmail(email)) {
        return { ok: false, error: 'email-taken' };
      }
      const account: StoredMockAccount = {
        id: `u-${nextId++}`,
        role,
        name,
        email,
        password: input.password,
        field: role === 'student' ? input.field : null,
        groups: null,
        verified: false,
      };
      store.push(account);
      issueCode(email, 'email-verify');
      recordResendCooldown(email, 'email-verify');
      return {
        ok: true,
        status: 'pending-verification',
        email,
        role,
        expiresInSeconds: CODE_TTL_SECONDS,
        resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
      };
    },

    async verifyEmail({ email, code, password }) {
      await wait();
      const normalizedEmail = normalizeEmail(email);
      const normalizedCode = normalizeVerificationCode(code);
      if (
        validateResetEmail(normalizedEmail) ||
        validateVerificationCode(normalizedCode) ||
        !password ||
        password.length > MAX_PASSWORD_LENGTH
      ) {
        return { ok: false, error: 'invalid-input' };
      }
      const account = findByEmail(normalizedEmail);
      if (!account || account.verified || account.password !== password) {
        return { ok: false, error: 'invalid-code' };
      }
      const check = consumeCode(normalizedEmail, 'email-verify', normalizedCode);
      if (!check.ok) {
        return check;
      }
      account.verified = true;
      return { ok: true, session: { token: issueToken(account.id), user: asUser(account) } };
    },

    async resendCode({ email, purpose }) {
      await wait();
      const normalizedEmail = normalizeEmail(email);
      if (validateResetEmail(normalizedEmail) || (purpose !== 'email-verify' && purpose !== 'password-reset')) {
        return { ok: false, error: 'invalid-input' };
      }
      const cooldown = checkResendCooldown(normalizedEmail, purpose);
      if (cooldown) {
        return cooldown;
      }
      const account = findByEmail(normalizedEmail);
      if (account && (purpose === 'password-reset' || !account.verified)) {
        issueCode(normalizedEmail, purpose);
      }
      recordResendCooldown(normalizedEmail, purpose);
      return {
        ok: true,
        email: normalizedEmail,
        expiresInSeconds: CODE_TTL_SECONDS,
        resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
      };
    },

    async signOut(token) {
      await wait();
      if (!token) {
        return { ok: false, error: 'unauthorized' };
      }
      if (activeTokens.delete(token)) {
        revokedTokens.add(token);
        return { ok: true };
      }
      if (revokedTokens.has(token)) {
        return { ok: false, error: 'unauthorized' };
      }
      const parsed = parseSeededToken(token);
      if (!parsed || !seededVerifiedIds.has(parsed.userId) || revokedSeedUsers.has(parsed.userId)) {
        return { ok: false, error: 'unauthorized' };
      }
      const account = store.find((candidate) => candidate.id === parsed.userId);
      if (!account || !account.verified) {
        return { ok: false, error: 'unauthorized' };
      }
      revokedTokens.add(token);
      return { ok: true };
    },

    async getCurrentUser(token) {
      await wait();
      const session = activeTokens.get(token);
      if (session) {
        const account = store.find((candidate) => candidate.id === session.userId);
        if (!account || !account.verified) {
          activeTokens.delete(token);
          return { ok: false, error: 'unauthorized' };
        }
        return { ok: true, user: asUser(account, session.fallbackGroups) };
      }
      if (revokedTokens.has(token)) {
        return { ok: false, error: 'unauthorized' };
      }
      const parsed = parseSeededToken(token);
      if (!parsed || !seededVerifiedIds.has(parsed.userId) || revokedSeedUsers.has(parsed.userId)) {
        return { ok: false, error: 'unauthorized' };
      }
      const account = store.find((candidate) => candidate.id === parsed.userId);
      if (!account || !account.verified) {
        return { ok: false, error: 'unauthorized' };
      }
      const fallbackGroups =
        parsed.isDemo && (account.role === 'student' || account.role === 'starosta') && !account.groups
          ? { ...INITIAL_CHOICE }
          : null;
      return { ok: true, user: asUser(account, fallbackGroups) };
    },

    async requestPasswordReset(email) {
      await wait();
      const normalizedEmail = normalizeEmail(email);
      if (validateResetEmail(normalizedEmail)) {
        return { ok: false, error: 'invalid-input' };
      }
      const cooldown = checkResendCooldown(normalizedEmail, 'password-reset');
      if (cooldown) {
        return cooldown;
      }
      if (findByEmail(normalizedEmail)) {
        issueCode(normalizedEmail, 'password-reset');
      }
      recordResendCooldown(normalizedEmail, 'password-reset');
      return {
        ok: true,
        email: normalizedEmail,
        expiresInSeconds: CODE_TTL_SECONDS,
        resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
      };
    },

    async confirmPasswordReset({ email, code, newPassword }) {
      await wait();
      const normalizedEmail = normalizeEmail(email);
      const normalizedCode = normalizeVerificationCode(code);
      if (
        validateResetEmail(normalizedEmail) ||
        validateVerificationCode(normalizedCode) ||
        validateNewPassword(newPassword)
      ) {
        return { ok: false, error: 'invalid-input' };
      }
      const account = findByEmail(normalizedEmail);
      const check = consumeCode(normalizedEmail, 'password-reset', normalizedCode);
      if (!check.ok) {
        return check;
      }
      if (!account) {
        return { ok: false, error: 'invalid-code' };
      }
      account.password = newPassword;
      account.verified = true;
      codes.delete(codeKey(normalizedEmail, 'email-verify'));
      revokeAllTokensFor(account.id);
      return { ok: true };
    },

    async saveGroupChoice(userId, choice) {
      await wait();
      const account = store.find((candidate) => candidate.id === userId);
      if (!account) {
        throw new Error(`Unknown user ${userId}`);
      }
      account.groups = copyGroups(choice);
      // The cohort picked in step 2 is the account's field from now on.
      account.field = choice.field;
      return asUser(account);
    },
  };
}

/** Shared instance used through `src/services/auth.ts`. */
export const authService = createAuthMock({ directory: mockDirectory });
