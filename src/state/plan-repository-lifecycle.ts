import { type GroupChoice, groupsHeader } from '@/data/groups';
import {
  formatGroupsLabel,
  isPlanVersionOutdated,
  type PlanScheduleDay,
  type PlanVersionRef,
} from '@/data/plan-mapper';
import type { PlanSyncStatus } from '@/data/day-plan';
import { personalizationKey } from '@/data/plan-personalization';
import { applyChange, type ChangeNotice, setTeamsUrl } from '@/data/schedule-changes';
import type { UserRole } from '@/services/auth-types';
import {
  type CachedLecturerPlanEnvelope,
  type CachedPlanEnvelope,
  type CachedStudentPlanEnvelope,
  PLAN_CACHE_SCHEMA_VERSION,
  type PlanCacheRole,
  type PlanCacheUserOrKey,
  type SaveCachedPlanInput,
} from '@/services/plan-cache-parse';
import type { PlanError, PlanService } from '@/services/plan-types';
import type { ConnectivityPhase } from '@/state/session-lifecycle';

export interface PlanRepositorySession {
  token: string;
  user: {
    id: string;
    role: UserRole;
    email: string;
    groups?: GroupChoice | null;
  };
}

export type PlanRefreshReason = 'start' | 'manual' | 'retry' | 'reconnect' | 'push' | 'groups-changed';

export interface PlanRefreshOptions {
  reason?: PlanRefreshReason;
  force?: boolean;
}

export interface PlanRepositorySnapshot {
  userKey: string | null;
  role: PlanCacheRole | null;
  envelope: CachedPlanEnvelope | null;
  sync: PlanSyncStatus;
  isRefreshing: boolean;
  retrying: boolean;
  fromOffline: boolean;
  isCacheLoaded: boolean;
  errorCode: PlanError | null;
  remoteVersionRef: PlanVersionRef | null;
}

export interface PlanRepositoryLifecycleDeps {
  loadCachedPlan: (userOrKey: PlanCacheUserOrKey) => Promise<CachedPlanEnvelope | null>;
  saveCachedPlan: (input: SaveCachedPlanInput) => Promise<void>;
  clearCachedPlan: (userOrKey: PlanCacheUserOrKey) => Promise<void>;
  planService: PlanService;
  onUnauthorized?: (expectedToken?: string) => void | Promise<void>;
  now?: () => Date;
  onSnapshot: (snapshot: PlanRepositorySnapshot) => void;
}

export interface PlanRepositoryLifecycle {
  setSession: (session: PlanRepositorySession | null) => Promise<void>;
  setConnectivityPhase: (nextPhase: ConnectivityPhase) => void;
  refresh: (options?: PlanRefreshOptions) => Promise<void>;
  notifyRemoteVersion: (ref: PlanVersionRef) => void;
  clearCurrentUserCache: () => Promise<void>;
  getSnapshot: () => PlanRepositorySnapshot;
  dispose: () => void;
}

function toPlanCacheRole(role: UserRole): PlanCacheRole | null {
  if (role === 'student' || role === 'starosta' || role === 'lecturer') {
    return role;
  }
  return null;
}

function isCompatibleCachedRole(cachedRole: PlanCacheRole, activeRole: PlanCacheRole): boolean {
  if (cachedRole === 'lecturer' || activeRole === 'lecturer') {
    return cachedRole === activeRole;
  }
  return true;
}

function groupsSignature(groups: GroupChoice | null | undefined): string {
  if (!groups) {
    return 'none';
  }
  return JSON.stringify(groups);
}

function sameVersionRef(a: PlanVersionRef | null, b: PlanVersionRef | null): boolean {
  if (a === b) {
    return true;
  }
  if (!a || !b) {
    return false;
  }
  return (a.planVersion ?? null) === (b.planVersion ?? null) && (a.planHash ?? null) === (b.planHash ?? null);
}

/**
 * Pure coordinator for local-first plan loading, conditional/full backend refresh,
 * atomic device cache replacement, 401 handling, and per-user cache clearing.
 */
