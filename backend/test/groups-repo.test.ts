import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { hashPassword } from '../src/accounts/password.ts';
import { createGroupsRepo } from '../src/groups/groups-repo.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

async function createUser(
  pool: Pool,
  email: string,
  baseRole: 'student' | 'lecturer' = 'student',
): Promise<string> {
  const passwordHash = await hashPassword('TestPassword123!');
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
     VALUES ($1, $2, $3, now())
     RETURNING id`,
    [email, passwordHash, baseRole],
  );
  return rows[0].id;
}

async function seedScheduleStructure(pool: Pool) {
  const { rows: facultyRows } = await pool.query<{ id: string }>(
    `INSERT INTO faculty (code, name)
     VALUES ('WIiM', 'Wydział Informatyki i Matematyki')
     RETURNING id`,
  );
  const { rows: fieldRows } = await pool.query<{ id: string }>(
    `INSERT INTO field_of_study (faculty_id, name, degree, study_mode)
     VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME')
     RETURNING id`,
    [facultyRows[0].id],
  );
  const { rows: cohortRows } = await pool.query<{ id: string }>(
    `INSERT INTO cohort (field_of_study_id, academic_year, semester, plan_version, plan_hash)
     VALUES ($1, '2026/2027', 3, 4, 'sha256:testplanhash')
     RETURNING id`,
    [fieldRows[0].id],
  );
  const { rows: otherCohortRows } = await pool.query<{ id: string }>(
    `INSERT INTO cohort (field_of_study_id, academic_year, semester, plan_version, plan_hash)
     VALUES ($1, '2026/2027', 1, 0, NULL)
     RETURNING id`,
    [fieldRows[0].id],
  );

  const cohortId = cohortRows[0].id;
  const otherCohortId = otherCohortRows[0].id;

  const insertGroup = async (
    targetCohortId: string,
    code: string,
    kind: string,
    parentGroupId: string | null = null,
  ) => {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO student_group (cohort_id, parent_group_id, code, kind)
       VALUES ($1, $2, $3, $4::group_kind)
       RETURNING id`,
      [targetCohortId, parentGroupId, code, kind],
    );
    return rows[0].id;
  };

  const gl1Id = await insertGroup(cohortId, 'GL1', 'DEAN');
  const gl2Id = await insertGroup(cohortId, 'GL2', 'DEAN');
  const l1Id = await insertGroup(cohortId, 'L1', 'LAB', gl1Id);
  const l3Id = await insertGroup(cohortId, 'L3', 'LAB', gl1Id);
  const l5Id = await insertGroup(cohortId, 'L5', 'LAB', gl2Id);
  const c2Id = await insertGroup(cohortId, 'C2', 'EXERCISE', gl1Id);
  const combinedExerciseId = await insertGroup(cohortId, 'C2 (GL3+GL4)', 'EXERCISE', null);
  const j1Id = await insertGroup(cohortId, 'J1', 'LANGUAGE', null);
  const otherCohortDeanId = await insertGroup(otherCohortId, 'GL1', 'DEAN');
  const otherCohortLabId = await insertGroup(otherCohortId, 'L1', 'LAB', otherCohortDeanId);

  return {
    cohortId,
    otherCohortId,
    gl1Id,
    gl2Id,
    l1Id,
    l3Id,
    l5Id,
    c2Id,
    combinedExerciseId,
    j1Id,
    otherCohortDeanId,
    otherCohortLabId,
  };
}

