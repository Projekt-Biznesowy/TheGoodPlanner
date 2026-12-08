import { describe, expect, jest, test } from '@jest/globals';

import { dayContent } from '@/data/day-plan';
import { buildFieldPlan } from '@/data/field-plan';
import { INITIAL_CHOICE } from '@/data/groups';
import { buildPlanIcs } from '@/data/ics-export';
import {
  applyPersonalizationOverlay,
  derivePlanRepositoryState,
  hiddenIdsForDay,
  mapMyPlanResponse,
  mapOccurrencesToWeekDays,
} from '@/data/plan-mapper';
import { semesterMondays } from '@/data/semester';
import type { FieldClass } from '@/services/field-plan-types';
import {
  type CachedLecturerPlanEnvelope,
  type CachedPlanEnvelope,
  type CachedStudentPlanEnvelope,
  PLAN_CACHE_SCHEMA_VERSION,
  type PlanCacheUserOrKey,
  type SaveCachedPlanInput,
} from '@/services/plan-cache-parse';
import type {
  GetLecturerPlanOptions,
  GetLecturerPlanResult,
  GetMyPlanOptions,
  GetMyPlanResult,
  LecturerPlanResponse,
  MyPlanResponse,
  PlanService,
  PlanVersionOptions,
  PlanVersionResult,
} from '@/services/plan-types';
import {
  applyMockPlanOverrides,
  createPlanRepositoryLifecycle,
  type PlanRepositoryLifecycleDeps,
  type PlanRepositorySession,
  type PlanRepositorySnapshot,
  resolveGroupsLabel,
} from '@/state/plan-repository-lifecycle';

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

function makeStudentSession(overrides: Partial<PlanRepositorySession['user']> = {}, token = 'tok-1'): PlanRepositorySession {
  return {
    token,
    user: {
      id: 'u-1',
      role: 'student',
      email: 'anna.k@student.pk.edu.pl',
      groups: INITIAL_CHOICE,
      ...overrides,
    },
  };
}

function makeLecturerSession(token = 'tok-lect'): PlanRepositorySession {
  return {
    token,
    user: {
      id: 'u-lect',
      role: 'lecturer',
      email: 'anna.nowak@pk.edu.pl',
      groups: null,
    },
  };
}

function makeMyPlanResponse(overrides: Partial<MyPlanResponse> = {}): MyPlanResponse {
  return {
    planVersion: 1,
    planHash: 'sha256:v1',
    savedAt: '2026-12-07T08:00:00.000Z',
    cohort: {
      id: 'cohort-1',
      facultyCode: 'WIiM',
      fieldName: 'Informatyka',
      degree: 'FIRST',
      studyMode: 'FULL_TIME',
      academicYear: '2026/2027',
      semester: 3,
      specialization: null,
    },
    groups: {
      deanGroup: 'GL1',
      labGroup: 'L3',
      exerciseGroup: 'C2',
      languageGroup: null,
    },
    semester: {
      startDate: '2026-10-01',
      endDate: '2027-01-31',
      weekAStart: '2026-11-09',
      daysOff: [],
    },
    occurrences: [
      {
        id: 'occ-1',
        seriesId: 'series-1',
        date: '2026-11-09',
        weekday: 1,
        startTime: '08:30',
        endTime: '10:00',
        kind: 'LECTURE',
        subjectName: 'Systemy operacyjne',
        subjectCode: 'SO',
        roomCode: 'A-1',
        lecturerName: 'dr hab. Marek Wójcik',
        deliveryMode: 'IN_PERSON',
        recurrence: 'WEEKLY',
        status: 'SCHEDULED',
        teamsLink: null,
        groupLabel: 'GL1',
        changeNotice: null,
      },
      {
        id: 'occ-2',
        seriesId: 'series-2',
        date: '2026-11-09',
        weekday: 1,
        startTime: '10:15',
        endTime: '11:45',
        kind: 'LAB',
        subjectName: 'Bazy danych',
        subjectCode: 'BD',
        roomCode: '2.14',
        lecturerName: 'dr Anna Nowak',
        deliveryMode: 'IN_PERSON',
        recurrence: 'WEEKLY',
        status: 'SCHEDULED',
        teamsLink: null,
        groupLabel: 'GL1 · L3',
        changeNotice: null,
      },
    ],
    personalization: {
      addedSeriesIds: [],
      hiddenSeriesIds: [],
    },
    ...overrides,
  };
}

function makeLecturerPlanResponse(overrides: Partial<LecturerPlanResponse> = {}): LecturerPlanResponse {
  return {
    lecturerId: 'lect-1',
    displayName: 'dr Anna Nowak',
    planVersion: 2,
    planHash: 'sha256:lect-v2',
    updatedAt: '2026-12-07T09:00:00.000Z',
    occurrences: [
      {
        id: 'lect-occ-1',
        seriesId: 'series-2',
        date: '2026-11-09',
        weekday: 1,
        startTime: '10:15',
        endTime: '11:45',
        kind: 'LAB',
        subjectName: 'Bazy danych',
        subjectCode: 'BD',
        roomCode: '2.14',
        lecturerName: 'dr Anna Nowak',
        deliveryMode: 'IN_PERSON',
        recurrence: 'WEEKLY',
        status: 'SCHEDULED',
        teamsLink: null,
        groupLabel: 'GL1 · L3',
        changeNotice: null,
      },
    ],
    ...overrides,
  };
}