export function createPlanRepositoryLifecycle(deps: PlanRepositoryLifecycleDeps): PlanRepositoryLifecycle {
  const now = deps.now ?? (() => new Date());

  let activeSession: PlanRepositorySession | null = null;
  let userKey: string | null = null;
  let role: PlanCacheRole | null = null;
  let activeGroupsSig = 'none';
  let envelope: CachedPlanEnvelope | null = null;
  let sync: PlanSyncStatus = 'loading';
  let isRefreshing = false;
  let retrying = false;
  let fromOffline = false;
  let isCacheLoaded = false;
  let errorCode: PlanError | null = null;
  let remoteVersionRef: PlanVersionRef | null = null;
  let connectivityPhase: ConnectivityPhase = 'unknown';

  let generation = 0;
  let requestSeq = 0;
  let pendingNoIfNoneMatch = false;
  let activeController: AbortController | null = null;
  let activeRefreshPromise: Promise<void> | null = null;
  let activeRefreshGeneration = -1;
  let disposed = false;

  const getSnapshot = (): PlanRepositorySnapshot => ({
    userKey,
    role,
    envelope,
    sync,
    isRefreshing,
    retrying,
    fromOffline,
    isCacheLoaded,
    errorCode,
    remoteVersionRef,
  });

  const emit = () => {
    if (!disposed) {
      deps.onSnapshot(getSnapshot());
    }
  };

  const abortInFlight = () => {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
    activeRefreshPromise = null;
    activeRefreshGeneration = -1;
  };

  const isCurrentRequest = (expectedGen: number, expectedSeq: number, expectedToken: string): boolean =>
    !disposed &&
    generation === expectedGen &&
    requestSeq === expectedSeq &&
    activeSession?.token === expectedToken;

  const safeSaveCachedPlan = async (input: SaveCachedPlanInput): Promise<void> => {
    try {
      await deps.saveCachedPlan(input);
    } catch {
      // Keep working from memory if device storage fails.
    }
  };

  const executeRefresh = async (
    options: PlanRefreshOptions,
    skipIfNoneMatch: boolean,
  ): Promise<void> => {
    const session = activeSession;
    const currentKey = userKey;
    const currentRole = role;
    if (disposed || !session || !currentKey || !currentRole || !isCacheLoaded) {
      return;
    }

    const reason = options.reason ?? 'manual';
    const force = options.force ?? false;
    const currentGen = generation;

    if (activeRefreshPromise && activeRefreshGeneration === currentGen && !force) {
      return activeRefreshPromise;
    }

    if (connectivityPhase === 'offline') {
      if (force) {
        abortInFlight();
        requestSeq++;
      }
      sync = 'failed';
      fromOffline = true;
      isRefreshing = false;
      retrying = false;
      emit();
      return;
    }

    if (activeController) {
      activeController.abort();
    }

    const controller = new AbortController();
    activeController = controller;
    const reqSeq = ++requestSeq;
    const token = session.token;
    const isRetry = reason === 'retry';

    sync = 'loading';
    retrying = isRetry;
    isRefreshing = reason === 'manual';
    fromOffline = false;
    emit();

    const run = (async () => {
      try {
        if (currentRole === 'lecturer') {
          const result = await deps.planService.getLecturerPlan(token, { signal: controller.signal });
          if (!isCurrentRequest(currentGen, reqSeq, token)) {
            return;
          }
          if (!result.ok) {
            handleErrorResult(result.error, currentGen, reqSeq, token);
            return;
          }

          const nowIso = now().toISOString();
          const nextVersion = result.planVersion ?? result.data.planVersion;
          const nextHash = result.planHash ?? result.data.planHash;
          const nextEnvelope: CachedLecturerPlanEnvelope = {
            schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
            userKey: currentKey,
            role: 'lecturer',
            planVersion: nextVersion,
            planHash: nextHash,
            savedAt: result.data.updatedAt,
            lastSyncedAt: nowIso,
            plan: result.data,
          };

          await safeSaveCachedPlan(nextEnvelope);
          if (!isCurrentRequest(currentGen, reqSeq, token)) {
            return;
          }

          envelope = nextEnvelope;
          sync = 'ok';
          errorCode = null;
          fromOffline = false;
          retrying = false;
          isRefreshing = false;
          remoteVersionRef = { planVersion: nextVersion, planHash: nextHash };
          emit();
          return;
        }

        const cachedStudent = envelope && envelope.role !== 'lecturer' ? envelope : null;
        const ifNoneMatch = !skipIfNoneMatch && cachedStudent ? cachedStudent.planHash : undefined;
        const result = await deps.planService.getMyPlan(token, {
          ...(ifNoneMatch ? { ifNoneMatch } : {}),
          signal: controller.signal,
        });

        if (!isCurrentRequest(currentGen, reqSeq, token)) {
          return;
        }

        if (!result.ok) {
          handleErrorResult(result.error, currentGen, reqSeq, token);
          return;
        }

        if (result.status === 'not-modified') {
          if (!cachedStudent) {
            if (!skipIfNoneMatch) {
              await executeRefresh({ reason, force: true }, true);
              return;
            }
            handleErrorResult('server-error', currentGen, reqSeq, token);
            return;
          }

          const nowIso = now().toISOString();
          const nextVersion = result.planVersion ?? cachedStudent.planVersion;
          const nextHash = result.planHash ?? cachedStudent.planHash;
          const nextEnvelope: CachedStudentPlanEnvelope = {
            ...cachedStudent,
            role: currentRole,
            planVersion: nextVersion,
            planHash: nextHash,
            lastSyncedAt: nowIso,
          };

          await safeSaveCachedPlan(nextEnvelope);
          if (!isCurrentRequest(currentGen, reqSeq, token)) {
            return;
          }

          envelope = nextEnvelope;
          sync = 'ok';
          errorCode = null;
          fromOffline = false;
          retrying = false;
          isRefreshing = false;
          remoteVersionRef = { planVersion: nextVersion, planHash: nextHash };
          emit();
          return;
        }

        const nowIso = now().toISOString();
        const nextVersion = result.planVersion ?? result.data.planVersion;
        const nextHash = result.planHash ?? result.data.planHash;
        const nextEnvelope: CachedStudentPlanEnvelope = {
          schemaVersion: PLAN_CACHE_SCHEMA_VERSION,
          userKey: currentKey,
          role: currentRole,
          planVersion: nextVersion,
          planHash: nextHash,
          savedAt: result.data.savedAt,
          lastSyncedAt: nowIso,
          plan: result.data,
        };

        await safeSaveCachedPlan(nextEnvelope);
        if (!isCurrentRequest(currentGen, reqSeq, token)) {
          return;
        }

        envelope = nextEnvelope;
        sync = 'ok';
        errorCode = null;
        fromOffline = false;
        retrying = false;
        isRefreshing = false;
        remoteVersionRef = { planVersion: nextVersion, planHash: nextHash };
        emit();
      } catch {
        if (!isCurrentRequest(currentGen, reqSeq, token)) {
          return;
        }
        sync = 'failed';
        errorCode = 'network-error';
        fromOffline = (connectivityPhase as ConnectivityPhase) === 'offline';
        retrying = false;
        isRefreshing = false;
        emit();
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        if (activeRefreshGeneration === currentGen && requestSeq === reqSeq) {
          activeRefreshPromise = null;
          activeRefreshGeneration = -1;
        }
      }
    })();

    activeRefreshPromise = run;
    activeRefreshGeneration = currentGen;
    return run;
  };

  const handleErrorResult = (
    error: PlanError,
    expectedGen: number,
    expectedSeq: number,
    expectedToken: string,
  ) => {
    if (!isCurrentRequest(expectedGen, expectedSeq, expectedToken)) {
      return;
    }

    sync = 'failed';
    errorCode = error;
    isRefreshing = false;
    retrying = false;
    fromOffline = error === 'unauthorized' ? false : connectivityPhase === 'offline';
    emit();

    if (error === 'unauthorized') {
      void Promise.resolve(deps.onUnauthorized?.(expectedToken)).catch(() => {});
    }
  };

  return {
    async setSession(session: PlanRepositorySession | null) {
      if (disposed) {
        return;
      }

      const nextRole = session ? toPlanCacheRole(session.user.role) : null;
      const nextKey = session && nextRole ? personalizationKey(session.user) : null;
      const nextGroupsSig = session && nextRole ? groupsSignature(session.user.groups) : 'none';

      if (!session || !nextRole || !nextKey) {
        if (
          activeSession === null &&
          userKey === null &&
          role === null &&
          envelope === null &&
          isCacheLoaded &&
          sync === 'ok'
        ) {
          return;
        }
        generation++;
        requestSeq++;
        abortInFlight();
        activeSession = null;
        userKey = null;
        role = null;
        activeGroupsSig = 'none';
        envelope = null;
        sync = 'ok';
        isRefreshing = false;
        retrying = false;
        fromOffline = false;
        isCacheLoaded = true;
        errorCode = null;
        remoteVersionRef = null;
        emit();
        return;
      }

      const sameUser = userKey === nextKey && role !== null && isCompatibleCachedRole(role, nextRole);
      if (sameUser) {
        const roleChanged = role !== nextRole;
        const groupsChanged = activeGroupsSig !== nextGroupsSig;
        const tokenChanged = activeSession?.token !== session.token;
        activeSession = session;
        role = nextRole;
        activeGroupsSig = nextGroupsSig;

        if (roleChanged || groupsChanged || tokenChanged) {
          if (isCacheLoaded) {
            await executeRefresh(
              { reason: roleChanged || groupsChanged ? 'groups-changed' : 'start', force: true },
              groupsChanged,
            );
          } else if (groupsChanged) {
            pendingNoIfNoneMatch = true;
          }
        }
        return;
      }

      const nextGen = ++generation;
      requestSeq++;
      pendingNoIfNoneMatch = false;
      abortInFlight();
      activeSession = session;
      userKey = nextKey;
      role = nextRole;
      activeGroupsSig = nextGroupsSig;
      envelope = null;
      sync = 'loading';
      isRefreshing = false;
      retrying = false;
      fromOffline = false;
      isCacheLoaded = false;
      errorCode = null;
      remoteVersionRef = null;
      emit();

      let cached: CachedPlanEnvelope | null = null;
      try {
        cached = await deps.loadCachedPlan(nextKey);
      } catch {
        cached = null;
      }

      if (disposed || generation !== nextGen) {
        return;
      }

      if (cached && isCompatibleCachedRole(cached.role, nextRole)) {
        envelope = cached;
      }
      isCacheLoaded = true;
      emit();

      const skipIfNoneMatch = pendingNoIfNoneMatch;
      pendingNoIfNoneMatch = false;
      await executeRefresh({ reason: 'start' }, skipIfNoneMatch);
    },

    setConnectivityPhase(nextPhase: ConnectivityPhase) {
      if (disposed) {
        return;
      }
      const previousPhase = connectivityPhase;
      connectivityPhase = nextPhase;

      if (nextPhase === 'offline' && activeController) {
        abortInFlight();
        requestSeq++;
        sync = 'failed';
        fromOffline = true;
        isRefreshing = false;
        retrying = false;
        emit();
        return;
      }

      if (previousPhase === 'offline' && nextPhase === 'online' && activeSession && role && isCacheLoaded) {
        void executeRefresh({ reason: 'reconnect', force: true }, false);
      }
    },

    async refresh(options?: PlanRefreshOptions) {
      await executeRefresh(options ?? { reason: 'manual' }, false);
    },

    notifyRemoteVersion(ref: PlanVersionRef) {
      if (disposed || !activeSession || !role) {
        return;
      }
      const nextOutdated = isPlanVersionOutdated(
        envelope ? { planVersion: envelope.planVersion, planHash: envelope.planHash } : null,
        ref,
      );
      const changedRef = !sameVersionRef(remoteVersionRef, ref);
      remoteVersionRef = ref;

      if (!nextOutdated) {
        if (changedRef) {
          emit();
        }
        return;
      }

      emit();
      if (connectivityPhase !== 'offline' && isCacheLoaded) {
        void executeRefresh({ reason: 'push', force: true }, false);
      }
    },

    async clearCurrentUserCache() {
      if (disposed) {
        return;
      }
      const keyToClear = userKey;
      generation++;
      requestSeq++;
      abortInFlight();

      envelope = null;
      remoteVersionRef = null;
      errorCode = null;
      isRefreshing = false;
      retrying = false;
      fromOffline = false;
      sync = 'ok';
      emit();

      if (keyToClear) {
        try {
          await deps.clearCachedPlan(keyToClear);
        } catch {
          // Keep cleared in-memory state even if storage deletion fails.
        }
      }
    },

    getSnapshot,

    dispose() {
      disposed = true;
      generation++;
      requestSeq++;
      abortInFlight();
    },
  };
}

