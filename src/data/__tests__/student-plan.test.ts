import { describe, expect, test } from '@jest/globals';

import type { PlanGroup } from '@/data/groups';
import { MOCK_PLAN_CLASSES } from '@/data/mock-plan-classes';
import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import type { ScheduleDay } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import { datedWeek } from '@/data/plan-week';
import { classKind, sampleChanges, studentPlanTemplate, takesPart } from '@/data/student-plan';

const calendar = WINTER_SEMESTER_2026;
const INF1 = 'inf-zima-2026-2027:i-st-sem-1';
const MAT1 = 'mat-zima-2026-2027:i-st-rok-i';
const MS4 = 'mat-stosowana-2026-2027:i-st-rok-iv';
const CY = 'inf-zima-2026-2027:ii-st-sem-2-cy';

function cohortGroups(cohortId: string) {
  return MOCK_PLAN_COHORTS.find((item) => item.cohort.id === cohortId)?.groups ?? [];
}

function picks(cohortId: string, codes: string[]): PlanGroup[] {
  return cohortGroups(cohortId)
    .filter((group) => codes.includes(group.code))
    .map(({ code, kind, label }) => ({ code, kind, label }));
}

function template(cohortId: string, codes: string[]): ScheduleDay[] {
  return studentPlanTemplate({
    cohortId,
    rows: MOCK_PLAN_CLASSES[cohortId],
    cohortGroups: cohortGroups(cohortId),
    picked: picks(cohortId, codes),
    calendar,
  });
}

const titles = (day: ScheduleDay) => day.classes.map((item) => `${item.startTime} ${item.title}`);
const onDate = (days: ScheduleDay[], date: string) => days.find((day) => day.date === date) as ScheduleDay;

describe('classKind', () => {
  test('plan kinds map to the card kinds; PE is left out', () => {
    const cases: [string, string | null, string, string | null][] = [
      ['W', null, 'Fizyka', 'lecture'],
      ['W/C', null, 'Fizyka', 'lecture'],
      ['W+L', null, 'Fizyka', 'lecture'],
      ['C', 'C2 (GL3+GL4)', 'Fizyka', 'exercise'],
      ['ćw', 'grupa 11', 'Analiza', 'exercise'],
      ['sem', '1', 'Seminarium dyplomowe', 'exercise'],
      ['L', 'GL3', 'Wstęp do informatyki', 'lab'],
      ['lab', 'L1', 'Excel', 'lab'],
      ['P', 'GL3', 'Projekt', 'project'],
      ['proj', '1', 'Projekt', 'project'],
      ['lek', '1', 'J. angielski', 'language'],
      ['C', 'grupa językowa J1 (mieszana)', 'Język obcy', 'language'],
      ['WF', 'gr. 1', 'Wychowanie fizyczne', null],
    ];
    for (const [kind, group, subject, expected] of cases) {
      expect(classKind(kind, group, subject)).toBe(expected);
    }
  });
});

describe('takesPart', () => {
  const inf = cohortGroups(INF1);
  const gl3 = picks(INF1, ['GL3', 'C2', 'J1']);

  test('whole-year classes and the picked groups', () => {
    expect(takesPart(null, inf, gl3)).toBe(true);
    expect(takesPart('cały rocznik / wskazani uczestnicy', inf, gl3)).toBe(true);
    expect(takesPart('GL3', inf, gl3)).toBe(true);
    expect(takesPart('C2 (GL3+GL4)', inf, gl3)).toBe(true);
    expect(takesPart('grupa językowa J1 (mieszana)', inf, gl3)).toBe(true);
  });

  test('other groups of the cohort, electives, volunteers and PE groups are not the student\'s', () => {
    expect(takesPart('GL4', inf, gl3)).toBe(false);
    expect(takesPart('C1 (GL1+GL2)', inf, gl3)).toBe(false);
    expect(takesPart('grupa językowa J2 (mieszana)', inf, gl3)).toBe(false);
    expect(takesPart('grupa obieralna 1', inf, gl3)).toBe(false);
    expect(takesPart('Grupa ochotników GL1–GL6', inf, gl3)).toBe(false);
    expect(takesPart('gr. 3', inf, gl3)).toBe(false);
  });

  test('a class of two groups belongs to both; labels that are no group of the cohort are for everyone', () => {
    const cy = cohortGroups(CY);
    expect(takesPart('CY_GL1 + CY_GL2', cy, picks(CY, ['CY_GL1']))).toBe(true);
    expect(takesPart('CY_GL1 + CY_GL2', cy, picks(CY, ['CY_GL3']))).toBe(false);
    expect(takesPart('CY + DS + SIRR', cy, picks(CY, ['CY_GL3']))).toBe(true);
    expect(takesPart('grupa 22 S', [], [])).toBe(true);
  });
});

