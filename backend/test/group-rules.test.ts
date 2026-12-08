import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeGroupOccupancy,
  formatGroupDisplayName,
  GROUP_KINDS,
  isGroupKind,
  isUuid,
  toGroupInfo,
  validateGroupSelection,
  type StudentGroupRecord,
} from '../src/groups/group-rules.ts';

const COHORT_A = 'aaaaaaaa-1111-4111-8111-111111111101';
const COHORT_B = 'bbbbbbbb-1111-4111-8111-111111111102';
const GL1_ID = 'cccccccc-2222-4222-8222-222222222201';
const GL2_ID = 'dddddddd-2222-4222-8222-222222222202';
const L3_ID = 'eeeeeeee-2222-4222-8222-222222222203';
const L5_GL2_ID = 'ffffffff-2222-4222-8222-222222222204';
const C2_ID = '22222222-2222-4222-8222-222222222205';
const C_COMBINED_ID = '22222222-2222-4222-8222-222222222206';
const J1_ID = '22222222-2222-4222-8222-222222222207';
const OTHER_COHORT_DEAN_ID = '22222222-2222-4222-8222-222222222210';
const OTHER_COHORT_LAB_ID = '22222222-2222-4222-8222-222222222208';
const OTHER_COHORT_LANGUAGE_ID = '22222222-2222-4222-8222-222222222211';
const C5_GL2_ID = '22222222-2222-4222-8222-222222222212';
const ELECTIVE_ID = '22222222-2222-4222-8222-222222222209';

function buildGroupsMap(): Map<string, StudentGroupRecord> {
  const entries: StudentGroupRecord[] = [
    { id: GL1_ID, cohortId: COHORT_A, parentGroupId: null, code: 'GL1', kind: 'DEAN' },
    { id: GL2_ID, cohortId: COHORT_A, parentGroupId: null, code: 'GL2', kind: 'DEAN' },
    { id: L3_ID, cohortId: COHORT_A, parentGroupId: GL1_ID, code: 'L3', kind: 'LAB' },
    { id: L5_GL2_ID, cohortId: COHORT_A, parentGroupId: GL2_ID, code: 'L5', kind: 'LAB' },
    { id: C2_ID, cohortId: COHORT_A, parentGroupId: GL1_ID, code: 'C2', kind: 'EXERCISE' },
    { id: C5_GL2_ID, cohortId: COHORT_A, parentGroupId: GL2_ID, code: 'C5', kind: 'EXERCISE' },
    { id: C_COMBINED_ID, cohortId: COHORT_A, parentGroupId: null, code: 'C2 (GL3+GL4)', kind: 'EXERCISE' },
    { id: J1_ID, cohortId: COHORT_A, parentGroupId: null, code: 'J1', kind: 'LANGUAGE' },
    { id: OTHER_COHORT_DEAN_ID, cohortId: COHORT_B, parentGroupId: null, code: 'GL1', kind: 'DEAN' },
    { id: OTHER_COHORT_LAB_ID, cohortId: COHORT_B, parentGroupId: null, code: 'L1', kind: 'LAB' },
    { id: OTHER_COHORT_LANGUAGE_ID, cohortId: COHORT_B, parentGroupId: null, code: 'J1', kind: 'LANGUAGE' },
    { id: ELECTIVE_ID, cohortId: COHORT_A, parentGroupId: null, code: 'OB1', kind: 'ELECTIVE' },
  ];
  return new Map(entries.map((group) => [group.id, group]));
}

test('formatGroupDisplayName derives Polish display names for every group kind', () => {
  assert.equal(formatGroupDisplayName('DEAN', 'GL1'), 'Grupa dziekańska GL1');
  assert.equal(formatGroupDisplayName('LAB', 'L3'), 'Laboratorium L3');
  assert.equal(formatGroupDisplayName('EXERCISE', 'C2'), 'Ćwiczenia C2');
  assert.equal(formatGroupDisplayName('LANGUAGE', 'J1'), 'Grupa językowa J1');
  assert.equal(formatGroupDisplayName('ELECTIVE', 'OB1'), 'Grupa obieralna OB1');
  assert.equal(formatGroupDisplayName('OTHER', 'gr. 1'), 'Grupa gr. 1');
});

test('formatGroupDisplayName avoids duplicating group prefixes from imported codes and handles blanks', () => {
  assert.equal(
    formatGroupDisplayName('LANGUAGE', 'grupa językowa J1 (mieszana)'),
    'Grupa językowa J1 (mieszana)',
  );
  assert.equal(formatGroupDisplayName('LANGUAGE', 'Grupa językowa J2'), 'Grupa językowa J2');
  assert.equal(formatGroupDisplayName('ELECTIVE', 'grupa obieralna 1'), 'Grupa obieralna 1');
  assert.equal(formatGroupDisplayName('OTHER', 'grupa ochotników'), 'Grupa ochotników');
  assert.equal(formatGroupDisplayName('DEAN', '  GL2  '), 'Grupa dziekańska GL2');
  assert.equal(formatGroupDisplayName('LAB', '   '), 'Laboratorium');
});

