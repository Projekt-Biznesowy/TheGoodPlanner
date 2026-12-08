import { describe, expect, test } from '@jest/globals';

import { type GroupChoice, INITIAL_CHOICE } from '@/data/groups';
import { planOccurrences } from '@/data/ics-export';
import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { mapOccurrencesToWeekDays } from '@/data/plan-mapper';
import { dayOffLabel, semesterMondays } from '@/data/semester';
import { studentPlanTemplate } from '@/data/student-plan';
import { createAuthMock, MOCK_VERIFICATION_CODE } from '@/services/auth-mock';
import { createMockDirectory, type DirectoryAccount } from '@/services/mock-directory';
import { createPlanMock } from '@/services/plan-mock';
import type { PlanOccurrence } from '@/services/plan-types';
import { sampleChangesForToken, studentDaysForToken, withSampleChanges } from '@/services/student-plan-mock';

const INF1 = 'inf-zima-2026-2027:i-st-sem-1';

const PLAN_GROUPS: GroupChoice = {
  field: 'Informatyka, I st. sem. 1',
  deanGroup: 'GL3',
  lab: '',
  exercise: 'C2',
  plan: {
    cohortId: INF1,
    groups: [
      { code: 'GL3', kind: 'dean', label: 'GL3' },
      { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)' },
      { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)' },
    ],
  },
};

function account(id: string, groups: GroupChoice | null): DirectoryAccount {
  return { id, name: id, email: `${id}@student.pk.edu.pl`, role: 'student', groups };
}

function directoryWith(accounts: DirectoryAccount[]) {
  const directory = createMockDirectory([]);
  directory.attachAccounts(() => accounts);
  return directory;
}

const expectedWeek = studentPlanTemplate({
  cohortId: INF1,
  rows: MOCK_PLAN_CLASSES[INF1],
  cohortGroups: MOCK_PLAN_COHORTS.find((item) => item.cohort.id === INF1)?.groups ?? [],
  picked: PLAN_GROUPS.plan!.groups,
  calendar: WINTER_SEMESTER_2026,
});

describe('studentDaysForToken', () => {
  const directory = directoryWith([
    account('u-9', PLAN_GROUPS),
    account('u-1', { ...INITIAL_CHOICE }),
    account('u-2', null),
    account('u-3', { ...PLAN_GROUPS, plan: { cohortId: 'inf:unknown', groups: [] } }),
  ]);

  test('a token of an account with groups from the plan gives the week of its cohort and groups', () => {
    expect(studentDaysForToken('mock-token-u-9-3', directory)).toEqual(expectedWeek);
    expect(studentDaysForToken('mock-token-demo-u-9-1', directory)).toEqual(expectedWeek);
  });

  test('demo groups, no groups, a cohort missing from the plan files and unknown tokens keep the demo plan', () => {
    expect(studentDaysForToken('mock-token-u-1-1', directory)).toBeNull();
    expect(studentDaysForToken('mock-token-u-2-1', directory)).toBeNull();
    expect(studentDaysForToken('mock-token-u-3-1', directory)).toBeNull();
    expect(studentDaysForToken('mock-token-u-404-1', directory)).toBeNull();
    expect(studentDaysForToken('tok-1', directory)).toBeNull();
  });
});

describe('plan mock with the plan of a signed-up student', () => {
  test('after the group choice the plan comes from the plan file, with the group on each class', async () => {
    const directory = createMockDirectory([]);
    const auth = createAuthMock({ delayMs: 0, directory, accounts: [] });
    const plans = createPlanMock({
      delayMs: 0,
      now: () => new Date('2026-11-09T09:00:00.000Z'),
      resolveStudentDays: (token) => studentDaysForToken(token, directory),
    });

    const signUp = { name: 'Ola Nowak', email: 'ola.nowak@student.pk.edu.pl', password: 'lokalne-haslo-123', field: null };
    await auth.signUp(signUp);
    const verified = await auth.verifyEmail({ email: signUp.email, code: MOCK_VERIFICATION_CODE, password: signUp.password });
    if (!verified.ok) {
      throw new Error('Expected a verified account');
    }
    const { token, user } = verified.session;
    await auth.saveGroupChoice(user.id, PLAN_GROUPS);

    const result = await plans.getMyPlan(token, { weekStart: '2026-11-09' });
    if (!result.ok || result.status !== 'ok') {
      throw new Error('Expected a plan');
    }
    const tuesday = result.data.occurrences.filter((occurrence) => occurrence.date === '2026-11-10');
    expect(tuesday.map((occurrence) => occurrence.seriesId)).toEqual(expectedWeek[1].classes.map((item) => item.id));
    expect(tuesday.find((occurrence) => occurrence.subjectName === 'Fizyka')?.groupLabel).toBe('C2');
  });
});

