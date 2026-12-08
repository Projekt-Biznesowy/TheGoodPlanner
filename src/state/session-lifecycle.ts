import { copyGroupChoice, samePlanGroups } from '@/data/groups';
import type { NetworkStatus } from '@/hooks/use-network-status';
import type { AuthSession, AuthUser, CurrentUserResult, SignOutResult, UserRole } from '@/services/auth-types';

export type ConnectivityPhase = 'unknown' | 'offline' | 'online';

export interface SessionSnapshot {
  session: AuthSession | null;
  isLoading: boolean;
  sessionExpired: boolean;
}

export interface ConnectivityTransitionInput {
  isLoading: boolean;
  token: string | null;
  previousPhase: ConnectivityPhase;
  nextPhase: ConnectivityPhase;
  pendingInitialValidation: boolean;
}

export interface SessionLifecycleDeps {
  loadSession: () => Promise<AuthSession | null>;
  saveSession: (session: AuthSession) => Promise<void>;
  clearSession: () => Promise<void>;
  getCurrentUser: (token: string) => Promise<CurrentUserResult>;
  revokeSession: (token: string) => Promise<SignOutResult | void>;
  signInDemo?: (role: UserRole) => Promise<AuthSession>;
  isDemoAvailable: () => boolean;
  onSnapshot: (snapshot: SessionSnapshot) => void;
}

export interface SessionLifecycle {
  start: () => Promise<void>;
  setConnectivityPhase: (nextPhase: ConnectivityPhase) => void;
  signInWithSession: (next: AuthSession) => Promise<void>;
  signInDemo: (role: UserRole) => Promise<void>;
  updateUser: (nextUser: AuthUser) => Promise<void>;
  signOut: () => Promise<void>;
  handleUnauthorized: (expectedToken?: string) => Promise<void>;
  clearSessionExpired: () => void;
  getSnapshot: () => SessionSnapshot;
  dispose: () => void;
}

/** Classifies a normalized `NetworkStatus` into unknown, offline, or confirmed online. */
export function connectivityPhaseFor(status: NetworkStatus): ConnectivityPhase {
  if (status.isOffline) {
    return 'offline';
  }
  if (status.isConnected === true || status.isInternetReachable === true) {
    return 'online';
  }
  return 'unknown';
}

/**
 * Determines whether the active session should be verified with `getCurrentUser`:
 * runs once a restored stored session sees an online network, or whenever connectivity
 * transitions from `offline` back to `online`.
 */
export function shouldValidateSession(input: ConnectivityTransitionInput): boolean {
  if (input.isLoading || !input.token || input.nextPhase !== 'online') {
    return false;
  }
  return input.pendingInitialValidation || input.previousPhase === 'offline';
}

/** Returns true when a service result or thrown error represents an HTTP 401 / `unauthorized` state. */
export function isUnauthorizedError(value: unknown): boolean {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  return record.status === 401 || record.error === 'unauthorized';
}

/** Compares two `AuthUser` objects field-by-field to avoid redundant storage writes on 200 revalidation. */
export function areAuthUsersEqual(a: AuthUser | null, b: AuthUser | null): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  if (a.id !== b.id || a.role !== b.role || a.name !== b.name || a.email !== b.email || a.field !== b.field) {
    return false;
  }
  if (a.groups === b.groups) {
    return true;
  }
  if (!a.groups || !b.groups) {
    return false;
  }
  return (
    a.groups.field === b.groups.field &&
    a.groups.deanGroup === b.groups.deanGroup &&
    a.groups.lab === b.groups.lab &&
    a.groups.exercise === b.groups.exercise &&
    samePlanGroups(a.groups, b.groups)
  );
}

/**
 * Preserves locally known `name`, `field`, and `groups` when `/auth/me` returns a minimal backend
 * user (`{ id, email, role }`) until dedicated profile/group endpoints exist.
 */
export function mergeRefreshedUser(
  current: AuthUser | null,
  result: Extract<CurrentUserResult, { ok: true }>,
): AuthUser {
  const incoming = result.user;
  if (!current || current.id !== incoming.id) {
    return incoming;
  }
  const isMinimal = result.profileSource === 'minimal';
  const preserveLocalName = (isMinimal || !incoming.name.trim()) && current.name.trim().length > 0;
  return {
    id: incoming.id,
    role: incoming.role,
    email: incoming.email,
    name: preserveLocalName ? current.name : incoming.name,
    field: incoming.field ?? current.field,
    groups: incoming.groups
      ? copyGroupChoice(incoming.groups)
      : current.groups
        ? copyGroupChoice(current.groups)
        : null,
  };
}

/**
 * Pure coordinator for session restoration, online `getCurrentUser` revalidation,
 * stale-response rejection, and safe 401 sign-out that preserves non-auth device storage.
 */
