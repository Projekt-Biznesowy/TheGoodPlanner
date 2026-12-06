import assert from 'node:assert/strict';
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

async function createUser(pool: Pool, email: string, baseRole: 'student' | 'lecturer' = 'student') {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, $2, $3) RETURNING id',
    [email, 'h', baseRole],
  );
  return rows[0]!.id;
}

const insertStarosta =
  "INSERT INTO role_assignment (user_id, role, student_group_id) VALUES ($1, 'starosta', $2) RETURNING id";
const revoke =
  'UPDATE role_assignment SET active = false, revoked_by = $2, revoked_at = now() WHERE id = $1';

async function migrateDownTo0006(databaseUrl: string) {
  return runner({
    databaseUrl,
    dir: DEFAULT_MIGRATIONS_DIR,
    migrationsTable: MIGRATIONS_TABLE,
    direction: 'down',
    count: 1,
    checkOrder: true,
    singleTransaction: true,
    ignorePattern: '(?!.*\\.sql$).*',
    logger: silentMigrationLogger,
  });
}

test('a starosta assignment without a group is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  await rejects(pool, "INSERT INTO role_assignment (user_id, role) VALUES ($1, 'starosta')", [userId], '23514');
});

test('an admin assignment with a group is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'root@pk.edu.pl', 'lecturer');
  const { groupId } = await createDeanGroup(pool);
  await rejects(
    pool,
    "INSERT INTO role_assignment (user_id, role, student_group_id) VALUES ($1, 'admin', $2)",
    [userId, groupId],
    '23514',
  );
});

test('a starosta assignment to an unknown group is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  await rejects(pool, insertStarosta, [userId, '00000000-0000-0000-0000-000000000000'], '23503');
});

test('a group with an active starosta rejects a second active starosta', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const first = await createUser(pool, 'a@student.pk.edu.pl');
  const second = await createUser(pool, 'b@student.pk.edu.pl');
  const { groupId } = await createDeanGroup(pool);
  await pool.query(insertStarosta, [first, groupId]);
  await rejects(pool, insertStarosta, [second, groupId], '23505');
});

test('a student who is an active starosta of one group is rejected as starosta of another', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  const gl1 = await createDeanGroup(pool, 'GL1');
  const gl2 = await createDeanGroup(pool, 'GL2');
  await pool.query(insertStarosta, [userId, gl1.groupId]);
  await rejects(pool, insertStarosta, [userId, gl2.groupId], '23505');
});

test('a revoked starosta row blocks neither a new starosta of the group nor a new group for the student', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const adminId = await createUser(pool, 'root@pk.edu.pl', 'lecturer');
  const first = await createUser(pool, 'a@student.pk.edu.pl');
  const second = await createUser(pool, 'b@student.pk.edu.pl');
  const gl1 = await createDeanGroup(pool, 'GL1');
  const gl2 = await createDeanGroup(pool, 'GL2');
  const { rows } = await pool.query<{ id: string }>(insertStarosta, [first, gl1.groupId]);
  await pool.query(revoke, [rows[0]!.id, adminId]);
  await pool.query(insertStarosta, [second, gl1.groupId]);
  await pool.query(insertStarosta, [first, gl2.groupId]);
  const active = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM role_assignment WHERE active');
  assert.equal(active.rows[0]!.n, 2);
});

test('revoked_by and revoked_at are both required on an inactive row and both forbidden on an active one', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const adminId = await createUser(pool, 'root@pk.edu.pl', 'lecturer');
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  const { groupId } = await createDeanGroup(pool);
  const { rows } = await pool.query<{ id: string }>(insertStarosta, [userId, groupId]);
  const id = rows[0]!.id;
  await rejects(pool, 'UPDATE role_assignment SET active = false WHERE id = $1', [id], '23514');
  await rejects(pool, 'UPDATE role_assignment SET active = false, revoked_at = now() WHERE id = $1', [id], '23514');
  await rejects(pool, 'UPDATE role_assignment SET active = false, revoked_by = $2 WHERE id = $1', [id, adminId], '23514');
  await rejects(pool, 'UPDATE role_assignment SET revoked_by = $2, revoked_at = now() WHERE id = $1', [id, adminId], '23514');
  await pool.query(revoke, [id, adminId]);
  const { rows: revoked } = await pool.query<{ active: boolean; revoked_by: string; revoked_at: Date }>(
    'SELECT active, revoked_by, revoked_at FROM role_assignment WHERE id = $1',
    [id],
  );
  assert.equal(revoked[0]!.active, false);
  assert.equal(revoked[0]!.revoked_by, adminId);
  assert.ok(revoked[0]!.revoked_at instanceof Date);
});

