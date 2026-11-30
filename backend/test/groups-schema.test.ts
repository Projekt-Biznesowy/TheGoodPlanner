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
  const cohortId = c[0].id;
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
  const { rows: u } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('s@student.pk.edu.pl', 'h', 'student') RETURNING id",
  );
  return { cohortId, gl1Id: g1[0].id, gl2Id: g2[0].id, l1Id: l1[0].id, userId: u[0].id };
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
  const { gl1Id, userId } = await setupCohortAndGroups(pool);
  await rejects(
    pool,
    'INSERT INTO group_change_request (user_id, from_group_id, to_group_id) VALUES ($1, $2, $2)',
    [userId, gl1Id],
    '23514',
  );
});
