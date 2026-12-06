import { useEffect, useState } from 'react';

import { type CohortGroups, type CohortSummary, planGroupsService } from '@/services/plan-groups';

export type PlanGroupsStatus = 'loading' | 'ready' | 'error';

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
  let status: PlanGroupsStatus = 'loading';
  if (current) {
    status = current.data ? 'ready' : 'error';
  }

  return { status, data: current?.data ?? null, reload: () => setAttempt((value) => value + 1) };
}
