import type { GroupChoice } from '@/data/groups';
import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import type { ScheduleDay } from '@/data/mock-schedule';
import { type SemesterCalendar, WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { addDays, currentWeekMonday, dayOffLabel } from '@/data/semester';
import { studentPlanTemplate } from '@/data/student-plan';
import { parseSeededToken } from '@/services/auth-mock';
import { type MockDirectory, mockDirectory } from '@/services/mock-directory';
import type { ClassType, CohortInfo, GroupChoiceCodes, PlanOccurrence } from '@/services/plan-types';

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

/** The groups of the account behind a mock token when they were picked from a cohort of the plan files, else null. */
function planChoiceForToken(token: string, directory: MockDirectory): GroupChoice | null {
  const userId = parseSeededToken(token)?.userId;
  const choice = userId ? directory.accounts().find((candidate) => candidate.id === userId)?.groups : undefined;
  return choice?.plan && MOCK_PLAN_CLASSES[choice.plan.cohortId] ? choice : null;
}

/** The plan-file week of the account behind a mock token, or null for the demo plan. */
export function studentDaysForToken(token: string, directory: MockDirectory = mockDirectory): ScheduleDay[] | null {
  return studentDaysForChoice(planChoiceForToken(token, directory));
}

const ROMAN_YEARS: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5 };

/**
 * The plan cohort as the contract's `CohortInfo`, read from its label ("Informatyka, II st. sem. 2 CY",
 * "Matematyka Stosowana, I st. ROK II": a winter-semester year N is semester 2N - 1). The plan files name no faculty.
 */
function cohortInfo(id: string, label: string): CohortInfo {
  const [fieldName, rest = ''] = label.split(/,\s*/, 2);
  const semester = rest.match(/sem\.\s*(\d+)\s*(.*)$/);
  const year = rest.match(/ROK\s+([IVX]+)/);
  const years = id.match(/(\d{4})-(\d{4})/);
  return {
    id,
    facultyCode: '',
    fieldName,
    degree: /\bII st\./.test(rest) ? 'SECOND' : 'FIRST',
    studyMode: 'FULL_TIME',
    academicYear: years ? `${years[1]}/${years[2]}` : '',
    semester: semester ? Number(semester[1]) : year ? 2 * (ROMAN_YEARS[year[1]] ?? 1) - 1 : 1,
    specialization: semester?.[2].trim() || null,
  };
}

/** The cohort and group codes of a plan-file account, as `GET /plans/my` sends them, or null for the demo plan. */
export function studentProfileForToken(
  token: string,
  directory: MockDirectory = mockDirectory,
): { cohort: CohortInfo; groups: GroupChoiceCodes } | null {
  const choice = planChoiceForToken(token, directory);
  const plan = choice?.plan;
  const cohort = plan ? MOCK_PLAN_COHORTS.find((item) => item.cohort.id === plan.cohortId)?.cohort : undefined;
  if (!choice || !plan || !cohort) {
    return null;
  }
  return {
    cohort: cohortInfo(cohort.id, cohort.label),
    groups: {
      deanGroup: choice.deanGroup,
      labGroup: choice.lab || null,
      exerciseGroup: choice.exercise || null,
      languageGroup: plan.groups.find((group) => group.kind === 'language')?.code ?? null,
    },
  };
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
    (item) =>
      ROOM_CHANGE_TYPES.includes(item.kind) &&
      item.deliveryMode === 'IN_PERSON' &&
      item.roomCode !== '' &&
      item.roomCode !== SAMPLE_ROOM,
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
  calendar: SemesterCalendar = WINTER_SEMESTER_2026,
  directory: MockDirectory = mockDirectory,
): PlanOccurrence[] {
  return planChoiceForToken(token, directory) ? withSampleChanges(occurrences, today, calendar) : occurrences;
}
