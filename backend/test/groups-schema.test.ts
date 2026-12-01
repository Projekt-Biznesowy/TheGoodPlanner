import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createMigratedTestDatabase } from './support/test-db.ts';

async function rejects(pool: Pool, sql: string, params: unknown[], code: string) {
  await assert.rejects(pool.query(sql, params), (e: { code?: string }) => e.code === code);
}

async function setupCohortAndGroups(pool: Pool) {
  const { rows: f } = await pool.query<{ id: string }>(
    "INSERT INTO faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki') RETURNING id",
  );
  const { rows: fi } = await pool.query<{ id: string }>(
    "INSERT INTO field_of_study (faculty_id, name, degree, study_mode) VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME') RETURNING id",
    [f[0].id],
  );
  const { rows: c } = await pool.query<{ id: string }>(
    "INSERT INTO cohort (field_of_study_id, academic_year, semester) VALUES ($1, '2026/2027', 3) RETURNING id",
    [fi[0].id],
  );
  const { rows: c2 } = await pool.query<{ id: string }>(
    "INSERT INTO cohort (field_of_study_id, academic_year, semester) VALUES ($1, '2026/2027', 4) RETURNING id",
    [fi[0].id],
  );
  const cohortId = c[0].id;
  const otherCohortId = c2[0].id;
  const { rows: g1 } = await pool.query<{ id: string }>(
    "INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL1', 'DEAN') RETURNING id",
    [cohortId],
  );
  const { rows: g2 } = await pool.query<{ id: string }>(
    "INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL2', 'DEAN') RETURNING id",
    [cohortId],
  );
  const { rows: l1 } = await pool.query<{ id: string }>(
    "INSERT INTO student_group (cohort_id, parent_group_id, code, kind) VALUES ($1, $2, 'L1', 'LAB') RETURNING id",
    [cohortId, g1[0].id],
  );
  const { rows: otherGroup } = await pool.query<{ id: string }>(
    "INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL1', 'DEAN') RETURNING id",
    [otherCohortId],
  );
  const { rows: u } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('s@student.pk.edu.pl', 'h', 'student') RETURNING id",
  );
  return { cohortId, otherCohortId, gl1Id: g1[0].id, gl2Id: g2[0].id, l1Id: l1[0].id, otherCohortGroupId: otherGroup[0].id, userId: u[0].id };
}

test('migration creates group_membership, group_change_request, plan_entry', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('group_membership', 'group_change_request', 'plan_entry')`,
  );
  const names = rows.map((r: { table_name: string }) => r.table_name).sort();
  assert.deepEqual(names, ['group_change_request', 'group_membership', 'plan_entry']);
});

test('a student cannot belong to two groups of the same kind in the same cohort', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { cohortId, gl1Id, gl2Id, userId } = await setupCohortAndGroups(pool);
  await pool.query(
    "INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind) VALUES ($1, $2, $3, 'DEAN')",
    [userId, gl1Id, cohortId],
  );
  await rejects(
    pool,
    "INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind) VALUES ($1, $2, $3, 'DEAN')",
    [userId, gl2Id, cohortId],
    '23505',
  );
});

test('a student can belong to groups of different kinds in the same cohort', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { cohortId, gl1Id, l1Id, userId } = await setupCohortAndGroups(pool);
  await pool.query(
    "INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind) VALUES ($1, $2, $3, 'DEAN')",
    [userId, gl1Id, cohortId],
  );
  await pool.query(
    "INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind) VALUES ($1, $2, $3, 'LAB')",
    [userId, l1Id, cohortId],
  );
  const { rowCount } = await pool.query('SELECT 1 FROM group_membership WHERE user_id = $1', [userId]);
  assert.equal(rowCount, 2);
});

test('a group_membership with mismatched group_kind is rejected by composite FK', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { cohortId, gl1Id, userId } = await setupCohortAndGroups(pool);
  await rejects(
    pool,
    "INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind) VALUES ($1, $2, $3, 'LAB')",
    [userId, gl1Id, cohortId],
    '23503',
  );
});

test('a group_change_request with from_group_id = to_group_id is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { cohortId, gl1Id, userId } = await setupCohortAndGroups(pool);
  await rejects(
    pool,
    "INSERT INTO group_change_request (user_id, cohort_id, group_kind, from_group_id, to_group_id) VALUES ($1, $2, 'DEAN', $3, $3)",
    [userId, cohortId, gl1Id],
    '23514',
  );
});

test('a group_membership with a cohort_id different from the group cohort is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { otherCohortId, gl1Id, userId } = await setupCohortAndGroups(pool);
  await rejects(
    pool,
    "INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind) VALUES ($1, $2, $3, 'DEAN')",
    [userId, gl1Id, otherCohortId],
    '23503',
  );
});

test('a group_change_request across different group kinds or cohorts is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { cohortId, gl1Id, l1Id, otherCohortGroupId, userId } = await setupCohortAndGroups(pool);
  await rejects(
    pool,
    "INSERT INTO group_change_request (user_id, cohort_id, group_kind, from_group_id, to_group_id) VALUES ($1, $2, 'DEAN', $3, $4)",
    [userId, cohortId, gl1Id, l1Id],
    '23503',
  );
  await rejects(
    pool,
    "INSERT INTO group_change_request (user_id, cohort_id, group_kind, from_group_id, to_group_id) VALUES ($1, $2, 'DEAN', $3, $4)",
    [userId, cohortId, gl1Id, otherCohortGroupId],
    '23503',
  );
});

test('plan_entry enforces custom time range, entry_type consistency, and cascades on user delete', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { userId } = await setupCohortAndGroups(pool);

  await rejects(
    pool,
    `INSERT INTO plan_entry
       (user_id, entry_type, custom_title, custom_weekday, custom_start_time, custom_end_time)
     VALUES ($1, 'CUSTOM_CLASS', 'Konsultacje', 1, '12:00', '11:00')`,
    [userId],
    '23514',
  );
  await rejects(
    pool,
    `INSERT INTO plan_entry (user_id, entry_type) VALUES ($1, 'CUSTOM_CLASS')`,
    [userId],
    '23514',
  );
  await rejects(
    pool,
    `INSERT INTO plan_entry (user_id, entry_type, custom_title) VALUES ($1, 'ADDED_CLASS', 'X')`,
    [userId],
    '23514',
  );

  await pool.query(
    `INSERT INTO plan_entry
       (user_id, entry_type, custom_title, custom_weekday, custom_start_time, custom_end_time)
     VALUES ($1, 'CUSTOM_CLASS', 'Konsultacje', 1, '10:00', '11:00')`,
    [userId],
  );
  await pool.query('DELETE FROM app_user WHERE id = $1', [userId]);
  const { rowCount } = await pool.query('SELECT 1 FROM plan_entry WHERE user_id = $1', [userId]);
  assert.equal(rowCount, 0);
});
