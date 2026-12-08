import type { GroupChoice } from '@/data/groups';
import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import type { ScheduleDay } from '@/data/mock-schedule';
import { type SemesterCalendar, WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { addDays, currentWeekMonday, dayOffLabel } from '@/data/semester';
import { studentPlanTemplate } from '@/data/student-plan';
import { parseSeededToken } from '@/services/auth-mock';
import { type MockDirectory, mockDirectory } from '@/services/mock-directory';
import type { ClassType, PlanOccurrence } from '@/services/plan-types';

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

const ROOM_CHANGE_TYPES: ClassType[] = ['LAB', 'EXERCISE', 'PROJECT'];
const SAMPLE_ROOM = '3.12';

/**
 * Two demo changes on the plan-file week, as before SCRUM-87: from today in the current week the first lab /
 * exercise / project in a room moves to s. 3.12 and the first lecture is cancelled. Days off are skipped.
 * They go away once the backend sends the real plan with its changes.
 */
export function withSampleChanges(
  occurrences: readonly PlanOccurrence[],
  today: string,
  calendar: SemesterCalendar = WINTER_SEMESTER_2026,
): PlanOccurrence[] {
  const weekEnd = addDays(currentWeekMonday(calendar, today), 7);
  const ahead = occurrences.filter(
    (item) =>
      item.date >= today && item.date < weekEnd && item.status !== 'CANCELLED' && dayOffLabel(calendar, item.date) === null,
  );
  const moved = ahead.find(
    (item) => ROOM_CHANGE_TYPES.includes(item.kind) && item.deliveryMode === 'IN_PERSON' && item.roomCode !== '',
  );
  const cancelled = ahead.find((item) => item.kind === 'LECTURE' && item.id !== moved?.id);

  return occurrences.map((item) => {
    if (item === moved) {
      return {
        ...item,
        roomCode: SAMPLE_ROOM,
        status: 'CHANGED',
        changeNotice: {
          id: `notice-${item.id}`,
          kind: 'ROOM_CHANGE',
          scope: 'OCCURRENCE',
          comment: `Sala zmieniona: ${item.roomCode} → ${SAMPLE_ROOM}`,
        },
      };
    }
    if (item === cancelled) {
      return {
        ...item,
        status: 'CANCELLED',
        changeNotice: { id: `notice-${item.id}`, kind: 'CANCELLATION', scope: 'OCCURRENCE', comment: 'Odwołane przez prowadzącego' },
      };
    }
    return item;
  });
}

/** The sample changes for an account with plan-file groups; other accounts get their occurrences back unchanged. */
export function sampleChangesForToken(
  token: string,
  occurrences: PlanOccurrence[],
  today: string,
  directory: MockDirectory = mockDirectory,
): PlanOccurrence[] {
  return studentDaysForToken(token, directory) ? withSampleChanges(occurrences, today) : occurrences;
}