export interface MockPlanOverrides {
  notices: ChangeNotice[];
  teamsUrls: Record<string, string>;
}

function resolveDayId(days: readonly PlanScheduleDay[], targetDayId: string | undefined): string | undefined {
  if (!targetDayId) {
    return undefined;
  }
  const exact = days.find((day) => day.id === targetDayId);
  if (exact) {
    return exact.id;
  }
  const prefix = targetDayId.split('-')[0];
  return days.find((day) => day.id.split('-')[0] === prefix)?.id ?? targetDayId;
}

function resolveClassId(days: readonly PlanScheduleDay[], targetClassId: string): string {
  for (const day of days) {
    const match = day.classes.find((item) => item.id === targetClassId || item.seriesId === targetClassId);
    if (match) {
      return match.id;
    }
  }
  return targetClassId;
}

/**
 * Applies in-memory lecturer mock overrides (`applyChange`, `setTeamsUrl`) onto mapped week days
 * while preserving `seriesId` on every item.
 */
export function applyMockPlanOverrides(
  days: readonly PlanScheduleDay[],
  overrides: MockPlanOverrides,
  scope: { isLiveWeek: boolean; isFutureWeek: boolean },
): PlanScheduleDay[] {
  const hasNotices =
    overrides.notices.length > 0 &&
    (scope.isLiveWeek || (scope.isFutureWeek && overrides.notices.some((notice) => notice.scope === 'series')));
  const teamsEntries = Object.entries(overrides.teamsUrls);

  if (!hasNotices && teamsEntries.length === 0) {
    return days as PlanScheduleDay[];
  }

  let nextDays: PlanScheduleDay[] = days.map((day) => ({ ...day, classes: [...day.classes] }));

  for (const notice of overrides.notices) {
    if (!scope.isLiveWeek && (!scope.isFutureWeek || notice.scope !== 'series')) {
      continue;
    }
    const normalizedNotice: ChangeNotice = {
      ...notice,
      classId: resolveClassId(nextDays, notice.classId),
      dayId: resolveDayId(nextDays, notice.dayId),
    };
    nextDays = applyChange(nextDays, normalizedNotice) as PlanScheduleDay[];
  }

  for (const [classId, url] of teamsEntries) {
    const resolvedId = resolveClassId(nextDays, classId);
    nextDays = setTeamsUrl(nextDays, resolvedId, url) as PlanScheduleDay[];
  }

  return nextDays.map((day) => {
    const hasNoticeDot = day.classes.some((item) => Boolean(item.changeKind || item.changeNotice || item.cancelled));
    if (hasNoticeDot === Boolean(day.hasNoticeDot)) {
      return day;
    }
    if (hasNoticeDot) {
      return { ...day, hasNoticeDot: true };
    }
    const { hasNoticeDot: _removed, ...rest } = day;
    return rest;
  });
}

/**
 * Resolves the student plan header label: in mock mode prefers `user.groups` so choices/changes
 * made on `group-choice.tsx`, `Grupa`, or the starosta panel reflect immediately; in HTTP mode
 * keeps `envelope.plan.groups` authoritative.
 */
export function resolveGroupsLabel(input: {
  mockMode: boolean;
  envelope: CachedPlanEnvelope | null;
  userGroups?: GroupChoice | null;
}): string {
  const { mockMode, envelope, userGroups } = input;
  if (envelope?.role === 'lecturer') {
    return '';
  }
  if (mockMode && userGroups) {
    return groupsHeader(userGroups);
  }
  if (envelope) {
    return formatGroupsLabel(envelope.plan.groups);
  }
  if (userGroups) {
    return groupsHeader(userGroups);
  }
  return '';
}

