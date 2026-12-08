import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { createStoredPlanRecord } from '@/data/import-file';
import type { StructuredPlan } from '@/data/plan-parser';
import type { AuthSession, AuthUser, CurrentUserResult, SignOutResult, UserRole } from '@/services/auth-types';
import { planStorageService } from '@/services/plan-storage';
import { routeAccessFor, redirectTargetFor } from '@/state/home-route';
import {
  areAuthUsersEqual,
  connectivityPhaseFor,
  createSessionLifecycle,
  isUnauthorizedError,
  mergeRefreshedUser,
  type SessionLifecycleDeps,
  type SessionSnapshot,
  shouldValidateSession,
} from '@/state/session-lifecycle';

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'u-1',
    role: 'student',
    name: 'Anna Kowalska',
    email: 'anna.k@student.pk.edu.pl',
    field: INITIAL_CHOICE.field,
    groups: INITIAL_CHOICE,
    ...overrides,
  };
}

function makeSession(overrides: Partial<AuthSession> = {}): AuthSession {
  return {
    token: 'tok-1',
    user: makeUser(),
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

const sampleStructuredPlan: StructuredPlan = {
  wydzial: {
    nazwa: 'Wydział Informatyki i Telekomunikacji',
    oferty: [
      {
        id: 'i-st-sem-1',
        etykieta: 'I st. sem. 1',
        stopien: 1,
        semestr: 1,
        kierunek: 'Informatyka',
        specjalnosc: null,
        plan: [
          {
            dzien: 'poniedzialek',
            zajecia: [
              {
                przedmiot: 'Algorytmy i struktury danych',
                prowadzacy: 'Nowak Jan',
                rodzaj: 'W',
                grupa: 'GL1',
                sala: 'A-12',
                sposob: 'stacjonarnie',
                godzina: { od: '08:30', do: '10:00' },
                tydzien: 'co tydz.',
                uwagi: null,
              },
            ],
          },
        ],
      },
    ],
  },
  _meta: {
    sourceFile: 'inf-zima.xlsx',
    parsedAt: '2026-12-01T10:00:00.000Z',
    totalZajecia: 1,
    formatDetected: 'inf',
  },
};

function createHarness(overrides: Partial<SessionLifecycleDeps> = {}) {
  const snapshots: SessionSnapshot[] = [];
  const loadSession = overrides.loadSession ?? jest.fn<() => Promise<AuthSession | null>>(async () => null);
  const saveSession = overrides.saveSession ?? jest.fn<(session: AuthSession) => Promise<void>>(async () => {});
  const clearSession = overrides.clearSession ?? jest.fn<() => Promise<void>>(async () => {});
  const getCurrentUser =
    overrides.getCurrentUser ??
    jest.fn<(token: string) => Promise<CurrentUserResult>>(async () => ({
      ok: true,
      user: makeUser(),
    }));
  const revokeSession = overrides.revokeSession ?? jest.fn<(token: string) => Promise<SignOutResult | void>>(async () => {});
  const signInDemo =
    overrides.signInDemo ??
    jest.fn<(role: UserRole) => Promise<AuthSession>>(async (role) =>
      makeSession({ token: `demo-${role}`, user: makeUser({ id: `demo-${role}`, role }) }),
    );
  const isDemoAvailable = overrides.isDemoAvailable ?? jest.fn<() => boolean>(() => true);

  const lifecycle = createSessionLifecycle({
    loadSession,
    saveSession,
    clearSession,
    getCurrentUser,
    revokeSession,
    signInDemo,
    isDemoAvailable,
    onSnapshot: overrides.onSnapshot ?? ((snapshot) => snapshots.push(snapshot)),
  });

  return {
    lifecycle,
    snapshots,
    loadSession,
    saveSession,
    clearSession,
    getCurrentUser,
    revokeSession,
    signInDemo,
    isDemoAvailable,
  };
}

beforeEach(() => {
  planStorageService.clear();
});

afterEach(() => {
  planStorageService.clear();
});

describe('connectivityPhaseFor and shouldValidateSession', () => {
  test('classifies unresolved, offline, and confirmed online states accurately', () => {
    expect(
      connectivityPhaseFor({ isOffline: false, isConnected: undefined, isInternetReachable: undefined }),
    ).toBe('unknown');
    expect(
      connectivityPhaseFor({ isOffline: true, isConnected: false, isInternetReachable: false }),
    ).toBe('offline');
    expect(
      connectivityPhaseFor({ isOffline: true, isConnected: true, isInternetReachable: false }),
    ).toBe('offline');
    expect(
      connectivityPhaseFor({ isOffline: false, isConnected: true, isInternetReachable: undefined }),
    ).toBe('online');
    expect(
      connectivityPhaseFor({ isOffline: false, isConnected: true, isInternetReachable: true }),
    ).toBe('online');
    expect(
      connectivityPhaseFor({ isOffline: false, isConnected: undefined, isInternetReachable: true }),
    ).toBe('online');
  });

  test('triggers validation only when loaded with a token and either initially online or returning from offline', () => {
    expect(
      shouldValidateSession({
        isLoading: true,
        token: 't1',
        previousPhase: 'offline',
        nextPhase: 'online',
        pendingInitialValidation: true,
      }),
    ).toBe(false);
    expect(
      shouldValidateSession({
        isLoading: false,
        token: null,
        previousPhase: 'offline',
        nextPhase: 'online',
        pendingInitialValidation: true,
      }),
    ).toBe(false);
    expect(
      shouldValidateSession({
        isLoading: false,
        token: 't1',
        previousPhase: 'online',
        nextPhase: 'offline',
        pendingInitialValidation: true,
      }),
    ).toBe(false);
    expect(
      shouldValidateSession({
        isLoading: false,
        token: 't1',
        previousPhase: 'unknown',
        nextPhase: 'unknown',
        pendingInitialValidation: true,
      }),
    ).toBe(false);
    expect(
      shouldValidateSession({
        isLoading: false,
        token: 't1',
        previousPhase: 'unknown',
        nextPhase: 'online',
        pendingInitialValidation: true,
      }),
    ).toBe(true);
    expect(
      shouldValidateSession({
        isLoading: false,
        token: 't1',
        previousPhase: 'online',
        nextPhase: 'online',
        pendingInitialValidation: false,
      }),
    ).toBe(false);
    expect(
      shouldValidateSession({
        isLoading: false,
        token: 't1',
        previousPhase: 'offline',
        nextPhase: 'online',
        pendingInitialValidation: false,
      }),
    ).toBe(true);
  });
});

describe('isUnauthorizedError and areAuthUsersEqual', () => {
  test('detects HTTP 401 and unauthorized error objects without false positives', () => {
    expect(isUnauthorizedError({ status: 401 })).toBe(true);
    expect(isUnauthorizedError({ ok: false, error: 'unauthorized' })).toBe(true);
    expect(isUnauthorizedError({ error: 'unauthorized' })).toBe(true);
    expect(isUnauthorizedError({ status: 500 })).toBe(false);
    expect(isUnauthorizedError(new Error('Network request failed'))).toBe(false);
    expect(isUnauthorizedError(null)).toBe(false);
  });

  test('compares AuthUser fields and groups deeply', () => {
    const first = makeUser();
    const same = makeUser();
    const promoted = makeUser({ role: 'starosta' });
    const otherGroups = makeUser({ groups: { ...INITIAL_CHOICE, lab: 'L2' } });
    const noGroups = makeUser({ groups: null });

    expect(areAuthUsersEqual(first, same)).toBe(true);
    expect(areAuthUsersEqual(first, promoted)).toBe(false);
    expect(areAuthUsersEqual(first, otherGroups)).toBe(false);
    expect(areAuthUsersEqual(first, noGroups)).toBe(false);
    expect(areAuthUsersEqual(null, null)).toBe(true);
    expect(areAuthUsersEqual(first, null)).toBe(false);
  });
});

describe('createSessionLifecycle', () => {
  test('offline startup keeps restored session without flashing login or calling getCurrentUser', async () => {
    const stored = makeSession();
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
    });

    h.lifecycle.setConnectivityPhase('unknown');
    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('offline');
    await flushMicrotasks();

    expect(h.getCurrentUser).not.toHaveBeenCalled();
    expect(h.clearSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: stored,
      isLoading: false,
      sessionExpired: false,
    });
    expect(h.snapshots.every((s) => s.isLoading || s.session?.token === stored.token)).toBe(true);
  });

  test('offline startup when network resolves offline before loadSession finishes still keeps session', async () => {
    const stored = makeSession();
    const load = deferred<AuthSession | null>();
    const h = createHarness({
      loadSession: jest.fn(() => load.promise),
    });

    const startPromise = h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('offline');
    load.resolve(stored);
    await startPromise;
    await flushMicrotasks();

    expect(h.getCurrentUser).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: stored,
      isLoading: false,
      sessionExpired: false,
    });
  });

  test('returning online calls getCurrentUser and updates user on 200 when user changed', async () => {
    const stored = makeSession();
    const promotedUser = makeUser({ role: 'starosta' });
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser: jest.fn<(token: string) => Promise<CurrentUserResult>>(async () => ({
        ok: true,
        user: promotedUser,
      })),
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('offline');
    expect(h.getCurrentUser).not.toHaveBeenCalled();

    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.getCurrentUser).toHaveBeenCalledTimes(1);
    expect(h.getCurrentUser).toHaveBeenCalledWith(stored.token);
    expect(h.saveSession).toHaveBeenCalledWith({ token: stored.token, user: promotedUser });
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: { token: stored.token, user: promotedUser },
      isLoading: false,
      sessionExpired: false,
    });
  });

  test('initial online start checks stored token once and skips redundant save when user is unchanged', async () => {
    const stored = makeSession();
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser: jest.fn<(token: string) => Promise<CurrentUserResult>>(async () => ({
        ok: true,
        user: makeUser(),
      })),
    });

    h.lifecycle.setConnectivityPhase('online');
    await h.lifecycle.start();
    await flushMicrotasks();

    expect(h.getCurrentUser).toHaveBeenCalledTimes(1);
    expect(h.saveSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: stored,
      isLoading: false,
      sessionExpired: false,
    });
  });

  test('401 from getCurrentUser signs out safely, sets sessionExpired, opens auth routes, and keeps stored plan data', async () => {
    const stored = makeSession();
    const planRecord = createStoredPlanRecord({
      originalName: 'inf-zima.xlsx',
      standardizedName: 'INFORMATYKA-ZIMA.xlsx',
      format: 'xlsx',
      sizeBytes: 2048,
      semester: 'Zimowy 2026/27',
      uploader: 'admin@pk.edu.pl',
    });
    planStorageService.savePlan({
      record: planRecord,
      structuredPlan: sampleStructuredPlan,
      activate: true,
    });

    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser: jest.fn<(token: string) => Promise<CurrentUserResult>>(async () => ({
        ok: false,
        error: 'unauthorized',
      })),
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.clearSession).toHaveBeenCalledTimes(1);
    const snapshot = h.lifecycle.getSnapshot();
    expect(snapshot).toEqual({
      session: null,
      isLoading: false,
      sessionExpired: true,
    });
    expect(routeAccessFor(snapshot.session?.user ?? null).auth).toBe(true);
    expect(redirectTargetFor(snapshot.session?.user ?? null)).toBe('/');
    expect(planStorageService.getActivePlan()?.record.id).toBe(planRecord.id);
    expect(planStorageService.getStructuredPlan(planRecord.id)).toEqual(sampleStructuredPlan);
    expect(planStorageService.listPlans()).toHaveLength(1);
  });

  test('handleUnauthorized clears auth session, preserves stored plan, and clears notice once acknowledged', async () => {
    const planRecord = createStoredPlanRecord({
      originalName: 'plan.xlsx',
      standardizedName: 'PLAN.xlsx',
      format: 'xlsx',
      sizeBytes: 1024,
      semester: 'Zimowy 2026/27',
      uploader: 'admin@pk.edu.pl',
    });
    planStorageService.savePlan({
      record: planRecord,
      structuredPlan: sampleStructuredPlan,
      activate: true,
    });

    const h = createHarness();
    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    await h.lifecycle.signInWithSession(makeSession({ token: 'tok-active' }));

    await h.lifecycle.handleUnauthorized('tok-stale');
    expect(h.lifecycle.getSnapshot().session?.token).toBe('tok-active');
    expect(h.clearSession).not.toHaveBeenCalled();

    await h.lifecycle.handleUnauthorized();
    expect(h.clearSession).toHaveBeenCalledTimes(1);
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: null,
      isLoading: false,
      sessionExpired: true,
    });
    expect(planStorageService.getActivePlan()?.record.id).toBe(planRecord.id);

    await h.lifecycle.handleUnauthorized();
    expect(h.clearSession).toHaveBeenCalledTimes(1);

    h.lifecycle.clearSessionExpired();
    expect(h.lifecycle.getSnapshot().sessionExpired).toBe(false);
  });

  test('typed network-error and server-error from getCurrentUser preserve the session and retry on reconnect', async () => {
    const stored = makeSession();
    const getCurrentUser = jest
      .fn<(token: string) => Promise<CurrentUserResult>>()
      .mockResolvedValueOnce({ ok: false, error: 'network-error' })
      .mockResolvedValueOnce({ ok: false, error: 'server-error' })
      .mockResolvedValueOnce({ ok: true, user: makeUser({ role: 'starosta' }) });
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser,
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.clearSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: stored,
      isLoading: false,
      sessionExpired: false,
    });

    h.lifecycle.setConnectivityPhase('offline');
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.clearSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: stored,
      isLoading: false,
      sessionExpired: false,
    });

    h.lifecycle.setConnectivityPhase('offline');
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(getCurrentUser).toHaveBeenCalledTimes(3);
    expect(h.lifecycle.getSnapshot().session?.user.role).toBe('starosta');
  });

  test('minimal backend getCurrentUser preserves local name, field, and groups while updating role', async () => {
    const stored = makeSession();
    const getCurrentUser = jest
      .fn<(token: string) => Promise<CurrentUserResult>>()
      .mockResolvedValue({
        ok: true,
        profileSource: 'minimal',
        user: {
          id: stored.user.id,
          email: stored.user.email,
          role: 'starosta',
          name: 'Anna K',
          field: null,
          groups: null,
        },
      });
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser,
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    const expectedUser = makeUser({ role: 'starosta' });
    expect(h.saveSession).toHaveBeenCalledTimes(1);
    expect(h.saveSession).toHaveBeenCalledWith({ token: stored.token, user: expectedUser });
    expect(h.lifecycle.getSnapshot().session?.user).toEqual(expectedUser);

    h.lifecycle.setConnectivityPhase('offline');
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.saveSession).toHaveBeenCalledTimes(1);
  });

  test('mergeRefreshedUser keeps local name on empty incoming name and never leaks fields across user ids', () => {
    const current = makeUser();
    expect(
      mergeRefreshedUser(current, {
        ok: true,
        user: { ...current, name: '   ', field: null, groups: null },
      }),
    ).toEqual(current);

    const differentUser: AuthUser = {
      id: 'u-other',
      role: 'lecturer',
      name: 'Dr Nowak',
      email: 'nowak@pk.edu.pl',
      field: null,
      groups: null,
    };
    expect(mergeRefreshedUser(current, { ok: true, user: differentUser })).toEqual(differentUser);
  });

  test('network error during getCurrentUser preserves the session and retries on next reconnect', async () => {
    const stored = makeSession();
    const getCurrentUser = jest
      .fn<(token: string) => Promise<CurrentUserResult>>()
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ ok: true, user: makeUser({ role: 'starosta' }) });
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser,
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.clearSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: stored,
      isLoading: false,
      sessionExpired: false,
    });

    h.lifecycle.setConnectivityPhase('offline');
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(getCurrentUser).toHaveBeenCalledTimes(2);
    expect(h.lifecycle.getSnapshot().session?.user.role).toBe('starosta');
  });

  test('401-shaped rejected error from getCurrentUser triggers safe unauthorized sign-out', async () => {
    const stored = makeSession();
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser: jest.fn(async () => {
        throw { status: 401 };
      }),
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(h.clearSession).toHaveBeenCalledTimes(1);
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: null,
      isLoading: false,
      sessionExpired: true,
    });
  });

  test('ignores stale in-flight getCurrentUser responses after a newer reconnect or sign-in', async () => {
    const stored = makeSession({ token: 'tok-1' });
    const firstCheck = deferred<CurrentUserResult>();
    const secondCheck = deferred<CurrentUserResult>();
    const getCurrentUser = jest
      .fn<(token: string) => Promise<CurrentUserResult>>()
      .mockImplementationOnce(() => firstCheck.promise)
      .mockImplementationOnce(() => secondCheck.promise);
    const h = createHarness({
      loadSession: jest.fn(async () => stored),
      getCurrentUser,
    });

    await h.lifecycle.start();
    h.lifecycle.setConnectivityPhase('online');
    h.lifecycle.setConnectivityPhase('offline');
    h.lifecycle.setConnectivityPhase('online');

    firstCheck.resolve({ ok: false, error: 'unauthorized' });
    await flushMicrotasks();
    expect(h.clearSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot().session?.token).toBe('tok-1');

    secondCheck.resolve({ ok: true, user: makeUser({ name: 'Fresh Name' }) });
    await flushMicrotasks();
    expect(h.lifecycle.getSnapshot().session?.user.name).toBe('Fresh Name');

    const thirdCheck = deferred<CurrentUserResult>();
    getCurrentUser.mockImplementationOnce(() => thirdCheck.promise);
    h.lifecycle.setConnectivityPhase('offline');
    h.lifecycle.setConnectivityPhase('online');

    const newerSession = makeSession({ token: 'tok-2', user: makeUser({ id: 'u-2', name: 'New User' }) });
    await h.lifecycle.signInWithSession(newerSession);

    thirdCheck.resolve({ ok: false, error: 'unauthorized' });
    await flushMicrotasks();
    expect(h.clearSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: newerSession,
      isLoading: false,
      sessionExpired: false,
    });
  });

  test('signInWithSession and signInDemo clear sessionExpired and respect demo availability', async () => {
    const h = createHarness();
    await h.lifecycle.start();
    await h.lifecycle.signInWithSession(makeSession({ token: 'tok-1' }));
    await h.lifecycle.handleUnauthorized();
    expect(h.lifecycle.getSnapshot().sessionExpired).toBe(true);

    await h.lifecycle.signInDemo('lecturer');
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: makeSession({ token: 'demo-lecturer', user: makeUser({ id: 'demo-lecturer', role: 'lecturer' }) }),
      isLoading: false,
      sessionExpired: false,
    });

    const unavailable = createHarness({ isDemoAvailable: () => false });
    await unavailable.lifecycle.start();
    await expect(unavailable.lifecycle.signInDemo('student')).rejects.toThrow('Demo sign-in is unavailable');
  });

  test('manual signOut clears auth session without setting sessionExpired and revokes token best-effort', async () => {
    const h = createHarness({
      revokeSession: jest.fn(async () => {
        throw new Error('Offline');
      }),
    });
    await h.lifecycle.start();
    await h.lifecycle.signInWithSession(makeSession({ token: 'tok-manual' }));

    await h.lifecycle.signOut();
    await flushMicrotasks();

    expect(h.clearSession).toHaveBeenCalledTimes(1);
    expect(h.revokeSession).toHaveBeenCalledWith('tok-manual');
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: null,
      isLoading: false,
      sessionExpired: false,
    });
  });

  test('manual signOut emits cleared snapshot and revokes token even when clearSession fails', async () => {
    const h = createHarness({
      clearSession: jest.fn(async () => {
        throw new Error('SecureStore unavailable');
      }),
    });
    await h.lifecycle.start();
    await h.lifecycle.signInWithSession(makeSession({ token: 'tok-manual-fail' }));

    await expect(h.lifecycle.signOut()).resolves.toBeUndefined();
    await flushMicrotasks();

    expect(h.clearSession).toHaveBeenCalledTimes(1);
    expect(h.revokeSession).toHaveBeenCalledWith('tok-manual-fail');
    expect(h.lifecycle.getSnapshot()).toEqual({
      session: null,
      isLoading: false,
      sessionExpired: false,
    });
    expect(h.snapshots[h.snapshots.length - 1]).toEqual({
      session: null,
      isLoading: false,
      sessionExpired: false,
    });
  });

  test('dispose ignores pending async completions after unmount', async () => {
    const load = deferred<AuthSession | null>();
    const h = createHarness({
      loadSession: jest.fn(() => load.promise),
    });

    const startPromise = h.lifecycle.start();
    h.lifecycle.dispose();
    load.resolve(makeSession());
    await startPromise;
    await flushMicrotasks();

    expect(h.snapshots).toEqual([]);
  });

  test('updateUser ignores stale updates targeting a different user id after account switch', async () => {
    const saveSession = jest.fn<(session: AuthSession) => Promise<void>>(async () => {});
    const h = createHarness({ saveSession });
    await h.lifecycle.start();
    const userA = makeUser({ id: 'u-a', name: 'Student A', groups: null });
    const userB = makeUser({ id: 'u-b', name: 'Student B', email: 'b@student.pk.edu.pl', groups: null });

    await h.lifecycle.signInWithSession(makeSession({ token: 'tok-a', user: userA }));
    await h.lifecycle.signOut();
    await h.lifecycle.signInWithSession(makeSession({ token: 'tok-b', user: userB }));
    saveSession.mockClear();

    await h.lifecycle.updateUser({ ...userA, groups: INITIAL_CHOICE });

    expect(saveSession).not.toHaveBeenCalled();
    expect(h.lifecycle.getSnapshot().session).toEqual({ token: 'tok-b', user: userB });
  });
});