test('listGroups returns cohort groups with parent links, member counts, filters, and caller cohort fallback', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const repo = createGroupsRepo(pool);
  const seeded = await seedScheduleStructure(pool);
  const aliceId = await createUser(pool, 'alice@student.pk.edu.pl');
  const bobId = await createUser(pool, 'bob@student.pk.edu.pl');

  await repo.saveMyGroups({
    userId: aliceId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    labGroupId: seeded.l3Id,
    exerciseGroupId: seeded.c2Id,
    languageGroupId: seeded.j1Id,
  });

  const allRes = await repo.listGroups({
    callerUserId: bobId,
    cohortId: seeded.cohortId,
  });
  assert.equal(allRes.ok, true);
  if (!allRes.ok) return;
  assert.equal(allRes.cohortId, seeded.cohortId);
  assert.equal(allRes.groups.length, 8);

  const l3 = allRes.groups.find((g) => g.code === 'L3');
  assert.deepEqual(l3, {
    id: seeded.l3Id,
    code: 'L3',
    kind: 'LAB',
    name: 'Laboratorium L3',
    parentGroupId: seeded.gl1Id,
    parentCode: 'GL1',
    size: 1,
    capacity: null,
    full: false,
  });

  const l1 = allRes.groups.find((g) => g.code === 'L1');
  assert.equal(l1?.size, 0);

  const labUnderGl1 = await repo.listGroups({
    callerUserId: bobId,
    cohortId: seeded.cohortId,
    kind: 'LAB',
    parentGroupId: seeded.gl1Id,
  });
  assert.equal(labUnderGl1.ok, true);
  if (labUnderGl1.ok) {
    assert.deepEqual(
      labUnderGl1.groups.map((g) => g.code),
      ['L1', 'L3'],
    );
  }

  const fallbackRes = await repo.listGroups({ callerUserId: aliceId });
  assert.equal(fallbackRes.ok, true);
  if (fallbackRes.ok) {
    assert.equal(fallbackRes.cohortId, seeded.cohortId);
    assert.equal(fallbackRes.groups.length, 8);
  }

  const bobNoCohortRes = await repo.listGroups({ callerUserId: bobId });
  assert.deepEqual(bobNoCohortRes, { ok: false, error: 'invalid-input' });

  const missingCohortRes = await repo.listGroups({
    callerUserId: bobId,
    cohortId: '99999999-9999-4999-8999-999999999999',
  });
  assert.deepEqual(missingCohortRes, { ok: false, error: 'not-found' });

  const emptyFilterRes = await repo.listGroups({
    callerUserId: bobId,
    cohortId: seeded.cohortId,
    kind: 'ELECTIVE',
  });
  assert.deepEqual(emptyFilterRes, {
    ok: true,
    cohortId: seeded.cohortId,
    groups: [],
  });

  const foreignParentRes = await repo.listGroups({
    callerUserId: bobId,
    cohortId: seeded.cohortId,
    parentGroupId: seeded.otherCohortDeanId,
  });
  assert.deepEqual(foreignParentRes, {
    ok: true,
    cohortId: seeded.cohortId,
    groups: [],
  });

  assert.deepEqual(
    allRes.groups.map((g) => `${g.kind}:${g.code}`),
    [
      'DEAN:GL1',
      'DEAN:GL2',
      'EXERCISE:C2',
      'EXERCISE:C2 (GL3+GL4)',
      'LAB:L1',
      'LAB:L3',
      'LAB:L5',
      'LANGUAGE:J1',
    ],
  );
});

