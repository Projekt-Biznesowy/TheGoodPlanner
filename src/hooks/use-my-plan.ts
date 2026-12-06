import { useMemo } from 'react';

import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import { SCHEDULE_DAYS, type ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { datedWeek } from '@/data/plan-week';
import { applyChange } from '@/data/schedule-changes';
import { localIsoDate } from '@/data/semester';
import { sampleChanges, studentPlanTemplate } from '@/data/student-plan';
import { useSession } from '@/state/session';
import { useSchedule } from '@/state/schedule-store';

interface MyPlan {
  /** The live week, with lecturers' changes. */
  days: ScheduleDay[];
  /** The series every other week repeats. */
  series: ScheduleDay[];
  /** The plan without any changes, for the week browser and `.ics`. */
  base: ScheduleDay[];
  weekMonday: string;
  /** True when the plan comes from the plan file of the student's groups (SCRUM-97 choice). */
  fromFile: boolean;
}

/**
 * The student's plan: built from the PK plan file for an account whose groups were picked from the plan,
 * otherwise the shared demo plan with the lecturers' changes.
 */
export function useMyPlan(): MyPlan {
  const { days, series, weekMonday } = useSchedule();
  const { user } = useSession();
  const choice = user?.groups?.plan;

  return useMemo(() => {
    const rows = choice ? MOCK_PLAN_CLASSES[choice.cohortId] : undefined;
    if (!choice || !rows) {
      return { days, series, base: SCHEDULE_DAYS, weekMonday, fromFile: false };
    }
    const cohortGroups = MOCK_PLAN_COHORTS.find((item) => item.cohort.id === choice.cohortId)?.groups ?? [];
    const template = studentPlanTemplate({
      cohortId: choice.cohortId,
      rows,
      cohortGroups,
      picked: choice.groups,
      calendar: WINTER_SEMESTER_2026,
    });
    const week = datedWeek(template, WINTER_SEMESTER_2026, weekMonday);
    const live = sampleChanges(week, localIsoDate(new Date())).reduce(applyChange, week);
    return { days: live, series: template, base: template, weekMonday, fromFile: true };
  }, [choice, days, series, weekMonday]);
}
