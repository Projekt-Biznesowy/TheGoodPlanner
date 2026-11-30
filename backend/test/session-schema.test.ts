import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';

const insertSession = `INSERT INTO session (token_hash, user_id, expires_at)
  VALUES ($1, $2, now() + interval '30 days')`;

const tokenHash = () => createHash('sha256').update(randomBytes(32)).digest();

async function setup(t: CleanupContext) {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('jan@student.pk.edu.pl', 'h', 'student') RETURNING id",
  );
  return { pool, userId: rows[0]!.id };
}

async function rejects(pool: Pool, sql: string, params: unknown[], code: string) {
  await assert.rejects(pool.query(sql, params), (e: { code?: string }) => e.code === code);
}

test('migration creates session with the expected columns', async (t) => {
  const { pool } = await setup(t);
  const { rows } = await pool.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'session'",
  );
  assert.deepEqual(rows.map((r) => r.column_name).sort(), [
    'created_at', 'expires_at', 'id', 'last_used_at', 'revoked_at', 'token_hash', 'user_id',
  ]);
});

test('a new session is not revoked and records when it was created and last used', async (t) => {
  const { pool, userId } = await setup(t);
  await pool.query(insertSession, [tokenHash(), userId]);
  const { rows } = await pool.query('SELECT created_at, last_used_at, revoked_at FROM session');
  assert.equal(rows[0].revoked_at, null);
  assert.ok(rows[0].created_at instanceof Date);
  assert.ok(rows[0].last_used_at instanceof Date);
});

test('a token hash that is not 32 bytes long is rejected', async (t) => {
  const { pool, userId } = await setup(t);
  await rejects(pool, insertSession, [randomBytes(31), userId], '23514');
  await rejects(pool, insertSession, [Buffer.from(randomBytes(32).toString('base64url')), userId], '23514');
});

test('two sessions cannot share one token hash', async (t) => {
  const { pool, userId } = await setup(t);
  const hash = tokenHash();
  await pool.query(insertSession, [hash, userId]);
  await rejects(pool, insertSession, [hash, userId], '23505');
});

test('a session for an unknown user is rejected', async (t) => {
  const { pool } = await setup(t);
  await rejects(pool, insertSession, [tokenHash(), '00000000-0000-0000-0000-000000000000'], '23503');
});

test('a session that expires before it was created is rejected', async (t) => {
  const { pool, userId } = await setup(t);
  await rejects(
    pool,
    "INSERT INTO session (token_hash, user_id, expires_at) VALUES ($1, $2, now() - interval '1 second')",
    [tokenHash(), userId],
    '23514',
  );
});

test('deleting a user deletes their sessions', async (t) => {
  const { pool, userId } = await setup(t);
  await pool.query(insertSession, [tokenHash(), userId]);
  await pool.query('DELETE FROM app_user WHERE id = $1', [userId]);
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM session');
  assert.equal(rows[0].n, 0);
});
