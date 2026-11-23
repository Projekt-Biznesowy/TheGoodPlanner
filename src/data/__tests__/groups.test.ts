import { describe, expect, test } from '@jest/globals';

import {
  choiceSummary,
  DEAN_GROUPS,
  exerciseCodes,
  FIELDS,
  groupsHeader,
  INITIAL_CHOICE,
  initialGroupField,
  labCodes,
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
  test('sign-up and group choice offer the same list', () => {
    expect(FIELDS).toEqual(['Informatyka, I st., rok 2', 'Informatyka, I st., rok 1', 'Teleinformatyka, I st., rok 2']);
  });

  test('every field picked at sign-up carries over to the group choice', () => {
    for (const field of FIELDS) {
      expect(initialGroupField(field)).toBe(field);
    }
  });

  test('falls back to the first field when there is none', () => {
    expect(initialGroupField(null)).toBe(FIELDS[0]);
    expect(initialGroupField('Inny kierunek')).toBe(FIELDS[0]);
  });
});
