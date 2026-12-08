import { normalizeEmail, normalizeVerificationCode, type SignUpRole } from '@/data/auth-rules';
import type { GroupChoice } from '@/data/groups';
import type {
  AuthService,
  AuthSession,
  AuthTransportError,
  AuthUser,
  CodeDispatchResult,
  CodeVerifyError,
  ConfirmPasswordResetResult,
  CurrentUserResult,
  SignInResult,
  SignOutResult,
  SignUpResult,
  UserRole,
  VerifyEmailResult,
} from '@/services/auth-types';
import { createHttpClient, type HttpClient, type HttpFailure, type HttpResult } from '@/services/http-client';
import { loadStoredValue, saveStoredValue } from '@/services/preferences-storage';
import { loadSession } from '@/services/session-storage';
import {
  getPendingVerification as defaultGetPendingVerification,
  type PendingVerificationEntry,
} from '@/state/pending-verification';

const PROFILE_STORAGE_KEY_PREFIX = 'thegoodplanner.auth-profile.v1.';
const VALID_ROLES: ReadonlySet<UserRole> = new Set(['student', 'starosta', 'lecturer', 'admin']);
const VALID_SIGNUP_ROLES: ReadonlySet<SignUpRole> = new Set(['student', 'lecturer']);

interface BackendUser {
  id: string;
  email: string;
  role: UserRole;
}

interface BackendSessionPayload {
  token: string;
  user: BackendUser;
}

interface BackendSignUpPayload {
  status: 'pending-verification';
  email: string;
  role: SignUpRole;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

interface BackendCodeDispatchPayload {
  email: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/** Locally persisted profile fields until C6 adds dedicated profile and group endpoints. */
export interface AuthHttpProfile {
  name: string;
  field: string | null;
  groups: GroupChoice | null;
}

export interface AuthHttpOptions {
  /** Reads the in-memory verification entry for `email` (defaults to `pending-verification`). */
  getPendingVerification?: (email: string) => PendingVerificationEntry | null;
  /** Loads interim local profile metadata for a user id. */
  loadProfile?: (userId: string) => Promise<AuthHttpProfile | null>;
  /** Persists interim local profile metadata for a user id. */
  saveProfile?: (userId: string, profile: AuthHttpProfile) => Promise<void>;
  /** Loads the active persisted session as a fallback for `saveGroupChoice` after restarts. */
  loadCurrentSession?: () => Promise<AuthSession | null>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isStudentLikeRole(role: UserRole): boolean {
  return role === 'student' || role === 'starosta';
}

function profileStorageKey(userId: string): string {
  const safeId = userId.replace(/[^a-zA-Z0-9.-]/g, (ch) => `_${ch.charCodeAt(0).toString(16)}_`);
  return `${PROFILE_STORAGE_KEY_PREFIX}${safeId}`;
}

function parseGroupChoice(raw: unknown): GroupChoice | null {
  if (!isRecord(raw)) {
    return null;
  }
  const { field, deanGroup, lab, exercise } = raw;
  if (
    !isNonEmptyString(field) ||
    !isNonEmptyString(deanGroup) ||
    !isNonEmptyString(lab) ||
    !isNonEmptyString(exercise)
  ) {
    return null;
  }
  return { field, deanGroup, lab, exercise };
}

function parseStoredProfile(raw: string | null): AuthHttpProfile | null {
  if (!raw) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.name !== 'string') {
    return null;
  }
  const field = parsed.field === null || typeof parsed.field === 'string' ? parsed.field : null;
  const groups = parsed.groups === null ? null : parseGroupChoice(parsed.groups);
  if (parsed.groups !== null && groups === null) {
    return null;
  }
  return { name: parsed.name, field, groups };
}

function copyProfile(profile: AuthHttpProfile): AuthHttpProfile {
  return {
    name: profile.name,
    field: profile.field,
    groups: profile.groups ? { ...profile.groups } : null,
  };
}

function copyUser(user: AuthUser): AuthUser {
  return {
    ...user,
    groups: user.groups ? { ...user.groups } : null,
  };
}

/** Derives a readable display name from the local part of an e-mail address when no profile name is cached. */
export function deriveNameFromEmail(email: string): string {
  const normalized = normalizeEmail(email);
  const atIndex = normalized.indexOf('@');
  const localPart = atIndex >= 0 ? normalized.slice(0, atIndex) : normalized;
  const withoutPlus = localPart.includes('+') ? localPart.slice(0, localPart.indexOf('+')) || localPart : localPart;
  const words = withoutPlus
    .split(/[._-]+/)
    .map((segment) => segment.trim())
    .filter(Boolean)
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1));
  if (words.length > 0) {
    return words.join(' ');
  }
  return localPart || 'Użytkownik';
}

