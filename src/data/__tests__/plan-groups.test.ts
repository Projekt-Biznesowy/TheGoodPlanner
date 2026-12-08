import { describe, expect, test } from '@jest/globals';

import { type GroupChoice, choiceSummary, groupsHeader, samePlanGroups } from '@/data/groups';
import {
  choiceSections,
  initialCohortId,
  initialPicks,
  pickGroup,
  planChoice,
  planGroupDescription,
  planGroupName,
  sectionColumns,
  sectionTitle,
} from '@/data/plan-groups';
import type { CohortGroup, CohortSummary } from '@/services/plan-groups-types';

const INF1: CohortSummary = { id: 'inf:i-st-sem-1', label: 'Informatyka, I st. sem. 1' };

const INF_GROUPS: CohortGroup[] = [
  { code: 'GL1', kind: 'dean', label: 'GL1', parentCodes: [] },
  { code: 'GL2', kind: 'dean', label: 'GL2', parentCodes: [] },
  { code: 'GL3', kind: 'dean', label: 'GL3', parentCodes: [] },
  { code: 'GL4', kind: 'dean', label: 'GL4', parentCodes: [] },
  { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
  { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)', parentCodes: ['GL3', 'GL4'] },
  { code: 'C1 (GL3+GL2)', kind: 'language', label: 'poziom C1 · GL3 + GL2', parentCodes: ['GL3', 'GL2'] },
  { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)', parentCodes: [] },
  { code: 'J2', kind: 'language', label: 'grupa językowa J2 (mieszana)', parentCodes: [] },
];

const MAT_GROUPS: CohortGroup[] = [
  { code: 'grupa 11', kind: 'dean', label: 'grupa 11', parentCodes: [] },
  { code: 'L1', kind: 'lab', label: 'L1', parentCodes: ['grupa 11'] },
  { code: 'L2', kind: 'lab', label: 'L2', parentCodes: ['grupa 11'] },
  { code: '1', kind: 'language', label: '1', parentCodes: [] },
];

describe('initialPicks', () => {
  test('picks the first option of every section; the exercise group follows the GL group', () => {
    expect(initialPicks(INF_GROUPS)).toEqual({ dean: 'GL1', exercise: 'C1', language: 'J1' });
  });

  test('a single year group is picked, its labs are offered', () => {
    expect(initialPicks(MAT_GROUPS)).toEqual({ dean: 'grupa 11', lab: 'L1', language: '1' });
  });

  test('a cohort without groups has no picks', () => {
    expect(initialPicks([])).toEqual({});
  });
});

describe('choiceSections', () => {
  test('INF: GL to choose, exercises fixed by the GL, language groups for this GL', () => {
    const sections = choiceSections(INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'J1' });
    expect(sections.map((section) => [section.kind, section.options.map((group) => group.code), section.fixed])).toEqual([
      ['dean', ['GL1', 'GL2', 'GL3', 'GL4'], false],
      ['exercise', ['C2'], true],
      ['language', ['C1 (GL3+GL2)', 'J1', 'J2'], false],
    ]);
    expect(sections.map((section) => section.picked)).toEqual(['GL3', 'C2', 'J1']);
  });

  test('a GL outside a level group does not see it', () => {
    const sections = choiceSections(INF_GROUPS, { dean: 'GL1', exercise: 'C1', language: 'J1' });
    expect(sections[2].options.map((group) => group.code)).toEqual(['J1', 'J2']);
  });

  test('groups whose parents are not in the cohort are free to choose', () => {
    const sections = choiceSections(
      [
        { code: 'C1', kind: 'exercise', label: 'C1 (GL1+GL2)', parentCodes: ['GL1', 'GL2'] },
        { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)', parentCodes: ['GL3', 'GL4'] },
      ],
      {},
    );
    expect(sections).toEqual([
      expect.objectContaining({ kind: 'exercise', picked: 'C1', fixed: false }),
    ]);
    expect(sections[0].options).toHaveLength(2);
  });

  test('a cohort without groups has no sections', () => {
    expect(choiceSections([], {})).toEqual([]);
  });
});

describe('pickGroup', () => {
  test('changing the GL moves the exercise group and keeps a language group that still fits', () => {
    expect(pickGroup(INF_GROUPS, { dean: 'GL1', exercise: 'C1', language: 'J2' }, 'dean', 'GL4')).toEqual({
      dean: 'GL4',
      exercise: 'C2',
      language: 'J2',
    });
  });

  test('a language level group that no longer fits falls back to the first option', () => {
    expect(pickGroup(INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'C1 (GL3+GL2)' }, 'dean', 'GL1')).toEqual({
      dean: 'GL1',
      exercise: 'C1',
      language: 'J1',
    });
  });

  test('an unknown code is replaced by the first option', () => {
    expect(pickGroup(INF_GROUPS, initialPicks(INF_GROUPS), 'dean', 'GL9').dean).toBe('GL1');
  });
});