test('computeGroupOccupancy returns null capacity and full false until capacity exists', () => {
  assert.deepEqual(computeGroupOccupancy(0), { size: 0, capacity: null, full: false });
  assert.deepEqual(computeGroupOccupancy(32, null), { size: 32, capacity: null, full: false });
  assert.deepEqual(computeGroupOccupancy(-5, null), { size: 0, capacity: null, full: false });
  assert.deepEqual(computeGroupOccupancy(15, 16), { size: 15, capacity: 16, full: false });
  assert.deepEqual(computeGroupOccupancy(16, 16), { size: 16, capacity: 16, full: true });
  assert.deepEqual(computeGroupOccupancy(18, 16), { size: 18, capacity: 16, full: true });
});

test('toGroupInfo builds a complete GroupInfo payload with parent fields', () => {
  assert.deepEqual(
    toGroupInfo({
      id: L3_ID,
      code: 'L3',
      kind: 'LAB',
      parentGroupId: GL1_ID,
      parentCode: 'GL1',
      size: 16,
      capacity: null,
    }),
    {
      id: L3_ID,
      code: 'L3',
      kind: 'LAB',
      name: 'Laboratorium L3',
      parentGroupId: GL1_ID,
      parentCode: 'GL1',
      size: 16,
      capacity: null,
      full: false,
    },
  );
});

test('isUuid and isGroupKind validate identifiers and enum literals strictly', () => {
  assert.equal(isUuid(COHORT_A), true);
  assert.equal(isUuid(COHORT_A.toUpperCase()), true);
  assert.equal(isUuid(` ${COHORT_A} `), false);
  assert.equal(isUuid('not-a-uuid'), false);
  assert.equal(isUuid(null), false);

  for (const kind of GROUP_KINDS) {
    assert.equal(isGroupKind(kind), true);
  }
  assert.equal(isGroupKind('dean'), false);
  assert.equal(isGroupKind('UNKNOWN'), false);
  assert.equal(isGroupKind(undefined), false);
});

test('validateGroupSelection accepts full selection, dean-only selection, and parentless subgroups', () => {
  const groups = buildGroupsMap();

  const fullResult = validateGroupSelection(
    {
      cohortId: COHORT_A,
      deanGroupId: GL1_ID,
      labGroupId: L3_ID,
      exerciseGroupId: C2_ID,
      languageGroupId: J1_ID,
    },
    groups,
  );
  assert.equal(fullResult.ok, true);
  if (fullResult.ok) {
    assert.deepEqual(fullResult.choice, {
      deanGroup: 'GL1',
      labGroup: 'L3',
      exerciseGroup: 'C2',
      languageGroup: 'J1',
    });
    assert.equal(fullResult.memberships.length, 4);
  }

  const deanOnlyResult = validateGroupSelection(
    {
      cohortId: COHORT_A,
      deanGroupId: GL1_ID,
    },
    groups,
  );
  assert.equal(deanOnlyResult.ok, true);
  if (deanOnlyResult.ok) {
    assert.deepEqual(deanOnlyResult.choice, {
      deanGroup: 'GL1',
      labGroup: null,
      exerciseGroup: null,
      languageGroup: null,
    });
    assert.equal(deanOnlyResult.memberships.length, 1);
  }

  const combinedExerciseResult = validateGroupSelection(
    {
      cohortId: COHORT_A,
      deanGroupId: GL1_ID,
      exerciseGroupId: C_COMBINED_ID,
    },
    groups,
  );
  assert.equal(combinedExerciseResult.ok, true);

  const uppercaseResult = validateGroupSelection(
    {
      cohortId: COHORT_A.toUpperCase(),
      deanGroupId: GL1_ID.toUpperCase(),
      labGroupId: L3_ID.toUpperCase(),
      exerciseGroupId: C2_ID.toUpperCase(),
      languageGroupId: J1_ID.toUpperCase(),
    },
    groups,
  );
  assert.equal(uppercaseResult.ok, true);
  if (uppercaseResult.ok) {
    assert.equal(uppercaseResult.memberships[0]?.cohortId, COHORT_A);
    assert.equal(uppercaseResult.memberships[1]?.studentGroupId, L3_ID);
  }
});

test('validateGroupSelection rejects malformed UUIDs, missing groups, wrong cohort, wrong kind, and wrong parent', () => {
  const groups = buildGroupsMap();

  assert.deepEqual(
    validateGroupSelection({ cohortId: 'bad-uuid', deanGroupId: GL1_ID }, groups),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, labGroupId: 'bad-uuid' },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: '99999999-9999-4999-8999-999999999999' },
      groups,
    ),
    { ok: false, error: 'not-found' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, labGroupId: OTHER_COHORT_LAB_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection({ cohortId: COHORT_A, deanGroupId: L3_ID }, groups),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, labGroupId: C2_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, languageGroupId: ELECTIVE_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, labGroupId: L5_GL2_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: OTHER_COHORT_DEAN_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, exerciseGroupId: C5_GL2_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      { cohortId: COHORT_A, deanGroupId: GL1_ID, languageGroupId: OTHER_COHORT_LANGUAGE_ID },
      groups,
    ),
    { ok: false, error: 'invalid-input' },
  );

  assert.deepEqual(
    validateGroupSelection(
      {
        cohortId: COHORT_A,
        deanGroupId: GL1_ID,
        exerciseGroupId: '99999999-9999-4999-8999-999999999999',
      },
      groups,
    ),
    { ok: false, error: 'not-found' },
  );

  assert.deepEqual(
    validateGroupSelection(
      {
        cohortId: COHORT_A,
        deanGroupId: GL1_ID,
        languageGroupId: '99999999-9999-4999-8999-999999999999',
      },
      groups,
    ),
    { ok: false, error: 'not-found' },
  );
});
