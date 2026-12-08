import type { GroupChoice } from '@/data/groups';
import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import type { ScheduleDay } from '@/data/mock-schedule';
import { type SemesterCalendar, WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { studentPlanTemplate } from '@/data/student-plan';
import { parseSeededToken } from '@/services/auth-mock';
import { type MockDirectory, mockDirectory } from '@/services/mock-directory';

/**
 * The student's week from the PK plan files for the plan mock (SCRUM-95): `createPlanMock` asks for it with the
 * token, as `GET /plans/my` finds the student by the token. Accounts whose groups were picked from the plan
 * (SCRUM-97 `GroupChoice.plan`) get the classes of their cohort and groups; the rest keep the demo plan.
 */

/** The plan-file week of these groups, or null when they are not groups of a cohort in the plan files. */
export function studentDaysForChoice(
  choice: GroupChoice | null | undefined,
  calendar: SemesterCalendar = WINTER_SEMESTER_2026,
): ScheduleDay[] | null {
  const plan = choice?.plan;
  const rows = plan ? MOCK_PLAN_CLASSES[plan.cohortId] : undefined;
  if (!plan || !rows) {
    return null;
  }
  const cohortGroups = MOCK_PLAN_COHORTS.find((item) => item.cohort.id === plan.cohortId)?.groups ?? [];
  return studentPlanTemplate({ cohortId: plan.cohortId, rows, cohortGroups, picked: plan.groups, calendar });
}

/** The plan-file week of the account behind a mock token, or null for the demo plan. */
export function studentDaysForToken(token: string, directory: MockDirectory = mockDirectory): ScheduleDay[] | null {
  const userId = parseSeededToken(token)?.userId;
  const account = userId ? directory.accounts().find((candidate) => candidate.id === userId) : undefined;
  return studentDaysForChoice(account?.groups);
}
