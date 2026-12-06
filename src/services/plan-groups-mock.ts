import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import type { CohortGroups, PlanGroupsService } from '@/services/plan-groups-types';

interface PlanGroupsMockOptions {
  /** Simulated network delay, so screens can show their loading state. */
  delayMs?: number;
  /** Cohorts to serve; defaults to the groups read from the plan files. */
  cohorts?: CohortGroups[];
}

function copy(item: CohortGroups): CohortGroups {
  return {
    cohort: { ...item.cohort },
    groups: item.groups.map((group) => ({ ...group, parentCodes: [...group.parentCodes] })),
  };
}

/** Plan-groups service on the groups of the plan files, as if the admin had imported them. */
export function createPlanGroupsMock({
  delayMs = 300,
  cohorts = MOCK_PLAN_COHORTS,
}: PlanGroupsMockOptions = {}): PlanGroupsService {
  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  return {
    async listCohorts() {
      await wait();
      return { ok: true, value: cohorts.map((item) => ({ ...item.cohort })) };
    },

    async cohortGroups(cohortId) {
      await wait();
      const found = cohorts.find((item) => item.cohort.id === cohortId);
      return found ? { ok: true, value: copy(found) } : { ok: false, error: 'not-found' };
    },
  };
}

export const planGroupsService = createPlanGroupsMock();