describe('studentPlanTemplate', () => {
  const inf = template(INF1, ['GL3', 'C2', 'J1']);

  test('Monday to Friday with dates, even without classes on a day', () => {
    expect(inf.map((day) => [day.id, day.date, day.shortLabel])).toEqual([
      ['mon', '2026-11-09', 'Pn'],
      ['tue', '2026-11-10', 'Wt'],
      ['wed', '2026-11-11', 'Śr'],
      ['thu', '2026-11-12', 'Cz'],
      ['fri', '2026-11-13', 'Pt'],
    ]);
    expect(inf[3].classes).toEqual([]);
    expect(inf[4].classes).toEqual([]);
  });

  test('INF GL3, C2, J1: whole-year lectures online and only the classes of these groups', () => {
    expect(titles(inf[0])).toEqual([
      '11:00 Wstęp do informatyki',
      '12:45 Języki i paradygmaty programowania',
      '14:30 Algebra z geometrią',
      '16:15 Fizyka',
    ]);
    expect(inf[0].classes.every((item) => item.kind === 'lecture' && item.remote && item.room === 'online')).toBe(true);
    expect(titles(inf[1])).toEqual([
      '9:15 Logika dla inżynierów',
      '11:00 Logika dla inżynierów',
      '12:45 Fizyka',
      '19:45 Języki i paradygmaty programowania',
    ]);
    expect(titles(inf[2])).toEqual([
      '7:30 Analiza matematyczna',
      '9:15 Algebra z geometrią',
      '12:45 Analiza matematyczna',
      '14:30 Algebra z geometrią',
      '14:30 Język obcy',
      '19:45 Wstęp do informatyki',
    ]);
  });

  test('a class card gets the plan room, lecturer, kind, week rule and a stable id', () => {
    const fizyka = inf[1].classes[2];
    expect(fizyka).toEqual({
      id: `${INF1}#1-6`,
      startTime: '12:45',
      endTime: '14:15',
      kind: 'exercise',
      title: 'Fizyka',
      room: 's. P1',
      lecturer: 'Drożdż Stanisław',
      recurrence: 'weekly',
      dates: { except: ['2026-10-06'] },
    });
    const language = inf[2].classes[4];
    expect([language.kind, language.room, language.dates]).toEqual([
      'language',
      's. 150 SJO',
      { except: ['2026-10-07', '2026-10-14', '2026-10-21'] },
    ]);
  });

  test('week A and B and the dates left out reach the weeks of the semester', () => {
    const weekA = datedWeek(inf, calendar, '2026-12-07');
    const weekB = datedWeek(inf, calendar, '2026-12-14');
    expect(titles(onDate(weekA, '2026-12-09'))).toContain('9:15 Algebra z geometrią');
    expect(titles(onDate(weekB, '2026-12-16'))).not.toContain('9:15 Algebra z geometrią');
    expect(titles(onDate(datedWeek(inf, calendar, '2026-10-05'), '2026-10-06'))).not.toContain('12:45 Fizyka');
    expect(titles(onDate(datedWeek(inf, calendar, '2026-10-12'), '2026-10-13'))).toContain('12:45 Fizyka');
  });

  test('MAT grupa 11, L1 and language group 1: L2 and group 2 are left out, notes reach the card', () => {
    const mat = template(MAT1, ['grupa 11', 'L1', '1']);
    expect(titles(mat[2])).toEqual([
      '7:30 Technologie informacyjne',
      '11:00 Analiza mat. I',
      '12:45 Analiza mat. I',
      '14:30 J. angielski',
      '16:15 J. niemiecki',
    ]);
    expect(titles(mat[3])).toEqual(['7:30 Wstęp do matematyki', '9:15 Wstęp do matematyki', '15:15 Excel dla MFiE']);
    expect(mat[0].classes[0]).toEqual(
      expect.objectContaining({ room: 's. 1/15', dates: { everyOtherWeekFrom: '2026-10-05' }, note: 'co 2 tygodnie' }),
    );
    expect(mat[2].classes[4].note).toBe('osoby zapisane');
    expect(mat[4].classes[1].note).toBe('z przerwą 15 min.');
  });

  test('a cohort without groups shows all its classes', () => {
    expect(titles(template(MS4, [])[4])).toEqual(['8:00 Seminarium dyplomowe', '10:20 Seminarium dyplomowe']);
  });

  test('a class without a lecturer keeps an empty lecturer', () => {
    const ms1 = template('mat-stosowana-2026-2027:i-st-rok-i', ['grupa 11 S']);
    expect(ms1[0].classes.find((item) => item.title === 'Elementy Matematyki Praktycznej')).toEqual(
      expect.objectContaining({ startTime: '9:15', room: 's. S2', lecturer: '' }),
    );
  });
});

describe('sampleChanges', () => {
  const inf = template(INF1, ['GL3', 'C2', 'J1']);
  const week = datedWeek(inf, calendar, '2026-12-07');

  test('a room change on the first lab or exercise in a room and a cancelled first lecture', () => {
    expect(sampleChanges(week, '2026-12-06')).toEqual([
      { classId: `${INF1}#1-4`, kind: 'room', scope: 'occurrence', room: '3.12' },
      { classId: `${INF1}#0-0`, kind: 'cancellation', scope: 'occurrence' },
    ]);
  });

  test('only classes from today on, so the demo day shows them', () => {
    const changes = sampleChanges(week, '2026-12-09');
    const ids = changes.map((change) => change.classId);
    const wednesday = onDate(week, '2026-12-09').classes.map((item) => item.id);
    expect(ids.every((id) => wednesday.includes(id))).toBe(true);
    expect(changes.map((change) => change.kind)).toEqual(['room', 'cancellation']);
  });

  test('nothing when no class is left in the week', () => {
    expect(sampleChanges(week, '2026-12-12')).toEqual([]);
  });
});