test('saveMyGroups persists group_membership rows matching plan queries and handles empty plan hash', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const repo = createGroupsRepo(pool);
  const seeded = await seedScheduleStructure(pool);
  const uploaderId = await createUser(pool, 'admin@pk.edu.pl', 'lecturer');
  const studentId = await createUser(pool, 'student1@student.pk.edu.pl');
  const starostaId = await createUser(pool, 'starosta1@student.pk.edu.pl');

  const { rows: subjectRows } = await pool.query<{ id: string }>(
    `INSERT INTO subject (name, code) VALUES ('Bazy danych', 'BD') RETURNING id`,
  );
  const { rows: importRows } = await pool.query<{ id: string }>(
    `INSERT INTO plan_import (cohort_id, uploaded_by, status, file_name, file_size, file_sha256)
     VALUES ($1, $2, 'COMPLETED', 'plan.xlsx', 128, 'abc')
     RETURNING id`,
    [seeded.cohortId, uploaderId],
  );

  const insertSeries = async (groupId: string | null, classType: string, key: string) => {
    await pool.query(
      `INSERT INTO class_series (
         plan_import_id, cohort_id, subject_id, student_group_id,
         class_type, weekday, start_time, end_time, delivery_mode, recurrence, source_key
       ) VALUES ($1, $2, $3, $4, $5::class_type, 1, '08:00', '09:30', 'IN_PERSON', 'WEEKLY', $6)`,
      [importRows[0].id, seeded.cohortId, subjectRows[0].id, groupId, classType, key],
    );
  };

  await insertSeries(null, 'LECTURE', 'ALL');
  await insertSeries(seeded.gl1Id, 'LECTURE', 'GL1');
  await insertSeries(seeded.gl2Id, 'LECTURE', 'GL2');
  await insertSeries(seeded.l1Id, 'LAB', 'L1');
  await insertSeries(seeded.l3Id, 'LAB', 'L3');
  await insertSeries(seeded.c2Id, 'EXERCISE', 'C2');

  const saveRes = await repo.saveMyGroups({
    userId: studentId.toUpperCase(),
    role: 'student',
    cohortId: seeded.cohortId.toUpperCase(),
    deanGroupId: seeded.gl1Id.toUpperCase(),
    labGroupId: seeded.l3Id.toUpperCase(),
    exerciseGroupId: seeded.c2Id.toUpperCase(),
    languageGroupId: null,
  });

  assert.deepEqual(saveRes, {
    ok: true,
    choice: {
      deanGroup: 'GL1',
      labGroup: 'L3',
      exerciseGroup: 'C2',
      languageGroup: null,
    },
    planVersion: 4,
    planHash: 'sha256:testplanhash',
  });

  const uppercaseListRes = await repo.listGroups({
    callerUserId: studentId.toUpperCase(),
    cohortId: seeded.cohortId.toUpperCase(),
    parentGroupId: seeded.gl1Id.toUpperCase(),
  });
  assert.equal(uppercaseListRes.ok, true);
  if (uppercaseListRes.ok) {
    assert.equal(uppercaseListRes.cohortId, seeded.cohortId);
    assert.deepEqual(
      uppercaseListRes.groups.map((g) => g.code),
      ['C2', 'L1', 'L3'],
    );
  }

  const { rows: matchedSeries } = await pool.query<{ source_key: string }>(
    `SELECT DISTINCT cs.source_key
     FROM class_series cs
     WHERE cs.cohort_id = $1
       AND (
         cs.student_group_id IS NULL
         OR cs.student_group_id IN (
           SELECT gm.student_group_id
           FROM group_membership gm
           WHERE gm.user_id = $2
             AND gm.cohort_id = cs.cohort_id
         )
       )
     ORDER BY cs.source_key`,
    [seeded.cohortId, studentId],
  );
  assert.deepEqual(
    matchedSeries.map((r) => r.source_key),
    ['ALL', 'C2', 'GL1', 'L3'],
  );

  const deanOnlyNullHashRes = await repo.saveMyGroups({
    userId: starostaId,
    role: 'starosta',
    cohortId: seeded.otherCohortId,
    deanGroupId: seeded.otherCohortDeanId,
  });
  assert.deepEqual(deanOnlyNullHashRes, {
    ok: true,
    choice: {
      deanGroup: 'GL1',
      labGroup: null,
      exerciseGroup: null,
      languageGroup: null,
    },
    planVersion: 0,
    planHash: 'sha256:empty',
  });
});

