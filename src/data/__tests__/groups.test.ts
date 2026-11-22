import { describe, expect, test } from '@jest/globals';

import {
  choiceSummary,
  DEAN_GROUPS,
  exerciseCodes,
  GROUP_FIELDS,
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
    expect(INITIAL_CHOICE).toEqual({ field: GROUP_FIELDS[0], gl: 'GL1', lab: 'L3', cw: 'C2' });
  });

  test('switching the dean group moves lab and exercises to its first codes', () => {
    expect(selectDeanGroup(INITIAL_CHOICE, 'GL2')).toEqual({ ...INITIAL_CHOICE, gl: 'GL2', lab: 'L5', cw: 'C3' });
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

describe('initialGroupField', () => {
  test('keeps the field chosen at sign-up when the list has it', () => {
    expect(initialGroupField('Informatyka, I st., rok 1')).toBe('Informatyka, I st., rok 1');
  });

  test('falls back to the first field otherwise', () => {
    expect(initialGroupField('Inny kierunek')).toBe(GROUP_FIELDS[0]);
    expect(initialGroupField(null)).toBe(GROUP_FIELDS[0]);
  });
});