export function createSessionLifecycle(deps: SessionLifecycleDeps): SessionLifecycle {
  let session: AuthSession | null = null;
  let isLoading = true;
  let sessionExpired = false;
  let pendingInitialValidation = false;
  let connectivityPhase: ConnectivityPhase = 'unknown';
  let generation = 0;
  let validationSeq = 0;
  let disposed = false;

  const getSnapshot = (): SessionSnapshot => ({
    session,
    isLoading,
    sessionExpired,
  });

  const emit = () => {
    if (!disposed) {
      deps.onSnapshot(getSnapshot());
    }
  };

  const expireSession = async (
    expectedToken?: string,
    expectedGeneration?: number,
    expectedValidationSeq?: number,
  ): Promise<void> => {
    if (disposed || !session) {
      return;
    }
    if (expectedToken !== undefined && session.token !== expectedToken) {
      return;
    }
    if (expectedGeneration !== undefined && generation !== expectedGeneration) {
      return;
    }
    if (expectedValidationSeq !== undefined && validationSeq !== expectedValidationSeq) {
      return;
    }

    const nextGen = ++generation;
    pendingInitialValidation = false;
    session = null;
    try {
      await deps.clearSession();
    } catch {
      // Clear in-memory auth state even if secure storage throws during sign-out.
    }
    if (disposed || generation !== nextGen) {
      return;
    }
    sessionExpired = true;
    emit();
  };

  const validateCurrentSession = async (): Promise<void> => {
    const current = session;
    if (disposed || !current) {
      return;
    }
    pendingInitialValidation = false;
    const token = current.token;
    const requestGeneration = generation;
    const requestSeq = ++validationSeq;

    const isCurrent = () =>
      !disposed &&
      generation === requestGeneration &&
      validationSeq === requestSeq &&
      session?.token === token;

    try {
      const result = await deps.getCurrentUser(token);
      if (!isCurrent()) {
        return;
      }
      if (!result.ok) {
        if (result.error === 'unauthorized') {
          await expireSession(token, requestGeneration, requestSeq);
        }
        return;
      }
      const mergedUser = mergeRefreshedUser(session?.user ?? null, result);
      if (!areAuthUsersEqual(session?.user ?? null, mergedUser)) {
        const nextSession: AuthSession = { token, user: mergedUser };
        await deps.saveSession(nextSession);
        if (!isCurrent()) {
          return;
        }
        session = nextSession;
        emit();
      }
    } catch (error) {
      if (!isCurrent()) {
        return;
      }
      if (isUnauthorizedError(error)) {
        await expireSession(token, requestGeneration, requestSeq);
      }
      // Network or transient failures keep the restored session intact for offline use.
    }
  };

  return {
    async start() {
      let stored: AuthSession | null = null;
      try {
        stored = await deps.loadSession();
      } catch {
        stored = null;
      }
      if (disposed) {
        return;
      }
      if (generation === 0) {
        session = stored;
        pendingInitialValidation = stored !== null;
      }
      isLoading = false;
      emit();

      if (
        shouldValidateSession({
          isLoading,
          token: session?.token ?? null,
          previousPhase: connectivityPhase,
          nextPhase: connectivityPhase,
          pendingInitialValidation,
        })
      ) {
        void validateCurrentSession();
      }
    },

    setConnectivityPhase(nextPhase: ConnectivityPhase) {
      const previousPhase = connectivityPhase;
      connectivityPhase = nextPhase;
      if (
        shouldValidateSession({
          isLoading,
          token: session?.token ?? null,
          previousPhase,
          nextPhase,
          pendingInitialValidation,
        })
      ) {
        void validateCurrentSession();
      }
    },

    async signInWithSession(next: AuthSession) {
      const nextGen = ++generation;
      pendingInitialValidation = false;
      await deps.saveSession(next);
      if (disposed || generation !== nextGen) {
        return;
      }
      session = next;
      sessionExpired = false;
      emit();
    },

    async signInDemo(role: UserRole) {
      if (!deps.isDemoAvailable() || !deps.signInDemo) {
        throw new Error('Demo sign-in is unavailable');
      }
      const nextGen = ++generation;
      pendingInitialValidation = false;
      const next = await deps.signInDemo(role);
      if (disposed || generation !== nextGen) {
        return;
      }
      await deps.saveSession(next);
      if (disposed || generation !== nextGen) {
        return;
      }
      session = next;
      sessionExpired = false;
      emit();
    },

    async updateUser(nextUser: AuthUser) {
      const current = session;
      if (disposed || !current || current.user.id !== nextUser.id) {
        return;
      }
      const nextGen = ++generation;
      const next: AuthSession = { token: current.token, user: nextUser };
      await deps.saveSession(next);
      if (disposed || generation !== nextGen) {
        return;
      }
      session = next;
      emit();
    },

    async signOut() {
      const currentToken = session?.token;
      const nextGen = ++generation;
      pendingInitialValidation = false;
      session = null;
      sessionExpired = false;
      try {
        await deps.clearSession();
      } catch {
        // Clear in-memory auth state even if secure storage throws during sign-out.
      }
      if (!disposed && generation === nextGen) {
        emit();
      }
      if (currentToken) {
        // Best-effort backend revocation; offline sign-out always succeeds locally.
        void deps.revokeSession(currentToken).catch(() => {});
      }
    },

    async handleUnauthorized(expectedToken?: string) {
      await expireSession(expectedToken);
    },

    clearSessionExpired() {
      if (disposed || !sessionExpired) {
        return;
      }
      sessionExpired = false;
      emit();
    },

    getSnapshot,

    dispose() {
      disposed = true;
    },
  };
}
