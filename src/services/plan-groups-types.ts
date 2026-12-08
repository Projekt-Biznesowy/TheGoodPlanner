import type { GroupKind } from '@/services/group-changes-types';

/**
 * Contract of the plan-groups service behind the group choice at sign-up and the sign-up field list:
 * the cohorts of the imported plan and the student groups of each cohort.
 * The mock in `plan-groups-mock.ts` serves groups read from the plan files in `src/fixtures/plans`;
 * the backend replaces the mock behind `plan-groups.ts` with the groups created by the plan import.
 */

/** A cohort of the imported plan (`cohort`): one field of study, degree and semester or year. */
export interface CohortSummary {
  id: string;
  /** "Kierunek i rocznik" as shown to the student, e.g. "Informatyka, I st. sem. 1". */
  label: string;
}

/** A student group of a cohort (`student_group`). */
export interface CohortGroup {
  /** Short code, unique in the cohort, e.g. "GL3", "C2", "J1", "grupa 11". */
  code: string;
  kind: GroupKind;
  /** Name as written in the plan, e.g. "C2 (GL3+GL4)" or "grupa językowa J1 (mieszana)". */
  label: string;
  /**
   * Groups this one is made of or belongs to, e.g. ["GL3", "GL4"] for "C2 (GL3+GL4)".
   * Empty when any student of the cohort can be in it.
   */
  parentCodes: string[];
}

export interface CohortGroups {
  cohort: CohortSummary;
  groups: CohortGroup[];
}

export type PlanGroupsError = 'unavailable' | 'not-found';

export type PlanGroupsResult<T> = { ok: true; value: T } | { ok: false; error: PlanGroupsError };

export interface PlanGroupsService {
  /** Cohorts that have an imported plan, in plan order. */
  listCohorts(): Promise<PlanGroupsResult<CohortSummary[]>>;
  /** Groups of one cohort; `not-found` when the cohort has no imported plan. */
  cohortGroups(cohortId: string): Promise<PlanGroupsResult<CohortGroups>>;
}
