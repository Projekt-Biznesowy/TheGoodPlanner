import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { runMigrations } from '../scripts/migrate.ts';

const env = {
  PGHOST: process.env.PGHOST ?? '127.0.0.1',
  PGPORT: process.env.PGPORT ?? '54330',
  PGUSER: process.env.PGUSER ?? 'planner',
  PGPASSWORD: process.env.PGPASSWORD ?? 'planner-dev-only',
  PGDATABASE: 'postgres',
};

async function createThrowawayDatabase(t: { after: (fn: () => Promise<void>) => void }): Promise<Pool> {
  const admin = createPool(loadConfig(env).db);
  const name = `planner_test_${randomBytes(6).toString('hex')}`;
  try {
    await admin.query(`CREATE DATABASE ${name}`);
  } catch (error) {
    await admin.end();
    throw error;
  }
  const pool = createPool({ ...loadConfig(env).db, database: name });
  t.after(async () => {
    await pool.end();
    await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
    await admin.end();
  });
  return pool;
}

async function rejects(pool: Pool, sql: string, params: unknown[], code: string) {
  await assert.rejects(pool.query(sql, params), (e: { code?: string }) => e.code === code);
}

const insertUser = 'INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, $2, $3) RETURNING id';
const insertAssignment = 'INSERT INTO role_assignment (user_id, role) VALUES ($1, $2)';

test('migration creates app_user and role_assignment with the expected columns', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  const { rows } = await pool.query(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name IN ('app_user', 'role_assignment')`,
  );
  const columns = (table: string) =>
    rows.filter((r) => r.table_name === table).map((r) => r.column_name).sort();
  assert.deepEqual(columns('app_user'), [
    'base_role', 'created_at', 'email', 'id', 'password_hash', 'verified_at',
  ]);
  assert.deepEqual(columns('role_assignment'), [
    'active', 'assigned_by', 'created_at', 'id', 'role', 'scope', 'user_id',
  ]);
});

test('running migrations twice applies nothing the second time', async (t) => {
  const pool = await createThrowawayDatabase(t);
  assert.deepEqual(await runMigrations(pool), ['001_accounts.sql']);
  assert.deepEqual(await runMigrations(pool), []);
  const { rows } = await pool.query('SELECT name FROM schema_migration');
  assert.deepEqual(rows, [{ name: '001_accounts.sql' }]);
});

test('a duplicate e-mail in another letter case is rejected', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  await pool.query(insertUser, ['Jan@student.pk.edu.pl', 'h', 'student']);
  await rejects(pool, insertUser, ['jan@STUDENT.pk.edu.pl', 'h', 'student'], '23505');
});

test('a base role other than student or lecturer is rejected', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  await rejects(pool, insertUser, ['a@pk.edu.pl', 'h', 'admin'], '23514');
  await rejects(pool, insertUser, ['b@pk.edu.pl', 'h', 'starosta'], '23514');
});

test('a role assignment other than starosta or admin is rejected', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  const { rows } = await pool.query(insertUser, ['a@pk.edu.pl', 'h', 'lecturer']);
  await pool.query(insertAssignment, [rows[0].id, 'starosta']);
  await pool.query(insertAssignment, [rows[0].id, 'admin']);
  await rejects(pool, insertAssignment, [rows[0].id, 'student'], '23514');
  await rejects(pool, insertAssignment, [rows[0].id, 'owner'], '23514');
});

test('a role assignment for an unknown user is rejected', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  await rejects(pool, insertAssignment, ['00000000-0000-0000-0000-000000000000', 'admin'], '23503');
});

test('a new role assignment is active and a new user is unverified by default', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  const { rows } = await pool.query(insertUser, ['a@pk.edu.pl', 'h', 'student']);
  await pool.query(insertAssignment, [rows[0].id, 'starosta']);
  const user = await pool.query('SELECT verified_at, created_at FROM app_user');
  const assignment = await pool.query('SELECT active FROM role_assignment');
  assert.equal(user.rows[0].verified_at, null);
  assert.ok(user.rows[0].created_at instanceof Date);
  assert.equal(assignment.rows[0].active, true);
});

test('a second active identical role assignment is rejected but an inactive duplicate is allowed', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  const { rows } = await pool.query(insertUser, ['a@pk.edu.pl', 'h', 'student']);
  await pool.query(insertAssignment, [rows[0].id, 'starosta']);
  await rejects(pool, insertAssignment, [rows[0].id, 'starosta'], '23505');
  await pool.query('INSERT INTO role_assignment (user_id, role, active) VALUES ($1, $2, false)', [rows[0].id, 'starosta']);
  await pool.query('INSERT INTO role_assignment (user_id, role, active) VALUES ($1, $2, false)', [rows[0].id, 'starosta']);
});

test('deleting a user who assigned a role is rejected', async (t) => {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  const admin = await pool.query(insertUser, ['admin@pk.edu.pl', 'h', 'lecturer']);
  const user = await pool.query(insertUser, ['u@pk.edu.pl', 'h', 'student']);
  await pool.query('INSERT INTO role_assignment (user_id, role, assigned_by) VALUES ($1, $2, $3)', [user.rows[0].id, 'starosta', admin.rows[0].id]);
  await rejects(pool, 'DELETE FROM app_user WHERE id = $1', [admin.rows[0].id], '23503');
});