function makeStudentEnvelope(
  userKey = 'u-1|anna.k@student.pk.edu.pl',
  overrides: Partial<CachedStudentPlanEnvelope> = {},
): CachedStudentPlanEnvelope {
  const plan = overrides.plan ?? makeMyPlanResponse();
  return {
    schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
    userKey,
    role: 'student',
    planVersion: plan.planVersion,
    planHash: plan.planHash,
    savedAt: plan.savedAt,
    lastSyncedAt: '2026-12-07T08:05:00.000Z',
    plan,
    ...overrides,
  };
}

function makeLecturerEnvelope(
  userKey = 'u-lect|anna.nowak@pk.edu.pl',
  overrides: Partial<CachedLecturerPlanEnvelope> = {},
): CachedLecturerPlanEnvelope {
  const plan = overrides.plan ?? makeLecturerPlanResponse();
  return {
    schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
    userKey,
    role: 'lecturer',
    planVersion: plan.planVersion,
    planHash: plan.planHash,
    savedAt: plan.updatedAt,
    lastSyncedAt: '2026-12-07T09:05:00.000Z',
    plan,
    ...overrides,
  };
}

function createHarness(options: {
  initialCache?: Record<string, CachedPlanEnvelope>;
  nowIso?: string;
  getMyPlan?: (token: string, opts?: GetMyPlanOptions) => Promise<GetMyPlanResult>;
  getLecturerPlan?: (token: string, opts?: GetLecturerPlanOptions) => Promise<GetLecturerPlanResult>;
  getPlanVersion?: (token: string, opts?: PlanVersionOptions) => Promise<PlanVersionResult>;
  loadCachedPlan?: PlanRepositoryLifecycleDeps['loadCachedPlan'];
  saveCachedPlan?: PlanRepositoryLifecycleDeps['saveCachedPlan'];
  clearCachedPlan?: PlanRepositoryLifecycleDeps['clearCachedPlan'];
} = {}) {
  const cacheStore = new Map<string, CachedPlanEnvelope>(Object.entries(options.initialCache ?? {}));
  let currentNow = new Date(options.nowIso ?? '2026-12-07T10:00:00.000Z');
  const snapshots: PlanRepositorySnapshot[] = [];

  const loadCachedPlan =
    options.loadCachedPlan ??
    jest.fn(async (userOrKey: PlanCacheUserOrKey) => {
      const key = typeof userOrKey === 'string' ? userOrKey : `${userOrKey.id}|${userOrKey.email}`;
      return cacheStore.get(key) ?? null;
    });

  const saveCachedPlan =
    options.saveCachedPlan ??
    jest.fn(async (input: SaveCachedPlanInput) => {
      cacheStore.set(input.userKey, {
        ...input,
        schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
      } as CachedPlanEnvelope);
    });

  const clearCachedPlan =
    options.clearCachedPlan ??
    jest.fn(async (userOrKey: PlanCacheUserOrKey) => {
      const key = typeof userOrKey === 'string' ? userOrKey : `${userOrKey.id}|${userOrKey.email}`;
      cacheStore.delete(key);
    });

  const getMyPlan =
    options.getMyPlan ??
    jest.fn<PlanService['getMyPlan']>(async () => ({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse(),
      planVersion: 1,
      planHash: 'sha256:v1',
    }));

  const getLecturerPlan =
    options.getLecturerPlan ??
    jest.fn<PlanService['getLecturerPlan']>(async () => ({
      ok: true,
      data: makeLecturerPlanResponse(),
      planVersion: 2,
      planHash: 'sha256:lect-v2',
    }));

  const getPlanVersion =
    options.getPlanVersion ??
    jest.fn<PlanService['getPlanVersion']>(async () => ({
      ok: true,
      data: {
        cohortId: 'cohort-1',
        planVersion: 1,
        planHash: 'sha256:v1',
        updatedAt: '2026-12-07T08:00:00.000Z',
      },
      planVersion: 1,
      planHash: 'sha256:v1',
    }));

  const planService: PlanService = {
    getPlanVersion,
    getMyPlan,
    getLecturerPlan,
  };

  const onUnauthorized = jest.fn(async (_token?: string) => {});

  const lifecycle = createPlanRepositoryLifecycle({
    loadCachedPlan,
    saveCachedPlan,
    clearCachedPlan,
    planService,
    onUnauthorized,
    now: () => currentNow,
    onSnapshot: (snap) => snapshots.push(snap),
  });

  return {
    lifecycle,
    snapshots,
    cacheStore,
    loadCachedPlan,
    saveCachedPlan,
    clearCachedPlan,
    getMyPlan,
    getLecturerPlan,
    onUnauthorized,
    setNow: (iso: string) => {
      currentNow = new Date(iso);
    },
  };
}