function parseBackendUser(raw: unknown): BackendUser | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.id) || !isNonEmptyString(raw.email)) {
    return null;
  }
  if (typeof raw.role !== 'string' || !VALID_ROLES.has(raw.role as UserRole)) {
    return null;
  }
  return {
    id: raw.id,
    email: normalizeEmail(raw.email),
    role: raw.role as UserRole,
  };
}

function parseBackendSession(raw: unknown): BackendSessionPayload | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.token)) {
    return null;
  }
  const user = parseBackendUser(raw.user);
  if (!user) {
    return null;
  }
  return { token: raw.token, user };
}

function parseSignUpPayload(raw: unknown): BackendSignUpPayload | null {
  if (!isRecord(raw) || raw.status !== 'pending-verification' || !isNonEmptyString(raw.email)) {
    return null;
  }
  if (typeof raw.role !== 'string' || !VALID_SIGNUP_ROLES.has(raw.role as SignUpRole)) {
    return null;
  }
  if (
    typeof raw.expiresInSeconds !== 'number' ||
    !Number.isFinite(raw.expiresInSeconds) ||
    raw.expiresInSeconds <= 0
  ) {
    return null;
  }
  if (
    typeof raw.resendAfterSeconds !== 'number' ||
    !Number.isFinite(raw.resendAfterSeconds) ||
    raw.resendAfterSeconds < 0
  ) {
    return null;
  }
  return {
    status: 'pending-verification',
    email: normalizeEmail(raw.email),
    role: raw.role as SignUpRole,
    expiresInSeconds: raw.expiresInSeconds,
    resendAfterSeconds: raw.resendAfterSeconds,
  };
}

function parseCodeDispatchPayload(raw: unknown): BackendCodeDispatchPayload | null {
  if (!isRecord(raw) || !isNonEmptyString(raw.email)) {
    return null;
  }
  if (
    typeof raw.expiresInSeconds !== 'number' ||
    !Number.isFinite(raw.expiresInSeconds) ||
    raw.expiresInSeconds <= 0
  ) {
    return null;
  }
  if (
    typeof raw.resendAfterSeconds !== 'number' ||
    !Number.isFinite(raw.resendAfterSeconds) ||
    raw.resendAfterSeconds < 0
  ) {
    return null;
  }
  return {
    email: normalizeEmail(raw.email),
    expiresInSeconds: raw.expiresInSeconds,
    resendAfterSeconds: raw.resendAfterSeconds,
  };
}

function mapTransportError(failure: HttpFailure): AuthTransportError {
  if (failure.kind === 'network-error' || failure.kind === 'timeout') {
    return 'network-error';
  }
  return 'server-error';
}

function mapCodeVerifyFailure(
  failure: HttpFailure,
): { ok: false; error: 'too-many-attempts'; retryAfterSeconds?: number } | { ok: false; error: Exclude<CodeVerifyError, 'too-many-attempts'> } {
  if (failure.kind !== 'api-error') {
    return { ok: false, error: mapTransportError(failure) };
  }
  switch (failure.error) {
    case 'invalid-code':
    case 'code-expired':
    case 'code-blocked':
    case 'invalid-input':
      return { ok: false, error: failure.error };
    case 'too-many-attempts':
      return {
        ok: false,
        error: 'too-many-attempts',
        ...(failure.retryAfterSeconds !== undefined ? { retryAfterSeconds: failure.retryAfterSeconds } : {}),
      };
    default:
      return { ok: false, error: 'server-error' };
  }
}