test('an active admin assignment with no assigner and no revocation is accepted', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'root@pk.edu.pl', 'lecturer');
  await pool.query("INSERT INTO role_assignment (user_id, role, assigned_by) VALUES ($1, 'admin', NULL)", [userId]);
});

test('deleting a user who revoked a role is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const adminId = await createUser(pool, 'root@pk.edu.pl', 'lecturer');
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  const { groupId } = await createDeanGroup(pool);
  const { rows } = await pool.query<{ id: string }>(insertStarosta, [userId, groupId]);
  await pool.query(revoke, [rows[0]!.id, adminId]);
  await rejects(pool, 'DELETE FROM app_user WHERE id = $1', [adminId], '23503');
});

test('deleting a group that has a starosta assignment is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  const { groupId } = await createDeanGroup(pool);
  await pool.query(insertStarosta, [userId, groupId]);
  await rejects(pool, 'DELETE FROM student_group WHERE id = $1', [groupId], '23503');
});

test('migration 0008 down restores the group code as text scope and drops the new columns', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  const userId = await createUser(pool, 'a@student.pk.edu.pl');
  const { groupId } = await createDeanGroup(pool, 'GL4');
  await pool.query(insertStarosta, [userId, groupId]);

  const down = await migrateDownTo0006(databaseUrl);
  assert.deepEqual(down.map((m) => m.name), ['0008_starosta_assignment_scope']);

  const { rows: columns } = await pool.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'role_assignment' ORDER BY column_name",
  );
  assert.deepEqual(columns.map((c) => c.column_name), [
    'active', 'assigned_by', 'created_at', 'id', 'role', 'scope', 'user_id',
  ]);
  const { rows } = await pool.query('SELECT role, scope, active FROM role_assignment');
  assert.deepEqual(rows, [{ role: 'starosta', scope: 'GL4', active: true }]);
});

test('migration 0008 up maps a unique dean group code to its group and drops starosta rows it cannot resolve', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  await migrateDownTo0006(databaseUrl);
  const unique = await createDeanGroup(pool, 'GL5');
  await createDeanGroup(pool, 'GL6');
  await createDeanGroup(pool, 'GL6');
  const mapped = await createUser(pool, 'mapped@student.pk.edu.pl');
  const ambiguous = await createUser(pool, 'ambiguous@student.pk.edu.pl');
  const unknown = await createUser(pool, 'unknown@student.pk.edu.pl');
  const admin = await createUser(pool, 'root@pk.edu.pl', 'lecturer');
  await pool.query(
    `INSERT INTO role_assignment (user_id, role, scope, active) VALUES
       ($1, 'starosta', 'GL5', true),
       ($2, 'starosta', 'GL6', true),
       ($3, 'starosta', 'demo-group', true),
       ($4, 'admin', NULL, true),
       ($4, 'admin', NULL, false)`,
    [mapped, ambiguous, unknown, admin],
  );

  const up = await runMigrations(databaseUrl, { logger: silentMigrationLogger });
  assert.deepEqual(up.map((m) => m.name), ['0008_starosta_assignment_scope']);

  const { rows } = await pool.query(
    'SELECT user_id, role, student_group_id, active FROM role_assignment ORDER BY role',
  );
  assert.deepEqual(rows, [
    { user_id: admin, role: 'admin', student_group_id: null, active: true },
    { user_id: mapped, role: 'starosta', student_group_id: unique.groupId, active: true },
  ]);
});

test('migration 0008 up keeps only the oldest active starosta when old rows would break the new uniqueness', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  await migrateDownTo0006(databaseUrl);
  await createDeanGroup(pool, 'GL7');
  await createDeanGroup(pool, 'GL8');
  const older = await createUser(pool, 'older@student.pk.edu.pl');
  const newer = await createUser(pool, 'newer@student.pk.edu.pl');
  await pool.query(
    `INSERT INTO role_assignment (user_id, role, scope, created_at) VALUES
       ($1, 'starosta', 'GL7', now() - interval '2 days'),
       ($2, 'starosta', 'GL7', now() - interval '1 day'),
       ($1, 'starosta', 'GL8', now())`,
    [older, newer],
  );

  await runMigrations(databaseUrl, { logger: silentMigrationLogger });

  const { rows } = await pool.query<{ user_id: string; code: string }>(
    `SELECT a.user_id, g.code FROM role_assignment a JOIN student_group g ON g.id = a.student_group_id`,
  );
  assert.deepEqual(rows, [{ user_id: older, code: 'GL7' }]);
});