describe('planChoice', () => {
  test('INF: keeps the picked groups in plan order; the GL group is the dean group, there is no lab group', () => {
    const choice = planChoice(INF1, INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'J1' });
    expect(choice).toEqual({
      field: 'Informatyka, I st. sem. 1',
      deanGroup: 'GL3',
      lab: '',
      exercise: 'C2',
      plan: {
        cohortId: 'inf:i-st-sem-1',
        groups: [
          { code: 'GL3', kind: 'dean', label: 'GL3' },
          { code: 'C2', kind: 'exercise', label: 'C2 (GL3+GL4)' },
          { code: 'J1', kind: 'language', label: 'grupa językowa J1 (mieszana)' },
        ],
      },
    });
  });

  test('MAT: the year group fills the dean group', () => {
    const choice = planChoice({ id: 'mat:i', label: 'Matematyka, I st. ROK I' }, MAT_GROUPS, initialPicks(MAT_GROUPS));
    expect([choice.deanGroup, choice.lab, choice.exercise]).toEqual(['grupa 11', 'L1', '']);
  });

  test('a cohort without groups saves an empty plan choice', () => {
    const choice = planChoice({ id: 'mat:iv', label: 'Matematyka Stosowana, I st. ROK IV' }, [], {});
    expect(choice.plan).toEqual({ cohortId: 'mat:iv', groups: [] });
    expect(choice.deanGroup).toBe('');
  });
});

describe('texts for plan groups', () => {
  const choice = planChoice(INF1, INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'J1' });

  test('summary and plan header list the picked codes', () => {
    expect(choiceSummary(choice)).toBe('GL3, C2, J1');
    expect(groupsHeader(choice)).toBe('Z Twoich grup: GL3 · C2 · J1');
  });

  test('a choice without groups reads as the whole year', () => {
    const empty = planChoice({ id: 'x', label: 'X' }, [], {});
    expect(choiceSummary(empty)).toBe('cały rocznik');
    expect(groupsHeader(empty)).toBe('Z Twoich grup: cały rocznik');
  });

  test('group names and descriptions for the Grupa screen', () => {
    const [dean, exercise, language] = choice.plan!.groups;
    expect(planGroupName(dean)).toBe('Grupa dziekańska GL3');
    expect(planGroupName({ code: 'L1', kind: 'lab', label: 'L1' })).toBe('Grupa laboratoryjna L1');
    expect(planGroupName(exercise)).toBe('Ćwiczenia C2');
    expect(planGroupName(language)).toBe('Grupa językowa J1');
    expect(planGroupName({ code: 'grupa 11', kind: 'dean', label: 'grupa 11' })).toBe('Grupa dziekańska: grupa 11');
    expect(planGroupDescription(exercise)).toBe('W planie: C2 (GL3+GL4)');
  });
});

describe('samePlanGroups', () => {
  const base: GroupChoice = { field: 'F', deanGroup: 'GL3', lab: 'GL3', exercise: 'C2' };
  const withPlan = planChoice(INF1, INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'J1' });

  test('two choices without plan groups are the same', () => {
    expect(samePlanGroups(base, { ...base })).toBe(true);
  });

  test('a different language group is a different choice', () => {
    const other = planChoice(INF1, INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'J2' });
    expect(samePlanGroups(withPlan, other)).toBe(false);
    expect(samePlanGroups(withPlan, planChoice(INF1, INF_GROUPS, { dean: 'GL3', exercise: 'C2', language: 'J1' }))).toBe(
      true,
    );
    expect(samePlanGroups(base, withPlan)).toBe(false);
  });
});

describe('sectionTitle', () => {
  test('GL groups and MAT year groups are both titled as the dean group', () => {
    expect(sectionTitle('dean')).toBe('Grupa dziekańska');
    expect(sectionTitle('lab')).toBe('Grupa laboratoryjna');
  });
});

describe('sectionColumns', () => {
  test('short codes sit three in a row, fewer when there are fewer; long codes get a row each', () => {
    expect(sectionColumns(['GL1', 'GL2', 'GL3', 'GL4', 'GL5', 'GL6'])).toBe(3);
    expect(sectionColumns(['GL1', 'GL2'])).toBe(2);
    expect(sectionColumns(['B2', 'C1 (GL3+GL2)', 'J5'])).toBe(1);
  });

  test('codes of five or six characters sit at most two in a row, so they fit a 375 px screen', () => {
    expect(sectionColumns(['CY_GL1', 'CY_GL2', 'CY_GL3', 'CY_GL4'])).toBe(2);
    expect(sectionColumns(['CY_C1', 'CY_C2'])).toBe(2);
    expect(sectionColumns(['SIRR_C'])).toBe(1);
  });
});

describe('initialCohortId', () => {
  const cohorts = [INF1, { id: 'mat:i', label: 'Matematyka, I st. ROK I' }];

  test('the cohort picked at sign-up comes first', () => {
    expect(initialCohortId(cohorts, 'Matematyka, I st. ROK I')).toBe('mat:i');
  });

  test('an unknown or missing field falls back to the first cohort; no cohorts give null', () => {
    expect(initialCohortId(cohorts, 'Informatyka, I st., rok 2')).toBe('inf:i-st-sem-1');
    expect(initialCohortId(cohorts, null)).toBe('inf:i-st-sem-1');
    expect(initialCohortId([], 'X')).toBeNull();
  });
});
