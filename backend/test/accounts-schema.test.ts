import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { runner } from 'node-pg-migrate';
import type { Pool } from 'pg';
import {
  DEFAULT_MIGRATIONS_DIR,
  MIGRATIONS_TABLE,
  runMigrations,
  silentMigrationLogger,
} from '../scripts/migrate.ts';
import { createDeanGroup } from './support/groups.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

async function rejects(pool: Pool, sql: string, params: unknown[], code: string) {
  await assert.rejects(pool.query(sql, params), (e: { code?: string }) => e.code === code);
}

const insertUser = 'INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, $2, $3) RETURNING id';
const insertAssignment = 'INSERT INTO role_assignment (user_id, role) VALUES ($1, $2)';
const insertVerification = `INSERT INTO email_verification (user_id, purpose, code_hash, expires_at)
  VALUES ($1, $2, $3, now() + interval '15 minutes') RETURNING id`;
const codeHash = () => createHash('sha256').update(randomBytes(32)).digest();

test('migrations create all five accounts tables with the expected columns', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name IN ('app_user', 'email_domain_role', 'email_verification', 'session', 'role_assignment')`,
  );
  const columns = (table: string) =>
    rows.filter((r) => r.table_name === table).map((r) => r.column_name).sort();
  assert.deepEqual(columns('app_user'), [
    'base_role', 'created_at', 'email', 'email_verified_at', 'id', 'password_hash',
  ]);
  assert.deepEqual(columns('email_domain_role'), [
    'domain', 'id', 'role',
  ]);
  assert.deepEqual(columns('email_verification'), [
    'attempts', 'code_hash', 'created_at', 'expires_at', 'id', 'max_attempts', 'purpose', 'used_at', 'user_id',
  ]);
  assert.deepEqual(columns('session'), [
    'created_at', 'expires_at', 'id', 'last_used_at', 'revoked_at', 'token_hash', 'user_id',
  ]);
  assert.deepEqual(columns('role_assignment'), [
    'active', 'assigned_by', 'created_at', 'id', 'revoked_at', 'revoked_by', 'role', 'student_group_id', 'user_id',
  ]);
});

test('a duplicate e-mail and an uppercase, untrimmed, or blank e-mail are rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await pool.query(insertUser, ['jan@student.pk.edu.pl', 'h', 'student']);
  await rejects(pool, insertUser, ['jan@student.pk.edu.pl', 'h', 'student'], '23505');
  await rejects(pool, insertUser, ['Jan@student.pk.edu.pl', 'h', 'student'], '23514');
  await rejects(pool, insertUser, ['anna@STUDENT.pk.edu.pl', 'h', 'student'], '23514');
  await rejects(pool, insertUser, ['  anna@student.pk.edu.pl', 'h', 'student'], '23514');
  await rejects(pool, insertUser, ['anna@student.pk.edu.pl ', 'h', 'student'], '23514');
  await rejects(pool, insertUser, ['', 'h', 'student'], '23514');
  await rejects(pool, insertUser, ['   ', 'h', 'student'], '23514');
});

test('a base role other than student or lecturer is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await rejects(pool, insertUser, ['a@pk.edu.pl', 'h', 'admin'], '23514');
  await rejects(pool, insertUser, ['b@pk.edu.pl', 'h', 'starosta'], '23514');
});

test('a role assignment other than starosta or admin is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query(insertUser, ['a@pk.edu.pl', 'h', 'lecturer']);
  const { groupId } = await createDeanGroup(pool);
  await pool.query(
    'INSERT INTO role_assignment (user_id, role, student_group_id) VALUES ($1, $2, $3)',
    [rows[0].id, 'starosta', groupId],
  );
  await pool.query(insertAssignment, [rows[0].id, 'admin']);
  await rejects(pool, insertAssignment, [rows[0].id, 'student'], '23514');
  await rejects(pool, insertAssignment, [rows[0].id, 'owner'], '23514');
});

test('a role assignment for an unknown user is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await rejects(pool, insertAssignment, ['00000000-0000-0000-0000-000000000000', 'admin'], '23503');
});

test('a new role assignment is active and a new user is unverified by default', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query(insertUser, ['a@pk.edu.pl', 'h', 'student']);
  await pool.query(insertAssignment, [rows[0].id, 'admin']);
  const user = await pool.query('SELECT email_verified_at, created_at FROM app_user');
  const assignment = await pool.query('SELECT active FROM role_assignment');
  assert.equal(user.rows[0].email_verified_at, null);
  assert.ok(user.rows[0].created_at instanceof Date);
  assert.equal(assignment.rows[0].active, true);
});

test('a second active admin assignment is rejected but revoked duplicates are allowed', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query(insertUser, ['a@pk.edu.pl', 'h', 'student']);
  const revoked = 'INSERT INTO role_assignment (user_id, role, active, revoked_by, revoked_at) VALUES ($1, $2, false, $1, now())';
  await pool.query(insertAssignment, [rows[0].id, 'admin']);
  await rejects(pool, insertAssignment, [rows[0].id, 'admin'], '23505');
  await pool.query(revoked, [rows[0].id, 'admin']);
  await pool.query(revoked, [rows[0].id, 'admin']);
});

test('deleting a user who assigned a role is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const admin = await pool.query(insertUser, ['admin@pk.edu.pl', 'h', 'lecturer']);
  const user = await pool.query(insertUser, ['u@pk.edu.pl', 'h', 'student']);
  const { groupId } = await createDeanGroup(pool);
  await pool.query(
    'INSERT INTO role_assignment (user_id, role, student_group_id, assigned_by) VALUES ($1, $2, $3, $4)',
    [user.rows[0].id, 'starosta', groupId, admin.rows[0].id],
  );
  await rejects(pool, 'DELETE FROM app_user WHERE id = $1', [admin.rows[0].id], '23503');
});

test('email_domain_role is seeded with the three PK domains and enforces lowercase, uniqueness and valid roles', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query<{ domain: string; role: string }>(
    'SELECT domain, role FROM email_domain_role ORDER BY domain',
  );
  assert.deepEqual(rows, [
    { domain: 'doktorant.pk.edu.pl', role: 'student' },
    { domain: 'pk.edu.pl', role: 'lecturer' },
    { domain: 'student.pk.edu.pl', role: 'student' },
  ]);
  await rejects(pool, 'INSERT INTO email_domain_role (domain, role) VALUES ($1, $2)', ['pk.edu.pl', 'lecturer'], '23505');
  await rejects(pool, 'INSERT INTO email_domain_role (domain, role) VALUES ($1, $2)', ['Upper.pk.edu.pl', 'student'], '23514');
  await rejects(pool, 'INSERT INTO email_domain_role (domain, role) VALUES ($1, $2)', ['  trimmed.pk.edu.pl ', 'student'], '23514');
  await rejects(pool, 'INSERT INTO email_domain_role (domain, role) VALUES ($1, $2)', ['', 'student'], '23514');
  await rejects(pool, 'INSERT INTO email_domain_role (domain, role) VALUES ($1, $2)', ['staff.pk.edu.pl', 'admin'], '23514');
});

test('email_verification sets expected defaults and enforces purpose, code_hash, attempts, expiry and cascade delete', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows: users } = await pool.query<{ id: string }>(insertUser, ['jan@student.pk.edu.pl', 'h', 'student']);
  const userId = users[0]!.id;

  await pool.query(insertVerification, [userId, 'email_verify', codeHash()]);
  await pool.query(insertVerification, [userId, 'password_reset', codeHash()]);
  const { rows } = await pool.query<{ attempts: number; max_attempts: number; used_at: Date | null; created_at: Date }>(
    'SELECT attempts, max_attempts, used_at, created_at FROM email_verification ORDER BY created_at',
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0]!.attempts, 0);
  assert.equal(rows[0]!.max_attempts, 5);
  assert.equal(rows[0]!.used_at, null);
  assert.ok(rows[0]!.created_at instanceof Date);

  const indexes = await pool.query<{ indexname: string }>(
    "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'email_verification'",
  );
  assert.ok(indexes.rows.some((r) => r.indexname === 'email_verification_user_idx'));
  assert.ok(indexes.rows.some((r) => r.indexname === 'email_verification_live_idx'));

  await rejects(pool, insertVerification, [userId, 'EMAIL_VERIFY', codeHash()], '23514');
  await rejects(pool, insertVerification, [userId, 'other', codeHash()], '23514');
  await rejects(pool, insertVerification, [userId, 'email_verify', randomBytes(31)], '23514');
  await rejects(
    pool,
    "INSERT INTO email_verification (user_id, purpose, code_hash, attempts, expires_at) VALUES ($1, 'email_verify', $2, -1, now() + interval '5 minutes')",
    [userId, codeHash()],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO email_verification (user_id, purpose, code_hash, max_attempts, expires_at) VALUES ($1, 'email_verify', $2, 0, now() + interval '5 minutes')",
    [userId, codeHash()],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO email_verification (user_id, purpose, code_hash, attempts, max_attempts, expires_at) VALUES ($1, 'email_verify', $2, 6, 5, now() + interval '5 minutes')",
    [userId, codeHash()],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO email_verification (user_id, purpose, code_hash, expires_at) VALUES ($1, 'email_verify', $2, now() - interval '1 second')",
    [userId, codeHash()],
    '23514',
  );
  await rejects(
    pool,
    insertVerification,
    ['00000000-0000-0000-0000-000000000000', 'email_verify', codeHash()],
    '23503',
  );

  await pool.query('DELETE FROM app_user WHERE id = $1', [userId]);
  const remaining = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM email_verification');
  assert.equal(remaining.rows[0]!.n, 0);
});

test('migration 0004 supports down and up round-trip cleanly', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);

  const down = await runner({
    databaseUrl,
    dir: DEFAULT_MIGRATIONS_DIR,
    migrationsTable: MIGRATIONS_TABLE,
    direction: 'down',
    count: 7,
    checkOrder: true,
    singleTransaction: true,
    ignorePattern: '(?!.*\\.sql$).*',
    logger: silentMigrationLogger,
  });
  assert.deepEqual(down.map((m) => m.name), [
    '0010_starosta_assignment_scope',
    '0009_semester_calendar',
    '0008_changes_notifications',
    '0007_email_verification_live_code',
    '0006_groups',
    '0005_university_schedule',
    '0004_users_schema_completion',
  ]);

  const downTables = await pool.query<{ domain_role: string | null; verification: string | null }>(
    "SELECT to_regclass('public.email_domain_role') AS domain_role, to_regclass('public.email_verification') AS verification",
  );
  assert.deepEqual(downTables.rows[0], { domain_role: null, verification: null });

  const downCols = await pool.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_user'",
  );
  assert.ok(downCols.rows.some((r) => r.column_name === 'verified_at'));
  assert.equal(downCols.rows.some((r) => r.column_name === 'email_verified_at'), false);

  const up = await runMigrations(databaseUrl, { logger: silentMigrationLogger });
  assert.deepEqual(up.map((m) => m.name), [
    '0004_users_schema_completion',
    '0005_university_schedule',
    '0006_groups',
    '0007_email_verification_live_code',
    '0008_changes_notifications',
    '0009_semester_calendar',
    '0010_starosta_assignment_scope',
  ]);

  const upCols = await pool.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'app_user'",
  );
  assert.ok(upCols.rows.some((r) => r.column_name === 'email_verified_at'));
  assert.equal(upCols.rows.some((r) => r.column_name === 'verified_at'), false);

  const domainRows = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM email_domain_role');
  assert.equal(domainRows.rows[0]!.n, 3);
  await rejects(pool, insertUser, ['Upper@student.pk.edu.pl', 'h', 'student'], '23514');
});

test('email_verification allows one live code per user and purpose and any number of used ones', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows: users } = await pool.query<{ id: string }>(insertUser, ['ola@student.pk.edu.pl', 'h', 'student']);
  const userId = users[0]!.id;
  const { rows: other } = await pool.query<{ id: string }>(insertUser, ['ewa@student.pk.edu.pl', 'h', 'student']);

  await pool.query(insertVerification, [userId, 'email_verify', codeHash()]);
  await rejects(pool, insertVerification, [userId, 'email_verify', codeHash()], '23505');
  await pool.query(insertVerification, [userId, 'password_reset', codeHash()]);
  await pool.query(insertVerification, [other[0]!.id, 'email_verify', codeHash()]);

  await pool.query("UPDATE email_verification SET used_at = now() WHERE user_id = $1 AND purpose = 'email_verify'", [userId]);
  await pool.query(insertVerification, [userId, 'email_verify', codeHash()]);
  await pool.query("UPDATE email_verification SET used_at = now() WHERE user_id = $1 AND purpose = 'email_verify' AND used_at IS NULL", [userId]);
  await pool.query(insertVerification, [userId, 'email_verify', codeHash()]);

  const { rows } = await pool.query<{ live: number; used: number }>(
    `SELECT count(*) FILTER (WHERE used_at IS NULL)::int AS live, count(*) FILTER (WHERE used_at IS NOT NULL)::int AS used
       FROM email_verification WHERE user_id = $1 AND purpose = 'email_verify'`,
    [userId],
  );
  assert.deepEqual(rows[0], { live: 1, used: 2 });
});