function mapCodeDispatchResult(result: HttpResult<unknown>): CodeDispatchResult {
  if (result.ok) {
    const payload = parseCodeDispatchPayload(result.data);
    if (!payload) {
      return { ok: false, error: 'server-error' };
    }
    return { ok: true, ...payload };
  }
  if (result.kind !== 'api-error') {
    return { ok: false, error: mapTransportError(result) };
  }
  if (result.error === 'invalid-input') {
    return { ok: false, error: 'invalid-input' };
  }
  if (result.error === 'resend-cooldown') {
    return {
      ok: false,
      error: 'resend-cooldown',
      retryAfterSeconds: result.retryAfterSeconds ?? 0,
    };
  }
  return { ok: false, error: 'server-error' };
}

async function defaultLoadProfile(userId: string): Promise<AuthHttpProfile | null> {
  const raw = await loadStoredValue(profileStorageKey(userId));
  return parseStoredProfile(raw);
}

async function defaultSaveProfile(userId: string, profile: AuthHttpProfile): Promise<void> {
  await saveStoredValue(profileStorageKey(userId), JSON.stringify(profile));
}

/**
 * HTTP implementation of `AuthService` backed by the shared `HttpClient`.
 * Omits `signInDemo` so `"KONTA DEMO"` stays disabled on backend builds.
 */