describe('createPlanRepositoryLifecycle', () => {
  test('loads cached plan immediately on mount before server responds and replaces cache atomically on new version', async () => {
    const cached = makeStudentEnvelope();
    const pendingFetch = deferred<GetMyPlanResult>();
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      nowIso: '2026-12-07T11:00:00.000Z',
      getMyPlan: jest.fn(() => pendingFetch.promise),
    });

    const sessionPromise = harness.lifecycle.setSession(makeStudentSession());
    await flushMicrotasks();

    const localSnapshot = harness.lifecycle.getSnapshot();
    expect(localSnapshot.isCacheLoaded).toBe(true);
    expect(localSnapshot.envelope?.planVersion).toBe(1);
    expect(localSnapshot.envelope?.lastSyncedAt).toBe('2026-12-07T08:05:00.000Z');
    expect(localSnapshot.sync).toBe('loading');
    expect(harness.getMyPlan).toHaveBeenCalledWith('tok-1', expect.objectContaining({ ifNoneMatch: 'sha256:v1' }));

    const nextPlan = makeMyPlanResponse({
      planVersion: 2,
      planHash: 'sha256:v2',
      savedAt: '2026-12-07T10:55:00.000Z',
    });
    pendingFetch.resolve({
      ok: true,
      status: 'ok',
      data: nextPlan,
      planVersion: 2,
      planHash: 'sha256:v2',
    });
    await sessionPromise;

    const finalSnapshot = harness.lifecycle.getSnapshot();
    expect(finalSnapshot.sync).toBe('ok');
    expect(finalSnapshot.envelope?.planVersion).toBe(2);
    expect(finalSnapshot.envelope?.planHash).toBe('sha256:v2');
    expect(finalSnapshot.envelope?.savedAt).toBe('2026-12-07T10:55:00.000Z');
    expect(finalSnapshot.envelope?.lastSyncedAt).toBe('2026-12-07T11:00:00.000Z');
    expect(harness.cacheStore.get(cached.userKey)?.planVersion).toBe(2);
  });

  test('preserves cached plan and server savedAt on 304 Not Modified while updating lastSyncedAt', async () => {
    const cached = makeStudentEnvelope();
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      nowIso: '2026-12-07T12:30:00.000Z',
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => ({
        ok: true,
        status: 'not-modified',
        planVersion: 1,
        planHash: 'sha256:v1',
      })),
    });

    await harness.lifecycle.setSession(makeStudentSession());

    const snap = harness.lifecycle.getSnapshot();
    expect(snap.sync).toBe('ok');
    expect(snap.envelope?.savedAt).toBe('2026-12-07T08:00:00.000Z');
    expect(snap.envelope?.lastSyncedAt).toBe('2026-12-07T12:30:00.000Z');
    expect(snap.envelope?.plan).toEqual(cached.plan);
    expect(harness.saveCachedPlan).toHaveBeenCalledTimes(1);
    expect(harness.cacheStore.get(cached.userKey)?.lastSyncedAt).toBe('2026-12-07T12:30:00.000Z');
  });

  test('skips network when starting offline with cache and refreshes automatically on offline to online reconnect', async () => {
    const cached = makeStudentEnvelope();
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      nowIso: '2026-12-07T13:00:00.000Z',
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => ({
        ok: true,
        status: 'not-modified',
        planVersion: 1,
        planHash: 'sha256:v1',
      })),
    });

    harness.lifecycle.setConnectivityPhase('offline');
    await harness.lifecycle.setSession(makeStudentSession());

    expect(harness.getMyPlan).not.toHaveBeenCalled();
    const offlineSnap = harness.lifecycle.getSnapshot();
    expect(offlineSnap.sync).toBe('failed');
    expect(offlineSnap.fromOffline).toBe(true);
    expect(offlineSnap.envelope?.planHash).toBe('sha256:v1');

    const offlineDerived = derivePlanRepositoryState({
      sync: offlineSnap.sync,
      savedAt: offlineSnap.envelope?.savedAt ?? null,
      lastSyncedAt: offlineSnap.envelope?.lastSyncedAt ?? null,
      isOffline: true,
    });
    expect(offlineDerived.viewState).toBe('offline');
    expect(offlineDerived.bannerTimestamp).toBe('2026-12-07T08:05:00.000Z');

    harness.lifecycle.setConnectivityPhase('online');
    await flushMicrotasks();

    expect(harness.getMyPlan).toHaveBeenCalledTimes(1);
    const onlineSnap = harness.lifecycle.getSnapshot();
    expect(onlineSnap.sync).toBe('ok');
    expect(onlineSnap.fromOffline).toBe(false);
    expect(onlineSnap.envelope?.lastSyncedAt).toBe('2026-12-07T13:00:00.000Z');
  });

  test('aborts in-flight request when connection drops offline and keeps cached copy', async () => {
    const cached = makeStudentEnvelope();
    let capturedSignal: AbortSignal | undefined;
    const pendingFetch = deferred<GetMyPlanResult>();
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async (_token, opts) => {
        capturedSignal = opts?.signal;
        return pendingFetch.promise;
      }),
    });

    const sessionPromise = harness.lifecycle.setSession(makeStudentSession());
    await flushMicrotasks();
    expect(capturedSignal?.aborted).toBe(false);

    harness.lifecycle.setConnectivityPhase('offline');
    expect(capturedSignal?.aborted).toBe(true);

    pendingFetch.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 9, planHash: 'sha256:v9' }),
    });
    await sessionPromise;

    const snap = harness.lifecycle.getSnapshot();
    expect(snap.sync).toBe('failed');
    expect(snap.fromOffline).toBe(true);
    expect(snap.envelope?.planVersion).toBe(1);
  });

  test('deduplicates concurrent manual pull-to-refresh calls and clears isRefreshing afterwards', async () => {
    const cached = makeStudentEnvelope();
    const pendingFetch = deferred<GetMyPlanResult>();
    let callCount = 0;
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => {
        callCount++;
        if (callCount === 1) {
          return { ok: true, status: 'not-modified' };
        }
        return pendingFetch.promise;
      }),
    });

    await harness.lifecycle.setSession(makeStudentSession());
    const p1 = harness.lifecycle.refresh({ reason: 'manual' });
    const p2 = harness.lifecycle.refresh({ reason: 'manual' });

    expect(harness.lifecycle.getSnapshot().isRefreshing).toBe(true);
    expect(callCount).toBe(2);

    pendingFetch.resolve({ ok: true, status: 'not-modified' });
    await Promise.all([p1, p2]);

    expect(harness.lifecycle.getSnapshot().isRefreshing).toBe(false);
    expect(harness.lifecycle.getSnapshot().sync).toBe('ok');
  });

  test('keeps cached plan and sets stale state when refresh fails or remote version mismatches while offline', async () => {
    const cached = makeStudentEnvelope();
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => ({ ok: false, error: 'unavailable' })),
    });

    await harness.lifecycle.setSession(makeStudentSession());

    const errorSnap = harness.lifecycle.getSnapshot();
    expect(errorSnap.sync).toBe('failed');
    expect(errorSnap.errorCode).toBe('unavailable');
    expect(errorSnap.envelope?.planHash).toBe('sha256:v1');

    const errorDerived = derivePlanRepositoryState({
      sync: errorSnap.sync,
      savedAt: errorSnap.envelope?.savedAt ?? null,
      lastSyncedAt: errorSnap.envelope?.lastSyncedAt ?? null,
      isOffline: false,
      errorCode: errorSnap.errorCode,
    });
    expect(errorDerived.viewState).toBe('error');
    expect(errorDerived.isStale).toBe(true);
    expect(errorDerived.staleReason).toBe('refresh-failed');

    harness.lifecycle.setConnectivityPhase('offline');
    harness.lifecycle.notifyRemoteVersion({ planVersion: 3, planHash: 'sha256:v3' });

    const mismatchSnap = harness.lifecycle.getSnapshot();
    const mismatchDerived = derivePlanRepositoryState({
      sync: mismatchSnap.sync,
      savedAt: mismatchSnap.envelope?.savedAt ?? null,
      lastSyncedAt: mismatchSnap.envelope?.lastSyncedAt ?? null,
      isOffline: true,
      localPlanVersion: mismatchSnap.envelope?.planVersion ?? null,
      localPlanHash: mismatchSnap.envelope?.planHash ?? null,
      remotePlanVersion: mismatchSnap.remoteVersionRef?.planVersion ?? null,
      remotePlanHash: mismatchSnap.remoteVersionRef?.planHash ?? null,
      errorCode: mismatchSnap.errorCode,
    });
    expect(mismatchDerived.viewState).toBe('offline');
    expect(mismatchDerived.isStale).toBe(true);
    expect(mismatchDerived.staleReason).toBe('version-mismatch');
  });

  test('triggers onUnauthorized on 401 while keeping the cached plan on disk', async () => {
    const cached = makeStudentEnvelope();
    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => ({ ok: false, error: 'unauthorized' })),
    });

    await harness.lifecycle.setSession(makeStudentSession({}, 'expired-token'));

    expect(harness.onUnauthorized).toHaveBeenCalledWith('expired-token');
    expect(harness.clearCachedPlan).not.toHaveBeenCalled();
    expect(harness.cacheStore.has(cached.userKey)).toBe(true);

    await harness.lifecycle.setSession(null);
    expect(harness.lifecycle.getSnapshot().envelope).toBeNull();
    expect(harness.cacheStore.has(cached.userKey)).toBe(true);
  });

  test('tracks 409 groups-not-chosen and forces full refresh without If-None-Match when user picks groups', async () => {
    let attempt = 0;
    const harness = createHarness({
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => {
        attempt++;
        if (attempt === 1) {
          return { ok: false, error: 'groups-not-chosen' };
        }
        return {
          ok: true,
          status: 'ok',
          data: makeMyPlanResponse({ planVersion: 1, planHash: 'sha256:with-groups' }),
          planVersion: 1,
          planHash: 'sha256:with-groups',
        };
      }),
    });

    await harness.lifecycle.setSession(makeStudentSession({ groups: null }));

    const firstSnap = harness.lifecycle.getSnapshot();
    expect(firstSnap.errorCode).toBe('groups-not-chosen');
    expect(
      derivePlanRepositoryState({
        sync: firstSnap.sync,
        savedAt: null,
        isOffline: false,
        errorCode: firstSnap.errorCode,
      }).needsGroupChoice,
    ).toBe(true);

    await harness.lifecycle.setSession(makeStudentSession({ groups: INITIAL_CHOICE }));

    expect(harness.getMyPlan).toHaveBeenLastCalledWith(
      'tok-1',
      expect.not.objectContaining({ ifNoneMatch: expect.anything() }),
    );
    expect(harness.lifecycle.getSnapshot().sync).toBe('ok');
    expect(harness.lifecycle.getSnapshot().envelope?.planHash).toBe('sha256:with-groups');
  });

  test('isolates per-user caches on account switch and ignores stale responses from the previous user', async () => {
    const userACache = makeStudentEnvelope('u-1|anna.k@student.pk.edu.pl');
    const userBCache = makeStudentEnvelope('u-2|jan.k@student.pk.edu.pl', {
      plan: makeMyPlanResponse({ planVersion: 5, planHash: 'sha256:user-b' }),
    });
    const fetchA = deferred<GetMyPlanResult>();
    const harness = createHarness({
      initialCache: {
        [userACache.userKey]: userACache,
        [userBCache.userKey]: userBCache,
      },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async (token) => {
        if (token === 'tok-a') {
          return fetchA.promise;
        }
        return { ok: true, status: 'not-modified' };
      }),
    });

    const loadA = harness.lifecycle.setSession(makeStudentSession({ id: 'u-1', email: 'anna.k@student.pk.edu.pl' }, 'tok-a'));
    await flushMicrotasks();

    await harness.lifecycle.setSession(makeStudentSession({ id: 'u-2', email: 'jan.k@student.pk.edu.pl' }, 'tok-b'));

    fetchA.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 99, planHash: 'sha256:stale-a' }),
    });
    await loadA;

    const snap = harness.lifecycle.getSnapshot();
    expect(snap.userKey).toBe('u-2|jan.k@student.pk.edu.pl');
    expect(snap.envelope?.planVersion).toBe(5);
    expect(harness.cacheStore.get(userACache.userKey)?.planVersion).toBe(1);
    expect(harness.onUnauthorized).not.toHaveBeenCalled();
  });

  test('loads lecturer plan and ignores incompatible student cache under the same user key', async () => {
    const mismatchedCache = makeStudentEnvelope('u-lect|anna.nowak@pk.edu.pl');
    const harness = createHarness({
      initialCache: { [mismatchedCache.userKey]: mismatchedCache },
    });

    await harness.lifecycle.setSession(makeLecturerSession());

    expect(harness.getMyPlan).not.toHaveBeenCalled();
    expect(harness.getLecturerPlan).toHaveBeenCalledWith('tok-lect', expect.any(Object));
    const snap = harness.lifecycle.getSnapshot();
    expect(snap.role).toBe('lecturer');
    expect(snap.envelope?.role).toBe('lecturer');
    expect(snap.envelope?.planVersion).toBe(2);
    expect(harness.cacheStore.get(mismatchedCache.userKey)?.role).toBe('lecturer');
  });

  test('restores cached lecturer plan offline and surfaces 404 lecturer-not-linked without cache', async () => {
    const cachedLecturer = makeLecturerEnvelope();
    const offlineHarness = createHarness({
      initialCache: { [cachedLecturer.userKey]: cachedLecturer },
      getLecturerPlan: jest.fn<PlanService['getLecturerPlan']>(async () => ({
        ok: false,
        error: 'unavailable',
      })),
    });

    offlineHarness.lifecycle.setConnectivityPhase('offline');
    await offlineHarness.lifecycle.setSession(makeLecturerSession());

    expect(offlineHarness.getLecturerPlan).not.toHaveBeenCalled();
    expect(offlineHarness.lifecycle.getSnapshot().envelope?.role).toBe('lecturer');
    expect(offlineHarness.lifecycle.getSnapshot().envelope?.planVersion).toBe(2);

    const notLinkedHarness = createHarness({
      getLecturerPlan: jest.fn<PlanService['getLecturerPlan']>(async () => ({
        ok: false,
        error: 'lecturer-not-linked',
      })),
    });

    await notLinkedHarness.lifecycle.setSession(makeLecturerSession());

    const notLinkedSnap = notLinkedHarness.lifecycle.getSnapshot();
    expect(notLinkedSnap.errorCode).toBe('lecturer-not-linked');
    expect(
      derivePlanRepositoryState({
        sync: notLinkedSnap.sync,
        savedAt: null,
        isOffline: false,
        errorCode: notLinkedSnap.errorCode,
      }).lecturerNotLinked,
    ).toBe(true);
  });

  test('skips cache and network for admin role', async () => {
    const harness = createHarness();

    await harness.lifecycle.setSession({
      token: 'tok-admin',
      user: {
        id: 'u-admin',
        role: 'admin',
        email: 'admin@pk.edu.pl',
        groups: null,
      },
    });

    expect(harness.loadCachedPlan).not.toHaveBeenCalled();
    expect(harness.getMyPlan).not.toHaveBeenCalled();
    expect(harness.getLecturerPlan).not.toHaveBeenCalled();
    expect(harness.lifecycle.getSnapshot().sync).toBe('ok');
    expect(harness.lifecycle.getSnapshot().envelope).toBeNull();
  });

  test('clears only the active user cache and prevents an in-flight refresh from re-saving deleted cache', async () => {
    const userACache = makeStudentEnvelope('u-1|anna.k@student.pk.edu.pl');
    const userBCache = makeStudentEnvelope('u-2|jan.k@student.pk.edu.pl');
    const pendingFetch = deferred<GetMyPlanResult>();
    let fetchCount = 0;

    const harness = createHarness({
      initialCache: {
        [userACache.userKey]: userACache,
        [userBCache.userKey]: userBCache,
      },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => {
        fetchCount++;
        if (fetchCount === 1) {
          return { ok: true, status: 'not-modified' };
        }
        return pendingFetch.promise;
      }),
    });

    await harness.lifecycle.setSession(makeStudentSession());
    const refreshPromise = harness.lifecycle.refresh({ reason: 'manual' });
    await flushMicrotasks();

    await harness.lifecycle.clearCurrentUserCache();

    pendingFetch.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 3, planHash: 'sha256:v3' }),
    });
    await refreshPromise;

    expect(harness.clearCachedPlan).toHaveBeenCalledWith('u-1|anna.k@student.pk.edu.pl');
    expect(harness.cacheStore.has(userACache.userKey)).toBe(false);
    expect(harness.cacheStore.has(userBCache.userKey)).toBe(true);
    expect(harness.lifecycle.getSnapshot().envelope).toBeNull();
  });

  test('keeps functioning from memory when saveCachedPlan throws', async () => {
    const harness = createHarness({
      saveCachedPlan: jest.fn(async () => {
        throw new Error('disk full');
      }),
    });

    await harness.lifecycle.setSession(makeStudentSession());

    const snap = harness.lifecycle.getSnapshot();
    expect(snap.sync).toBe('ok');
    expect(snap.envelope?.planHash).toBe('sha256:v1');
  });

  test('overlays personalization on reloaded plan without mutating official occurrences and applies mock overrides across weeks', () => {
    const mapped = mapMyPlanResponse(makeMyPlanResponse(), { weekMonday: '2026-11-09' });
    const addedClass: FieldClass = {
      id: 'extra-gl2',
      dayId: 'mon-9',
      startTime: '14:00',
      endTime: '15:30',
      kind: 'project',
      title: 'Projekt AI',
      room: 's. 3.01',
      roomCode: '3.01',
      lecturer: 'dr Jan Kowalski',
      groupLabel: 'GL2',
      deanGroups: ['GL2'],
      mine: false,
    };

    const liveWithMock = applyMockPlanOverrides(
      mapped.days,
      {
        notices: [
          {
            classId: 'series-2',
            kind: 'room',
            scope: 'series',
            room: '3.12',
          },
          {
            classId: 'series-1',
            kind: 'extra',
            scope: 'occurrence',
            room: '1.05',
            dayId: 'thu-12',
            startTime: '12:15',
          },
        ],
        teamsUrls: {
          'series-1': 'https://teams.microsoft.com/l/meetup-join/demo',
        },
      },
      { isLiveWeek: true, isFutureWeek: false },
    );

    const overlaid = applyPersonalizationOverlay({
      days: liveWithMock,
      personalization: {
        addedClasses: [addedClass],
        tabs: [],
        hiddenClassIds: ['series-2'],
      },
    });

    expect(mapped.days[0].classes[1].room).toBe('s. 2.14');
    expect(overlaid.unfilteredDays[0].classes.map((item) => item.id)).toEqual(['occ-1', 'occ-2', 'extra-gl2']);
    expect(overlaid.unfilteredDays[0].classes[0].teamsUrl).toBe('https://teams.microsoft.com/l/meetup-join/demo');
    expect(overlaid.unfilteredDays[0].classes[1].room).toBe('s. 3.12');
    expect(overlaid.unfilteredDays[3].classes.some((item) => item.changeKind === 'extra')).toBe(true);
    expect(overlaid.days[0].classes.map((item) => item.id)).toEqual(['occ-1', 'extra-gl2']);

    const futureWeek = applyMockPlanOverrides(
      mapped.days,
      {
        notices: [
          {
            classId: 'series-2',
            kind: 'room',
            scope: 'series',
            room: '3.12',
          },
          {
            classId: 'series-1',
            kind: 'extra',
            scope: 'occurrence',
            room: '1.05',
            dayId: 'thu-12',
            startTime: '12:15',
          },
        ],
        teamsUrls: {
          'series-1': 'https://teams.microsoft.com/l/meetup-join/demo',
        },
      },
      { isLiveWeek: false, isFutureWeek: true },
    );
    expect(futureWeek[0].classes[1].room).toBe('s. 3.12');
    expect(futureWeek[3].classes.some((item) => item.changeKind === 'extra')).toBe(false);
    expect(futureWeek[0].classes[0].teamsUrl).toBe('https://teams.microsoft.com/l/meetup-join/demo');
  });

  test('stops manual pull-to-refresh immediately while offline and overrides in-flight start fetch when forced online', async () => {
    const cached = makeStudentEnvelope();
    const startFetch = deferred<GetMyPlanResult>();
    const manualFetch = deferred<GetMyPlanResult>();
    let callCount = 0;

    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => {
        callCount++;
        return callCount === 1 ? startFetch.promise : manualFetch.promise;
      }),
    });

    const sessionPromise = harness.lifecycle.setSession(makeStudentSession());
    await flushMicrotasks();

    const forcedPromise = harness.lifecycle.refresh({ reason: 'manual', force: true });
    await flushMicrotasks();

    expect(harness.lifecycle.getSnapshot().isRefreshing).toBe(true);
    expect(callCount).toBe(2);

    startFetch.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 99, planHash: 'sha256:stale-start' }),
    });
    manualFetch.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 2, planHash: 'sha256:fresh-manual' }),
      planVersion: 2,
      planHash: 'sha256:fresh-manual',
    });
    await Promise.all([sessionPromise, forcedPromise]);

    expect(harness.lifecycle.getSnapshot().isRefreshing).toBe(false);
    expect(harness.lifecycle.getSnapshot().envelope?.planHash).toBe('sha256:fresh-manual');

    harness.lifecycle.setConnectivityPhase('offline');
    await harness.lifecycle.refresh({ reason: 'manual', force: true });

    const offlineSnap = harness.lifecycle.getSnapshot();
    expect(offlineSnap.isRefreshing).toBe(false);
    expect(offlineSnap.fromOffline).toBe(true);
    expect(offlineSnap.envelope?.planHash).toBe('sha256:fresh-manual');
  });

  test('ignores matching remote version push and keeps retrying flag while retry is pending', async () => {
    const cached = makeStudentEnvelope();
    const retryFetch = deferred<GetMyPlanResult>();
    let attempt = 0;

    const harness = createHarness({
      initialCache: { [cached.userKey]: cached },
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => {
        attempt++;
        if (attempt === 1) {
          return { ok: false, error: 'unavailable' };
        }
        return retryFetch.promise;
      }),
    });

    await harness.lifecycle.setSession(makeStudentSession());
    expect(harness.lifecycle.getSnapshot().sync).toBe('failed');

    harness.lifecycle.notifyRemoteVersion({ planVersion: 1, planHash: 'sha256:v1' });
    expect(attempt).toBe(1);

    const retryPromise = harness.lifecycle.refresh({ reason: 'retry' });
    await flushMicrotasks();

    const retryingSnap = harness.lifecycle.getSnapshot();
    expect(retryingSnap.retrying).toBe(true);
    expect(
      derivePlanRepositoryState({
        sync: retryingSnap.sync,
        savedAt: retryingSnap.envelope?.savedAt ?? null,
        lastSyncedAt: retryingSnap.envelope?.lastSyncedAt ?? null,
        isOffline: false,
        retrying: retryingSnap.retrying,
      }).viewState,
    ).toBe('error');

    retryFetch.resolve({ ok: true, status: 'not-modified', planVersion: 1, planHash: 'sha256:v1' });
    await retryPromise;

    expect(harness.lifecycle.getSnapshot().retrying).toBe(false);
    expect(harness.lifecycle.getSnapshot().sync).toBe('ok');
  });

  test('keeps series-based hidden classes hidden after server reloads new occurrence ids', () => {
    const reloaded = makeMyPlanResponse({
      planVersion: 2,
      planHash: 'sha256:v2',
      occurrences: [
        {
          id: 'new-uuid-week-2-occ-1',
          seriesId: 'series-1',
          date: '2026-11-16',
          weekday: 1,
          startTime: '08:30',
          endTime: '10:00',
          kind: 'LECTURE',
          subjectName: 'Systemy operacyjne',
          subjectCode: 'SO',
          roomCode: 'A-1',
          lecturerName: 'dr hab. Marek Wójcik',
          deliveryMode: 'IN_PERSON',
          recurrence: 'WEEKLY',
          status: 'SCHEDULED',
          teamsLink: null,
          groupLabel: 'GL1',
          changeNotice: null,
        },
      ],
    });
    const mapped = mapMyPlanResponse(reloaded, { weekMonday: '2026-11-16' });
    const overlaid = applyPersonalizationOverlay({
      days: mapped.days,
      personalization: { addedClasses: [], tabs: [], hiddenClassIds: ['series-1'] },
    });

    expect(overlaid.days[0].classes).toEqual([]);
    expect(
      dayContent({
        day: overlaid.unfilteredDays[0],
        tab: 'main',
        hiddenIds: hiddenIdsForDay(overlaid.unfilteredDays[0], overlaid.effectiveHiddenIds),
        calendar: mapped.calendar,
      }),
    ).toEqual({
      kind: 'empty',
      title: 'Wszystkie zajęcia tego dnia ukryte',
      description: 'Ukryte zajęcia przywrócisz przyciskiem „Przywróć”.',
    });
  });

  test('builds field plan from officialDays without marking added classes as mine or dropping hidden official classes', () => {
    const mapped = mapMyPlanResponse(makeMyPlanResponse(), { weekMonday: '2026-11-09' });
    const otherGroupClass: FieldClass = {
      id: 'other-gl2-lab',
      dayId: 'tue',
      startTime: '12:15',
      endTime: '13:45',
      kind: 'lab',
      title: 'Hurtownie danych',
      room: 's. 2.14',
      roomCode: '2.14',
      lecturer: 'dr Anna Nowak',
      groupLabel: 'GL2 · L5',
      deanGroups: ['GL2'],
      mine: false,
    };

    const fieldPlan = buildFieldPlan(mapped.days, [otherGroupClass]);
    const officialItem = fieldPlan.find((item) => item.id === 'occ-2');
    const addedItem = fieldPlan.find((item) => item.id === 'other-gl2-lab');

    expect(officialItem?.mine).toBe(true);
    expect(addedItem?.mine).toBe(false);
  });

  test('exports personalized semester weeks to ICS respecting hidden series, added classes, days off, and Teams links', () => {
    const calendar = {
      startDate: '2026-11-09',
      endDate: '2026-11-22',
      weekAStart: '2026-11-09',
      daysOff: [{ date: '2026-11-11', label: 'Święto Niepodległości' }],
    };
    const response = makeMyPlanResponse({
      semester: calendar,
      occurrences: [
        {
          id: 'w1-occ-1',
          seriesId: 'series-1',
          date: '2026-11-09',
          weekday: 1,
          startTime: '08:30',
          endTime: '10:00',
          kind: 'LECTURE',
          subjectName: 'Systemy operacyjne',
          subjectCode: 'SO',
          roomCode: 'A-1',
          lecturerName: 'dr hab. Marek Wójcik',
          deliveryMode: 'IN_PERSON',
          recurrence: 'WEEKLY',
          status: 'SCHEDULED',
          teamsLink: 'https://teams.microsoft.com/l/meetup-join/so',
          groupLabel: 'GL1',
          changeNotice: null,
        },
        {
          id: 'w1-occ-holiday',
          seriesId: 'series-holiday',
          date: '2026-11-11',
          weekday: 3,
          startTime: '10:15',
          endTime: '11:45',
          kind: 'LAB',
          subjectName: 'Zajęcia w święto',
          subjectCode: 'ZWS',
          roomCode: '2.14',
          lecturerName: 'dr Anna Nowak',
          deliveryMode: 'IN_PERSON',
          recurrence: 'WEEKLY',
          status: 'SCHEDULED',
          teamsLink: null,
          groupLabel: 'GL1 · L3',
          changeNotice: null,
        },
        {
          id: 'w2-occ-1',
          seriesId: 'series-1',
          date: '2026-11-16',
          weekday: 1,
          startTime: '08:30',
          endTime: '10:00',
          kind: 'LECTURE',
          subjectName: 'Systemy operacyjne',
          subjectCode: 'SO',
          roomCode: 'A-1',
          lecturerName: 'dr hab. Marek Wójcik',
          deliveryMode: 'IN_PERSON',
          recurrence: 'WEEKLY',
          status: 'SCHEDULED',
          teamsLink: 'https://teams.microsoft.com/l/meetup-join/so',
          groupLabel: 'GL1',
          changeNotice: null,
        },
        {
          id: 'w2-occ-hidden',
          seriesId: 'series-hidden',
          date: '2026-11-17',
          weekday: 2,
          startTime: '12:15',
          endTime: '13:45',
          kind: 'LAB',
          subjectName: 'Ukryty przedmiot',
          subjectCode: 'UP',
          roomCode: '1.05',
          lecturerName: 'dr Anna Nowak',
          deliveryMode: 'IN_PERSON',
          recurrence: 'WEEKLY',
          status: 'SCHEDULED',
          teamsLink: null,
          groupLabel: 'GL1 · L3',
          changeNotice: null,
        },
      ],
    });
    const uiCalendar = mapMyPlanResponse(response, { weekMonday: '2026-11-09' }).calendar;
    const addedClass: FieldClass = {
      id: 'added-fri',
      dayId: 'fri-13',
      startTime: '14:00',
      endTime: '15:30',
      kind: 'project',
      title: 'Projekt dodatkowy',
      room: 's. 3.01',
      roomCode: '3.01',
      lecturer: 'dr Jan Kowalski',
      groupLabel: 'GL2',
      deanGroups: ['GL2'],
      mine: false,
    };

    const allSemesterDays = semesterMondays(uiCalendar).flatMap((monday) => {
      const mappedDays = mapOccurrencesToWeekDays(response.occurrences, monday);
      return applyPersonalizationOverlay({
        days: mappedDays,
        personalization: {
          addedClasses: [addedClass],
          tabs: [],
          hiddenClassIds: ['series-hidden'],
        },
      }).days;
    });

    const ics = buildPlanIcs({
      week: allSemesterDays,
      base: [],
      calendar: uiCalendar,
      now: new Date('2026-12-07T10:00:00.000Z'),
      kindLabels: {
        lecture: 'WYK',
        exercise: 'ĆW',
        lab: 'LAB',
        project: 'PROJ',
        language: 'LEK',
      },
    });

    const unfolded = ics.replace(/\r\n /g, '');
    expect(unfolded).toContain('DTSTART;TZID=Europe/Warsaw:20261109T083000');
    expect(unfolded).toContain('DTSTART;TZID=Europe/Warsaw:20261116T083000');
    expect(unfolded).toContain('Teams: https://teams.microsoft.com/l/meetup-join/so');
    expect(unfolded).toContain('SUMMARY:Projekt dodatkowy (PROJ)');
    expect(unfolded).not.toContain('Zajęcia w święto');
    expect(unfolded).not.toContain('Ukryty przedmiot');
  });

  test('treats clearCurrentUserCache when signed out as a safe no-op', async () => {
    const harness = createHarness();
    await harness.lifecycle.setSession(null);
    await harness.lifecycle.clearCurrentUserCache();

    expect(harness.clearCachedPlan).not.toHaveBeenCalled();
    expect(harness.lifecycle.getSnapshot().envelope).toBeNull();
  });

  test('transitions to server-error instead of hanging in loading if server returns 304 without cached plan and skipIfNoneMatch is true', async () => {
    let attempt = 0;
    const harness = createHarness({
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async () => {
        attempt++;
        if (attempt === 1) {
          return { ok: false, error: 'groups-not-chosen' };
        }
        return { ok: true, status: 'not-modified' };
      }),
    });

    await harness.lifecycle.setSession(makeStudentSession({ groups: null }));
    await harness.lifecycle.setSession(
      makeStudentSession({
        groups: { ...INITIAL_CHOICE, deanGroup: 'GL2', lab: 'L5' },
      }),
    );

    const snap = harness.lifecycle.getSnapshot();
    expect(snap.sync).toBe('failed');
    expect(snap.errorCode).toBe('server-error');
    expect(snap.isRefreshing).toBe(false);
    expect(snap.retrying).toBe(false);
  });

  test('supersedes an in-flight request when the same user gets a new token instead of leaving loading stuck', async () => {
    const firstFetch = deferred<GetMyPlanResult>();
    const secondFetch = deferred<GetMyPlanResult>();
    let callCount = 0;

    const harness = createHarness({
      getMyPlan: jest.fn<PlanService['getMyPlan']>(async (token) => {
        callCount++;
        if (token === 'tok-old') {
          return firstFetch.promise;
        }
        return secondFetch.promise;
      }),
    });

    const initialSession = harness.lifecycle.setSession(makeStudentSession({}, 'tok-old'));
    await flushMicrotasks();

    const updatedSession = harness.lifecycle.setSession(makeStudentSession({}, 'tok-new'));
    await flushMicrotasks();
    expect(callCount).toBe(2);

    firstFetch.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 99, planHash: 'sha256:stale-old-tok' }),
    });
    await initialSession;

    secondFetch.resolve({
      ok: true,
      status: 'ok',
      data: makeMyPlanResponse({ planVersion: 3, planHash: 'sha256:fresh-new-tok' }),
      planVersion: 3,
      planHash: 'sha256:fresh-new-tok',
    });
    await updatedSession;

    const snap = harness.lifecycle.getSnapshot();
    expect(snap.sync).toBe('ok');
    expect(snap.isRefreshing).toBe(false);
    expect(snap.retrying).toBe(false);
    expect(snap.envelope?.planHash).toBe('sha256:fresh-new-tok');
  });

  test('prefers user.groups in mock mode and envelope.plan.groups in HTTP mode for groupsLabel', () => {
    const cached = makeStudentEnvelope();
    const updatedUserGroups = { ...INITIAL_CHOICE, deanGroup: 'GL2', lab: 'L6', exercise: 'C4' };

    expect(
      resolveGroupsLabel({
        mockMode: true,
        envelope: cached,
        userGroups: updatedUserGroups,
      }),
    ).toBe('Z Twoich grup: GL2 · lab L6');

    expect(
      resolveGroupsLabel({
        mockMode: false,
        envelope: cached,
        userGroups: updatedUserGroups,
      }),
    ).toBe('Z Twoich grup: GL1 · lab L3');

    expect(
      resolveGroupsLabel({
        mockMode: true,
        envelope: makeLecturerEnvelope(),
        userGroups: updatedUserGroups,
      }),
    ).toBe('');
  });
});
