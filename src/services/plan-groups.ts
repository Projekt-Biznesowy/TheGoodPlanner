/**
 * Single plan-groups client entry point used by sign-up and the group choice.
 * Swap the mock export here when the backend provides the cohort and group list endpoints.
 */
export { planGroupsService } from '@/services/plan-groups-mock';
export type {
  CohortGroup,
  CohortGroups,
  CohortSummary,
  PlanGroupsResult,
  PlanGroupsService,
} from '@/services/plan-groups-types';