describe('.ics export of a plan-file account', () => {
  test('the exported meetings are exactly the occurrences of the plan mock, date rules and week A / B included', async () => {
    const directory = directoryWith([account('u-9', PLAN_GROUPS)]);
    const plans = createPlanMock({
      delayMs: 0,
      now: () => new Date('2026-11-09T09:00:00.000Z'),
      resolveStudentDays: (token) => studentDaysForToken(token, directory),
    });
    const result = await plans.getMyPlan('mock-token-u-9-1');
    if (!result.ok || result.status !== 'ok') {
      throw new Error('Expected a plan');
    }
    const { occurrences } = result.data;
    const semester = WINTER_SEMESTER_2026;

    // As the export sheet does: every week of the semester from the repository, no separate series.
    const week = semesterMondays(semester).flatMap((monday) => mapOccurrencesToWeekDays(occurrences, monday));
    const exported = planOccurrences({ week, base: [], calendar: semester });

    // The mock also lists meetings on days off; the screens and the export leave those days out.
    const key = (date: string, id: string) => `${date} ${id}`;
    const meetings = occurrences.filter((item) => item.status !== 'CANCELLED' && dayOffLabel(semester, item.date) === null);
    expect(exported.map((item) => key(item.date, item.classId)).sort()).toEqual(
      meetings.map((item) => key(item.date, item.id)).sort(),
    );

    // The template has classes that do not meet every week, so the check above covers them.
    const templateItems = expectedWeek.flatMap((day) => day.classes);
    expect(templateItems.some((item) => item.recurrence === 'weekA' || item.recurrence === 'weekB' || item.dates)).toBe(true);
    const teachingWeeks = semesterMondays(semester).length;
    const perSeries = new Map<string, number>();
    for (const item of occurrences) {
      perSeries.set(item.seriesId, (perSeries.get(item.seriesId) ?? 0) + 1);
    }
    expect([...perSeries.values()].some((count) => count < teachingWeeks / 2 + 1)).toBe(true);
  });
});

describe('sample changes of a plan-file account', () => {
  const directory = directoryWith([account('u-9', PLAN_GROUPS), account('u-1', { ...INITIAL_CHOICE })]);

  async function semesterOccurrences(): Promise<PlanOccurrence[]> {
    const plans = createPlanMock({
      delayMs: 0,
      now: () => new Date('2026-12-09T08:00:00.000Z'),
      resolveStudentDays: (token) => studentDaysForToken(token, directory),
    });
    const result = await plans.getMyPlan('mock-token-u-9-1');
    if (!result.ok || result.status !== 'ok') {
      throw new Error('Expected a plan');
    }
    return result.data.occurrences;
  }

  const roomKinds = ['LAB', 'EXERCISE', 'PROJECT'];
  const ahead = (item: PlanOccurrence, today: string) =>
    item.date >= today && item.date < '2026-12-14' && item.status !== 'CANCELLED';

  test('from today in the current week the first class in a room moves to s. 3.12 and the first lecture is cancelled', async () => {
    const occurrences = await semesterOccurrences();
    const changed = withSampleChanges(occurrences, '2026-12-09');

    const touched = changed.filter((item, index) => item !== occurrences[index]);
    expect(touched).toHaveLength(2);

    const movedIndex = changed.findIndex((item) => item.changeNotice?.kind === 'ROOM_CHANGE');
    const moved = changed[movedIndex];
    expect(moved.status).toBe('CHANGED');
    expect(moved.roomCode).toBe('3.12');
    expect(moved.changeNotice?.comment).toBe(`Sala zmieniona: ${occurrences[movedIndex].roomCode} → 3.12`);
    expect(roomKinds).toContain(moved.kind);
    expect(ahead(occurrences[movedIndex], '2026-12-09')).toBe(true);
    expect(
      occurrences
        .slice(0, movedIndex)
        .some((item) => ahead(item, '2026-12-09') && roomKinds.includes(item.kind) && item.deliveryMode === 'IN_PERSON'),
    ).toBe(false);

    const cancelledIndex = changed.findIndex((item) => item.changeNotice?.kind === 'CANCELLATION');
    const cancelled = changed[cancelledIndex];
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.kind).toBe('LECTURE');
    expect(cancelled.changeNotice?.comment).toBe('Odwołane przez prowadzącego');
    expect(ahead(occurrences[cancelledIndex], '2026-12-09')).toBe(true);
    expect(occurrences.slice(0, cancelledIndex).some((item) => ahead(item, '2026-12-09') && item.kind === 'LECTURE')).toBe(false);
  });

  test('a day off gets no sample change', async () => {
    const occurrences = await semesterOccurrences();
    const changed = withSampleChanges(occurrences, '2026-11-11');
    expect(changed.filter((item) => item.changeNotice).every((item) => item.date > '2026-11-11')).toBe(true);
  });

  test('only plan-file accounts get them', async () => {
    const occurrences = await semesterOccurrences();
    expect(sampleChangesForToken('mock-token-u-1-1', occurrences, '2026-12-09', directory)).toBe(occurrences);
    expect(sampleChangesForToken('mock-token-u-9-1', occurrences, '2026-12-09', directory)).toEqual(
      withSampleChanges(occurrences, '2026-12-09'),
    );
  });

  test('the plan mock applies them before the plan hash, so the version and the plan agree', async () => {
    const plans = createPlanMock({
      delayMs: 0,
      now: () => new Date('2026-12-09T08:00:00.000Z'),
      resolveStudentDays: (token) => studentDaysForToken(token, directory),
      adjustStudentOccurrences: (token, occurrences, today) => sampleChangesForToken(token, occurrences, today, directory),
    });
    const plan = await plans.getMyPlan('mock-token-u-9-1');
    const version = await plans.getPlanVersion('mock-token-u-9-1');
    if (!plan.ok || plan.status !== 'ok' || !version.ok) {
      throw new Error('Expected a plan');
    }
    expect(plan.data.occurrences.filter((item) => item.changeNotice)).toHaveLength(2);
    expect(version.planHash).toBe(plan.planHash);

    const withoutChanges = createPlanMock({
      delayMs: 0,
      now: () => new Date('2026-12-09T08:00:00.000Z'),
      resolveStudentDays: (token) => studentDaysForToken(token, directory),
    });
    const plain = await withoutChanges.getMyPlan('mock-token-u-9-1');
    if (!plain.ok || plain.status !== 'ok') {
      throw new Error('Expected a plan');
    }
    expect(plain.data.occurrences.filter((item) => item.changeNotice)).toHaveLength(0);
    expect(plain.planHash).not.toBe(plan.planHash);
  });
});
