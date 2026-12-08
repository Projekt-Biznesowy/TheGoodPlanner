import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { PlanSyncStatus, PlanViewState } from '@/data/day-plan';
import { type SemesterCalendar as UiSemesterCalendar, WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import {
  applyPersonalizationOverlay,
  deriveLecturerCalendar,
  derivePlanRepositoryState,
  mapOccurrencesToWeekDays,
  mapSemesterCalendar,
  type PersonalizedPlanResult,
  type PlanScheduleDay,
  type PlanStaleReason,
  type PlanVersionRef,
} from '@/data/plan-mapper';
import type { SavedTab } from '@/data/plan-personalization';
import type { ChangeNotice } from '@/data/schedule-changes';
import { currentWeekMonday, localIsoDate } from '@/data/semester';
import { useNetworkStatus } from '@/hooks/use-network-status';
import type { FieldClass } from '@/services/field-plan-types';
import { isMockPlan, planService } from '@/services/plan';
import { clearCachedPlan, loadCachedPlan, saveCachedPlan } from '@/services/plan-cache';
import type { PlanError, PlanOccurrence } from '@/services/plan-types';
import { usePlanPersonalization } from '@/state/plan-personalization';
import {
  applyMockPlanOverrides,
  createPlanRepositoryLifecycle,
  type MockPlanOverrides,
  type PlanRefreshOptions,
  type PlanRepositoryLifecycle,
  type PlanRepositorySession,
  type PlanRepositorySnapshot,
  resolveGroupsLabel,
} from '@/state/plan-repository-lifecycle';
import { useSession } from '@/state/session';
import { connectivityPhaseFor } from '@/state/session-lifecycle';

export interface WeekDaysResult {
  days: PlanScheduleDay[];
  unfilteredDays: PlanScheduleDay[];
  officialDays: PlanScheduleDay[];
}

export interface PlanRepositoryValue {
  /** Personalized live week (official plan + added classes - hidden classes). */
  days: PlanScheduleDay[];
  /** Live week with added classes merged, before hidden-class filtering (used by `dayContent`). */
  unfilteredDays: PlanScheduleDay[];
  /** Pure official/mock live week without user personalization. */
  officialDays: PlanScheduleDay[];
  /** Full cached semester occurrences from backend/mock. */
  occurrences: readonly PlanOccurrence[];
  calendar: UiSemesterCalendar;
  weekMonday: string;
  groupsLabel: string;
  effectiveHiddenIds: string[];
  tabs: SavedTab[];
  sync: PlanSyncStatus;
  viewState: PlanViewState;
  isOffline: boolean;
  isRefreshing: boolean;
  retrying: boolean;
  savedAt: string | null;
  lastSyncedAt: string | null;
  bannerTimestamp: string | null;
  planVersion: number | null;
  planHash: string | null;
  isStale: boolean;
  staleReason: PlanStaleReason;
  errorCode: PlanError | null;
  needsGroupChoice: boolean;
  lecturerNotLinked: boolean;
  isMock: boolean;
  daysForWeek: (monday: string, fieldClasses?: readonly FieldClass[]) => WeekDaysResult;
  overlayDays: (rawDays: readonly PlanScheduleDay[], fieldClasses?: readonly FieldClass[]) => PersonalizedPlanResult;
  refresh: (options?: PlanRefreshOptions) => Promise<void>;
  retry: () => Promise<void>;
  notifyRemoteVersion: (ref: PlanVersionRef) => void;
  clearCurrentUserCache: () => Promise<void>;
  applyChange: (notice: ChangeNotice) => void;
  setTeamsUrl: (classId: string, url: string) => void;
}

const INITIAL_SNAPSHOT: PlanRepositorySnapshot = {
  userKey: null,
  role: null,
  envelope: null,
  sync: 'loading',
  isRefreshing: false,
  retrying: false,
  fromOffline: false,
  isCacheLoaded: false,
  errorCode: null,
  remoteVersionRef: null,
};

const EMPTY_OVERRIDES: MockPlanOverrides = {
  notices: [],
  teamsUrls: {},
};

const PlanRepositoryContext = createContext<PlanRepositoryValue | null>(null);

/**
 * Single plan repository shared by student, starosta, and lecturer screens (SCRUM-87.4).
 * Reads device cache first, refreshes from `planService`, overlays `PlanPersonalizationProvider`,
 * and keeps mock-mode `applyChange`/`setTeamsUrl` live across role views.
 */
export function PlanRepositoryProvider({ children }: { children: ReactNode }) {
  const { token, user, isLoading: sessionLoading, handleUnauthorized } = useSession();
  const { addedClasses, hiddenClassIds, tabs } = usePlanPersonalization();
  const network = useNetworkStatus();
  const connectivityPhase = connectivityPhaseFor(network);
  const mockMode = isMockPlan();

  const [snapshot, setSnapshot] = useState<PlanRepositorySnapshot>(INITIAL_SNAPSHOT);
  const [today, setToday] = useState(() => localIsoDate(new Date()));
  const [mockOverrides, setMockOverrides] = useState<MockPlanOverrides>(EMPTY_OVERRIDES);

  const lifecycleRef = useRef<PlanRepositoryLifecycle | null>(null);
  const handleUnauthorizedRef = useRef(handleUnauthorized);

  useEffect(() => {
    handleUnauthorizedRef.current = handleUnauthorized;
  }, [handleUnauthorized]);

  useEffect(() => {
    const lifecycle = createPlanRepositoryLifecycle({
      loadCachedPlan,
      saveCachedPlan,
      clearCachedPlan,
      planService,
      onUnauthorized: (expectedToken) => handleUnauthorizedRef.current(expectedToken),
      onSnapshot: setSnapshot,
    });
    lifecycleRef.current = lifecycle;
    return () => {
      lifecycle.dispose();
      lifecycleRef.current = null;
    };
  }, []);

  useEffect(() => {
    lifecycleRef.current?.setConnectivityPhase(connectivityPhase);
  }, [connectivityPhase]);

  const repoSession = useMemo<PlanRepositorySession | null>(() => {
    if (!token || !user) {
      return null;
    }
    return {
      token,
      user: {
        id: user.id,
        role: user.role,
        email: user.email,
        groups: user.groups,
      },
    };
  }, [token, user]);

  useEffect(() => {
    if (sessionLoading) {
      return;
    }
    void lifecycleRef.current?.setSession(repoSession);
  }, [sessionLoading, repoSession]);

  useEffect(() => {
    let previousState = AppState.currentState;
    const subscription = AppState.addEventListener('change', (nextState) => {
      const returnedToForeground = previousState !== 'active' && nextState === 'active';
      previousState = nextState;
      if (nextState === 'active') {
        setToday(localIsoDate(new Date()));
        if (returnedToForeground) {
          void lifecycleRef.current?.refresh({ reason: 'start' });
        }
      }
    });
    return () => subscription.remove();
  }, []);

  const refresh = useCallback(async (options?: PlanRefreshOptions) => {
    await lifecycleRef.current?.refresh(options);
  }, []);

  const retry = useCallback(async () => {
    await lifecycleRef.current?.refresh({ reason: 'retry' });
  }, []);

  const notifyRemoteVersion = useCallback((ref: PlanVersionRef) => {
    lifecycleRef.current?.notifyRemoteVersion(ref);
  }, []);

  const clearCurrentUserCache = useCallback(async () => {
    await lifecycleRef.current?.clearCurrentUserCache();
  }, []);

  const applyChange = useCallback(
    (notice: ChangeNotice) => {
      if (!mockMode) {
        return;
      }
      setMockOverrides((prev) => ({
        ...prev,
        notices: [...prev.notices, notice],
      }));
    },
    [mockMode],
  );

  const setTeamsUrl = useCallback(
    (classId: string, url: string) => {
      if (!mockMode) {
        return;
      }
      setMockOverrides((prev) => ({
        ...prev,
        teamsUrls: { ...prev.teamsUrls, [classId]: url.trim() },
      }));
    },
    [mockMode],
  );

  const envelope = snapshot.envelope;
  const isLecturer = envelope?.role === 'lecturer';

  const calendar = useMemo<UiSemesterCalendar>(() => {
    if (envelope) {
      return envelope.role === 'lecturer'
        ? deriveLecturerCalendar(envelope.plan.occurrences)
        : mapSemesterCalendar(envelope.plan.semester);
    }
    return WINTER_SEMESTER_2026;
  }, [envelope]);

  const weekMonday = useMemo(() => currentWeekMonday(calendar, today), [calendar, today]);

  const occurrences = useMemo<readonly PlanOccurrence[]>(
    () => (envelope ? envelope.plan.occurrences : []),
    [envelope],
  );

  const serverHiddenSeriesIds = useMemo<readonly string[]>(() => {
    if (envelope && envelope.role !== 'lecturer') {
      return envelope.plan.personalization.hiddenSeriesIds;
    }
    return [];
  }, [envelope]);

  const personalization = useMemo(
    () => ({
      addedClasses,
      tabs,
      hiddenClassIds,
    }),
    [addedClasses, tabs, hiddenClassIds],
  );

  const overlayDays = useCallback(
    (rawDays: readonly PlanScheduleDay[], fieldClasses: readonly FieldClass[] = []): PersonalizedPlanResult => {
      if (isLecturer) {
        const copy = rawDays.map((day) => ({ ...day, classes: [...day.classes] }));
        return {
          days: copy,
          unfilteredDays: copy,
          effectiveHiddenIds: [],
          tabs: [],
        };
      }
      return applyPersonalizationOverlay({
        days: rawDays,
        personalization,
        fieldClasses,
        serverHiddenSeriesIds,
      });
    },
    [isLecturer, personalization, serverHiddenSeriesIds],
  );

  const daysForWeek = useCallback(
    (monday: string, fieldClasses: readonly FieldClass[] = []): WeekDaysResult => {
      if (!envelope) {
        return { days: [], unfilteredDays: [], officialDays: [] };
      }
      const mapped = mapOccurrencesToWeekDays(occurrences, monday);
      const official = mockMode
        ? applyMockPlanOverrides(mapped, mockOverrides, {
            isLiveWeek: monday === weekMonday,
            isFutureWeek: monday > weekMonday,
          })
        : mapped;
      const overlaid = overlayDays(official, fieldClasses);
      return {
        days: overlaid.days,
        unfilteredDays: overlaid.unfilteredDays,
        officialDays: official,
      };
    },
    [envelope, occurrences, mockMode, mockOverrides, weekMonday, overlayDays],
  );

  const liveWeek = useMemo(() => daysForWeek(weekMonday), [daysForWeek, weekMonday]);

  const effectiveHiddenIds = useMemo(() => {
    if (isLecturer) {
      return [];
    }
    return [...new Set([...hiddenClassIds, ...serverHiddenSeriesIds])];
  }, [isLecturer, hiddenClassIds, serverHiddenSeriesIds]);

  const groupsLabel = useMemo(
    () =>
      resolveGroupsLabel({
        mockMode,
        envelope,
        userGroups: user?.role === 'lecturer' ? null : user?.groups,
      }),
    [mockMode, envelope, user],
  );

  const derived = useMemo(
    () =>
      derivePlanRepositoryState({
        sync: snapshot.sync,
        savedAt: envelope?.savedAt ?? null,
        lastSyncedAt: envelope?.lastSyncedAt ?? null,
        isOffline: network.isOffline,
        retrying: snapshot.retrying,
        fromOffline: snapshot.fromOffline,
        localPlanVersion: envelope?.planVersion ?? null,
        localPlanHash: envelope?.planHash ?? null,
        remotePlanVersion: snapshot.remoteVersionRef?.planVersion ?? null,
        remotePlanHash: snapshot.remoteVersionRef?.planHash ?? null,
        errorCode: snapshot.errorCode,
      }),
    [snapshot, envelope, network.isOffline],
  );

  const value = useMemo<PlanRepositoryValue>(
    () => ({
      days: liveWeek.days,
      unfilteredDays: liveWeek.unfilteredDays,
      officialDays: liveWeek.officialDays,
      occurrences,
      calendar,
      weekMonday,
      groupsLabel,
      effectiveHiddenIds,
      tabs: isLecturer ? [] : tabs,
      sync: derived.effectiveSync,
      viewState: derived.viewState,
      isOffline: network.isOffline,
      isRefreshing: snapshot.isRefreshing,
      retrying: snapshot.retrying,
      savedAt: envelope?.savedAt ?? null,
      lastSyncedAt: envelope?.lastSyncedAt ?? null,
      bannerTimestamp: derived.bannerTimestamp,
      planVersion: envelope?.planVersion ?? null,
      planHash: envelope?.planHash ?? null,
      isStale: derived.isStale,
      staleReason: derived.staleReason,
      errorCode: snapshot.errorCode,
      needsGroupChoice: derived.needsGroupChoice,
      lecturerNotLinked: derived.lecturerNotLinked,
      isMock: mockMode,
      daysForWeek,
      overlayDays,
      refresh,
      retry,
      notifyRemoteVersion,
      clearCurrentUserCache,
      applyChange,
      setTeamsUrl,
    }),
    [
      liveWeek,
      occurrences,
      calendar,
      weekMonday,
      groupsLabel,
      effectiveHiddenIds,
      isLecturer,
      tabs,
      derived,
      network.isOffline,
      snapshot.isRefreshing,
      snapshot.retrying,
      snapshot.errorCode,
      envelope,
      mockMode,
      daysForWeek,
      overlayDays,
      refresh,
      retry,
      notifyRemoteVersion,
      clearCurrentUserCache,
      applyChange,
      setTeamsUrl,
    ],
  );

  return <PlanRepositoryContext.Provider value={value}>{children}</PlanRepositoryContext.Provider>;
}

export function usePlanRepository(): PlanRepositoryValue {
  const value = useContext(PlanRepositoryContext);
  if (!value) {
    throw new Error('usePlanRepository must be used inside PlanRepositoryProvider');
  }
  return value;
}