export function createAuthHttp(client: HttpClient, options: AuthHttpOptions = {}): AuthService {
  const getPendingVerification = options.getPendingVerification ?? defaultGetPendingVerification;
  const loadProfile = options.loadProfile ?? defaultLoadProfile;
  const saveProfile = options.saveProfile ?? defaultSaveProfile;
  const loadCurrentSession = options.loadCurrentSession ?? loadSession;

  const knownUsersById = new Map<string, AuthUser>();
  const derivedNameUserIds = new Set<string>();
  const profilesById = new Map<string, AuthHttpProfile>();

  async function readProfile(userId: string): Promise<AuthHttpProfile | null> {
    const inMemory = profilesById.get(userId);
    if (inMemory) {
      return copyProfile(inMemory);
    }
    try {
      const stored = await loadProfile(userId);
      const latestInMemory = profilesById.get(userId);
      if (latestInMemory) {
        return copyProfile(latestInMemory);
      }
      if (!stored) {
        return null;
      }
      const copy = copyProfile(stored);
      profilesById.set(userId, copy);
      return copyProfile(copy);
    } catch {
      return null;
    }
  }

  async function writeProfile(userId: string, profile: AuthHttpProfile): Promise<void> {
    const copy = copyProfile(profile);
    profilesById.set(userId, copy);
    try {
      await saveProfile(userId, copyProfile(copy));
    } catch {
      // In-memory profile stays intact even if device storage fails.
    }
  }

  async function hydrateBackendUser(
    backendUser: BackendUser,
    pending: PendingVerificationEntry | null,
    persistIfPending: boolean,
  ): Promise<AuthUser> {
    const cached = await readProfile(backendUser.id);
    const studentLike = isStudentLikeRole(backendUser.role);
    const explicitName = pending?.name?.trim() || cached?.name?.trim();
    const name = explicitName || deriveNameFromEmail(backendUser.email);
    if (explicitName) {
      derivedNameUserIds.delete(backendUser.id);
    } else {
      derivedNameUserIds.add(backendUser.id);
    }
    const field = studentLike
      ? pending?.field !== undefined
        ? pending.field
        : (cached?.field ?? null)
      : null;
    const groups = studentLike && cached?.groups ? { ...cached.groups } : null;
    const hydrated: AuthUser = {
      id: backendUser.id,
      role: backendUser.role,
      name,
      email: backendUser.email,
      field,
      groups,
    };
    knownUsersById.set(backendUser.id, copyUser(hydrated));
    if (persistIfPending && pending) {
      await writeProfile(backendUser.id, { name, field, groups });
    }
    return copyUser(hydrated);
  }

  async function safeRequest<T>(run: () => Promise<HttpResult<T>>): Promise<HttpResult<T>> {
    try {
      return await run();
    } catch {
      return { ok: false, kind: 'network-error', message: 'Unexpected client failure' };
    }
  }

  return {
    async signIn(email, password): Promise<SignInResult> {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail || !password) {
        return { ok: false, error: 'invalid-input' };
      }
      const pending = getPendingVerification(normalizedEmail);
      const result = await safeRequest(() =>
        client.post('/auth/sign-in', {
          body: { email: normalizedEmail, password },
        }),
      );
      if (!result.ok) {
        if (result.kind !== 'api-error') {
          return { ok: false, error: mapTransportError(result) };
        }
        switch (result.error) {
          case 'invalid-credentials':
          case 'unverified':
          case 'invalid-input':
            return { ok: false, error: result.error };
          case 'too-many-attempts':
            return {
              ok: false,
              error: 'too-many-attempts',
              ...(result.retryAfterSeconds !== undefined ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
            };
          default:
            return { ok: false, error: 'server-error' };
        }
      }
      const session = parseBackendSession(result.data);
      if (!session) {
        return { ok: false, error: 'server-error' };
      }
      const user = await hydrateBackendUser(
        session.user,
        session.user.email === normalizedEmail ? pending : null,
        false,
      );
      return { ok: true, session: { token: session.token, user } };
    },

    async signUp(input): Promise<SignUpResult> {
      const normalizedEmail = normalizeEmail(input.email);
      if (!normalizedEmail || !input.password) {
        return { ok: false, error: 'invalid-input' };
      }
      const result = await safeRequest(() =>
        client.post('/auth/sign-up', {
          body: { email: normalizedEmail, password: input.password },
        }),
      );
      if (result.ok) {
        const payload = parseSignUpPayload(result.data);
        if (!payload) {
          return { ok: false, error: 'server-error' };
        }
        return { ok: true, ...payload };
      }
      if (result.kind !== 'api-error') {
        return { ok: false, error: mapTransportError(result) };
      }
      switch (result.error) {
        case 'unsupported-domain':
        case 'email-taken':
        case 'invalid-input':
          return { ok: false, error: result.error };
        case 'resend-cooldown':
          return {
            ok: false,
            error: 'resend-cooldown',
            retryAfterSeconds: result.retryAfterSeconds ?? 0,
          };
        default:
          return { ok: false, error: 'server-error' };
      }
    },

    async verifyEmail({ email, code, password }): Promise<VerifyEmailResult> {
      const normalizedEmail = normalizeEmail(email);
      const normalizedCode = normalizeVerificationCode(code);
      if (!normalizedEmail || !normalizedCode || !password) {
        return { ok: false, error: 'invalid-input' };
      }
      const pending = getPendingVerification(normalizedEmail);
      const result = await safeRequest(() =>
        client.post('/auth/verify-email', {
          body: { email: normalizedEmail, code: normalizedCode, password },
        }),
      );
      if (!result.ok) {
        return mapCodeVerifyFailure(result);
      }
      const session = parseBackendSession(result.data);
      if (!session) {
        return { ok: false, error: 'server-error' };
      }
      const user = await hydrateBackendUser(
        session.user,
        session.user.email === normalizedEmail ? pending : null,
        true,
      );
      return { ok: true, session: { token: session.token, user } };
    },

    async resendCode({ email, purpose }): Promise<CodeDispatchResult> {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail || (purpose !== 'email-verify' && purpose !== 'password-reset')) {
        return { ok: false, error: 'invalid-input' };
      }
      const result = await safeRequest(() =>
        client.post('/auth/resend-code', {
          body: { email: normalizedEmail, purpose },
        }),
      );
      return mapCodeDispatchResult(result);
    },

    async signOut(token): Promise<SignOutResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const result = await safeRequest(() => client.post('/auth/sign-out', { token }));
      if (result.ok) {
        return { ok: true };
      }
      if (result.kind === 'api-error' && (result.error === 'unauthorized' || result.status === 401)) {
        return { ok: false, error: 'unauthorized' };
      }
      if (result.kind === 'api-error') {
        return { ok: false, error: 'server-error' };
      }
      return { ok: false, error: mapTransportError(result) };
    },

    async getCurrentUser(token): Promise<CurrentUserResult> {
      if (!token.trim()) {
        return { ok: false, error: 'unauthorized' };
      }
      const result = await safeRequest(() => client.get('/auth/me', { token }));
      if (!result.ok) {
        if (result.kind === 'api-error' && (result.error === 'unauthorized' || result.status === 401)) {
          return { ok: false, error: 'unauthorized' };
        }
        if (result.kind === 'api-error') {
          return { ok: false, error: 'server-error' };
        }
        return { ok: false, error: mapTransportError(result) };
      }
      const backendUser = parseBackendUser(result.data);
      if (!backendUser) {
        return { ok: false, error: 'server-error' };
      }
      const user = await hydrateBackendUser(backendUser, null, false);
      return { ok: true, user, profileSource: 'minimal' };
    },

    async requestPasswordReset(email): Promise<CodeDispatchResult> {
      const normalizedEmail = normalizeEmail(email);
      if (!normalizedEmail) {
        return { ok: false, error: 'invalid-input' };
      }
      const result = await safeRequest(() =>
        client.post('/auth/password-reset/request', {
          body: { email: normalizedEmail },
        }),
      );
      return mapCodeDispatchResult(result);
    },

    async confirmPasswordReset({ email, code, newPassword }): Promise<ConfirmPasswordResetResult> {
      const normalizedEmail = normalizeEmail(email);
      const normalizedCode = normalizeVerificationCode(code);
      if (!normalizedEmail || !normalizedCode || !newPassword) {
        return { ok: false, error: 'invalid-input' };
      }
      const result = await safeRequest(() =>
        client.post('/auth/password-reset/confirm', {
          body: { email: normalizedEmail, code: normalizedCode, newPassword },
        }),
      );
      if (!result.ok) {
        return mapCodeVerifyFailure(result);
      }
      if (!isRecord(result.data) || result.data.ok !== true) {
        return { ok: false, error: 'server-error' };
      }
      return { ok: true };
    },

    async saveGroupChoice(userId, choice): Promise<AuthUser> {
      let sessionUser: AuthUser | undefined;
      try {
        const activeSession = await loadCurrentSession();
        if (activeSession?.user.id === userId) {
          sessionUser = copyUser(activeSession.user);
        }
      } catch {
        sessionUser = undefined;
      }
      const known = knownUsersById.get(userId);
      const hasDerivedName = derivedNameUserIds.has(userId);

      let current: AuthUser | undefined;
      let resolvedSessionName = false;
      if (known && sessionUser) {
        const useSessionName = hasDerivedName && sessionUser.name.trim().length > 0;
        resolvedSessionName = useSessionName;
        current = {
          id: known.id,
          role: known.role,
          email: known.email,
          name: useSessionName ? sessionUser.name : known.name,
          field: known.field ?? sessionUser.field,
          groups: known.groups ? { ...known.groups } : sessionUser.groups ? { ...sessionUser.groups } : null,
        };
      } else {
        current = known ?? sessionUser;
      }
      if (!current) {
        throw new Error(`Unknown user ${userId}`);
      }
      if (resolvedSessionName || !hasDerivedName) {
        derivedNameUserIds.delete(userId);
      }
      const nextGroups: GroupChoice = { ...choice };
      const updated: AuthUser = {
        ...current,
        field: nextGroups.field,
        groups: nextGroups,
      };
      knownUsersById.set(userId, copyUser(updated));
      await writeProfile(userId, {
        name: updated.name,
        field: updated.field,
        groups: nextGroups,
      });
      return copyUser(updated);
    },
  };
}

/** Shared HTTP auth service configured from `EXPO_PUBLIC_API_URL`. */
export const authService: AuthService = createAuthHttp(createHttpClient());