test('saveMyGroups enforces one-time choice sequentially, concurrently across cohorts, and via permissions', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const repo = createGroupsRepo(pool);
  const seeded = await seedScheduleStructure(pool);
  const studentId = await createUser(pool, 'concurrent@student.pk.edu.pl');
  const lecturerId = await createUser(pool, 'lect@pk.edu.pl', 'lecturer');

  const [first, second] = await Promise.all([
    repo.saveMyGroups({
      userId: studentId,
      role: 'student',
      cohortId: seeded.cohortId,
      deanGroupId: seeded.gl1Id,
      labGroupId: seeded.l3Id,
    }),
    repo.saveMyGroups({
      userId: studentId,
      role: 'student',
      cohortId: seeded.otherCohortId,
      deanGroupId: seeded.otherCohortDeanId,
    }),
  ]);

  const outcomes = [first, second];
  const successes = outcomes.filter((r) => r.ok);
  const conflicts = outcomes.filter((r) => !r.ok && r.error === 'already-chosen');
  assert.equal(successes.length, 1);
  assert.equal(conflicts.length, 1);

  const sequentialRepeat = await repo.saveMyGroups({
    userId: studentId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl2Id,
  });
  assert.deepEqual(sequentialRepeat, { ok: false, error: 'already-chosen' });

  const lecturerAttempt = await repo.saveMyGroups({
    userId: lecturerId,
    role: 'lecturer',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
  });
  assert.deepEqual(lecturerAttempt, { ok: false, error: 'forbidden' });

  const adminAttempt = await repo.saveMyGroups({
    userId: lecturerId,
    role: 'admin',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
  });
  assert.deepEqual(adminAttempt, { ok: false, error: 'forbidden' });

  const missingUserAttempt = await repo.saveMyGroups({
    userId: '99999999-9999-4999-8999-999999999999',
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
  });
  assert.deepEqual(missingUserAttempt, { ok: false, error: 'not-found' });
});

test('saveMyGroups rejects cross-cohort, wrong-kind, and wrong-parent selections while allowing null-parent subgroups', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const repo = createGroupsRepo(pool);
  const seeded = await seedScheduleStructure(pool);
  const studentId = await createUser(pool, 'validation@student.pk.edu.pl');

  const wrongCohort = await repo.saveMyGroups({
    userId: studentId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    labGroupId: seeded.otherCohortLabId,
  });
  assert.deepEqual(wrongCohort, { ok: false, error: 'invalid-input' });

  const wrongKind = await repo.saveMyGroups({
    userId: studentId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    labGroupId: seeded.c2Id,
  });
  assert.deepEqual(wrongKind, { ok: false, error: 'invalid-input' });

  const wrongParent = await repo.saveMyGroups({
    userId: studentId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    labGroupId: seeded.l5Id,
  });
  assert.deepEqual(wrongParent, { ok: false, error: 'invalid-input' });

  const missingGroup = await repo.saveMyGroups({
    userId: studentId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    labGroupId: '99999999-9999-4999-8999-999999999999',
  });
  assert.deepEqual(missingGroup, { ok: false, error: 'not-found' });

  const { rowCount: countAfterFailures } = await pool.query(
    'SELECT 1 FROM group_membership WHERE user_id = $1',
    [studentId],
  );
  assert.equal(countAfterFailures, 0);

  const nullParentSubgroups = await repo.saveMyGroups({
    userId: studentId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    exerciseGroupId: seeded.combinedExerciseId,
    languageGroupId: seeded.j1Id,
  });
  assert.deepEqual(nullParentSubgroups, {
    ok: true,
    choice: {
      deanGroup: 'GL1',
      labGroup: null,
      exerciseGroup: 'C2 (GL3+GL4)',
      languageGroup: 'J1',
    },
    planVersion: 4,
    planHash: 'sha256:testplanhash',
  });

  const peerId = await createUser(pool, 'peer@student.pk.edu.pl');
  const peerSave = await repo.saveMyGroups({
    userId: peerId,
    role: 'student',
    cohortId: seeded.cohortId,
    deanGroupId: seeded.gl1Id,
    languageGroupId: seeded.j1Id,
  });
  assert.equal(peerSave.ok, true);

  const afterPeerList = await repo.listGroups({
    callerUserId: studentId,
    cohortId: seeded.cohortId,
  });
  assert.equal(afterPeerList.ok, true);
  if (afterPeerList.ok) {
    assert.equal(afterPeerList.groups.find((g) => g.id === seeded.gl1Id)?.size, 2);
    assert.equal(afterPeerList.groups.find((g) => g.id === seeded.j1Id)?.size, 2);
    assert.equal(afterPeerList.groups.find((g) => g.id === seeded.combinedExerciseId)?.size, 1);
  }
});
