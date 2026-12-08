import { useEffect, useState } from 'react';

import { type CohortGroups, type CohortSummary, planGroupsService } from '@/services/plan-groups';

/** `idle`: no cohort to load groups for yet. */
export type PlanGroupsStatus = 'idle' | 'loading' | 'ready' | 'error';

/** Cohorts of the imported plan, for "Kierunek i rocznik" at sign-up and in the group choice. */
export function useCohorts() {
  const [status, setStatus] = useState<PlanGroupsStatus>('loading');
  const [cohorts, setCohorts] = useState<CohortSummary[]>([]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    planGroupsService
      .listCohorts()
      .then((result) => {
        if (!active) {
          return;
        }
        if (result.ok) {
          setCohorts(result.value);
          setStatus('ready');
        } else {
          setStatus('error');
        }
      })
      .catch(() => {
        if (active) {
          setStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = () => {
    setStatus('loading');
    setAttempt((current) => current + 1);
  };

  return { status, cohorts, reload };
}

interface Loaded {
  cohortId: string;
  attempt: number;
  data: CohortGroups | null;
}

/** Groups of one cohort; switching the cohort shows loading until its groups arrive. */
export function useCohortGroups(cohortId: string | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!cohortId) {
      return;
    }
    let active = true;
    const settle = (data: CohortGroups | null) => {
      if (active) {
        setLoaded({ cohortId, attempt, data });
      }
    };
    planGroupsService
      .cohortGroups(cohortId)
      .then((result) => settle(result.ok ? result.value : null))
      .catch(() => settle(null));
    return () => {
      active = false;
    };
  }, [cohortId, attempt]);

  const current = loaded && loaded.cohortId === cohortId && loaded.attempt === attempt ? loaded : null;

  return {
    status: cohortGroupsStatus(cohortId, current),
    data: current?.data ?? null,
    reload: () => setAttempt((value) => value + 1),
  };
}

/** Status of the groups of `cohortId`, given what has arrived for it so far (`null`: nothing yet). */
export function cohortGroupsStatus(
  cohortId: string | null,
  current: { data: CohortGroups | null } | null,
): PlanGroupsStatus {
  if (!cohortId) {
    return 'idle';
  }
  if (!current) {
    return 'loading';
  }
  return current.data ? 'ready' : 'error';
}
