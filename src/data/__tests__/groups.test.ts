import { describe, expect, test } from '@jest/globals';

import {
  choiceSummary,
  copyGroupChoice,
  DEAN_GROUPS,
  exerciseCodes,
  FIELDS,
  groupsHeader,
  INITIAL_CHOICE,
  labCodes,
  parseGroupChoice,
  selectDeanGroup,
} from '@/data/groups';

describe('group codes', () => {
  test('six dean groups', () => {
    expect(DEAN_GROUPS).toEqual(['GL1', 'GL2', 'GL3', 'GL4', 'GL5', 'GL6']);
  });

  test('lab subgroups are L(4n-3)..L(4n)', () => {
    expect(labCodes('GL1')).toEqual(['L1', 'L2', 'L3', 'L4']);
    expect(labCodes('GL3')).toEqual(['L9', 'L10', 'L11', 'L12']);
  });

  test('exercise groups are C(2n-1) and C(2n)', () => {
    expect(exerciseCodes('GL1')).toEqual(['C1', 'C2']);
    expect(exerciseCodes('GL3')).toEqual(['C5', 'C6']);
  });
});

describe('selectDeanGroup', () => {
  test('the prototype starts at GL1, L3, C2', () => {
    expect(INITIAL_CHOICE).toEqual({ field: FIELDS[0], deanGroup: 'GL1', lab: 'L3', exercise: 'C2' });
  });

  test('switching the dean group moves lab and exercises to its first codes', () => {
    expect(selectDeanGroup(INITIAL_CHOICE, 'GL2')).toEqual({ ...INITIAL_CHOICE, deanGroup: 'GL2', lab: 'L5', exercise: 'C3' });
  });

  test('picking the same dean group keeps lab and exercises', () => {
    expect(selectDeanGroup(INITIAL_CHOICE, 'GL1')).toEqual(INITIAL_CHOICE);
  });
});

describe('labels', () => {
  test('button summary', () => {
    expect(choiceSummary(INITIAL_CHOICE)).toBe('GL1, L3, C2');
  });

  test('plan header', () => {
    expect(groupsHeader(INITIAL_CHOICE)).toBe('Z Twoich grup: GL1 · lab L3');
  });
});

describe('fields of study', () => {
  test('demo accounts use these fields', () => {
    expect(FIELDS).toEqual(['Informatyka, I st., rok 2', 'Informatyka, I st., rok 1', 'Teleinformatyka, I st., rok 2']);
  });
});

describe('stored group choice', () => {
  const planChoice = {
    field: 'Informatyka, I st. sem. 1',
    deanGroup: 'GL3',
    lab: '',
    exercise: 'C2',
    plan: {
      cohortId: 'inf-1',
      groups: [
        { code: 'GL3', kind: 'dean' as const, label: 'GL3' },
        { code: 'C2', kind: 'exercise' as const, label: 'C2 (GL3+GL4)' },
      ],
    },
  };

  test('keeps the plan groups of a stored choice', () => {
    expect(parseGroupChoice(JSON.parse(JSON.stringify(planChoice)))).toEqual(planChoice);
  });

  test('accepts a cohort without exercises', () => {
    const noExercise = { field: 'Matematyka stosowana, I st. sem. 1', deanGroup: 'grupa 11 S', lab: '', exercise: '' };
    expect(parseGroupChoice(noExercise)).toEqual(noExercise);
  });

  test('accepts a cohort without groups', () => {
    const wholeYear = { ...planChoice, deanGroup: '', lab: '', exercise: '', plan: { cohortId: 'mat-1', groups: [] } };
    expect(parseGroupChoice(wholeYear)).toEqual(wholeYear);
  });

  test('rejects malformed choices', () => {
    expect(parseGroupChoice(null)).toBeNull();
    expect(parseGroupChoice({ field: 'x', deanGroup: 'GL1', lab: 'L1' })).toBeNull();
    expect(parseGroupChoice({ ...planChoice, plan: { cohortId: 'inf-1', groups: [{ code: 'GL3', kind: 'gym', label: 'GL3' }] } })).toBeNull();
  });

  test('copies the plan groups deeply', () => {
    const copy = copyGroupChoice(planChoice);
    expect(copy).toEqual(planChoice);
    copy.plan!.groups[0].code = 'GL4';
    expect(planChoice.plan.groups[0].code).toBe('GL3');
  });
});
