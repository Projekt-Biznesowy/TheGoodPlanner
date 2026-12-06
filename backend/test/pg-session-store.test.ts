import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const START = Date.parse('2026-10-01T08:00:00Z');

async function setup(t: CleanupContext) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = START;
  const store = createPgSessionStore(pool, { now: () => new Date(time) });
  const createUser = async (email: string) => {
    const { rows } = await pool.query<{ id: string }>(
      "INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, 'h', 'student') RETURNING id",
      [email],
    );
    return rows[0]!.id;
  };
  const times = async () => {
    const { rows } = await pool.query<{ last_used_at: Date; expires_at: Date }>(
      'SELECT last_used_at, expires_at FROM session',
    );
    return { lastUsed: rows[0]!.last_used_at.getTime(), expires: rows[0]!.expires_at.getTime() };
  };
  const userId = await createUser('jan@student.pk.edu.pl');
  return { pool, store, userId, createUser, times, advance: (ms: number) => (time += ms) };
}

test('an issued token carries 32 random bytes and resolves to its user', async (t) => {
  const { store, userId } = await setup(t);
  const token = (await store.issue(userId, { passwordHash: 'h' }))!;
  assert.equal(Buffer.from(token, 'base64url').length, 32);
  assert.equal(await store.resolve(token), userId);
  assert.notEqual((await store.issue(userId, { passwordHash: 'h' }))!, token);
});

test('issuing with the current password hash returns a token that resolves', async (t) => {
  const { store, userId } = await setup(t);
  const token = await store.issue(userId, { passwordHash: 'h' });
  assert.equal(await store.resolve(token!), userId);
});

test('issuing with a stale password hash returns no token and inserts no row', async (t) => {
  const { pool, store, userId } = await setup(t);
  assert.equal(await store.issue(userId, { passwordHash: 'old' }), undefined);
  const { rows } = await pool.query('SELECT 1 FROM session');
  assert.equal(rows.length, 0);
});

test('issuing waits for an open password change and inserts nothing once it commits', async (t) => {
  const { pool, store, userId } = await setup(t);
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query("UPDATE app_user SET password_hash = 'new' WHERE id = $1", [userId]);
    let settled = false;
    const pending = store.issue(userId, { passwordHash: 'h' }).then((token) => {
      settled = true;
      return token;
    });
    let waiting = false;
    for (let i = 0; i < 40 && !waiting; i++) {
      const { rowCount } = await pool.query(
        "SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
      );
      waiting = rowCount === 1;
      if (!waiting) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(waiting, true);
    assert.equal(settled, false);
    await store.revokeAll(userId, c);
    await c.query('COMMIT');
    assert.equal(await pending, undefined);
  } finally {
    await c.query('ROLLBACK').catch(() => undefined);
    c.release();
  }
  const { rows } = await pool.query('SELECT 1 FROM session WHERE user_id = $1', [userId]);
  assert.equal(rows.length, 0);
});

test('a session insert holding the user row blocks a concurrent password change until it commits', async (t) => {
  const { pool, store, userId } = await setup(t);
  const c = await pool.connect();
  const updater = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(
      `WITH u AS (SELECT id FROM app_user WHERE id = $1 AND password_hash = 'h' FOR SHARE)
       INSERT INTO session (token_hash, user_id, created_at, last_used_at, expires_at)
       SELECT decode(repeat('ab', 32), 'hex'), id, now(), now(), now() + interval '1 day' FROM u`,
      [userId],
    );
    let settled = false;
    const change = updater.query("UPDATE app_user SET password_hash = 'new' WHERE id = $1", [userId]).then(() => {
      settled = true;
    });
    let waiting = false;
    for (let i = 0; i < 40 && !waiting; i++) {
      const { rowCount } = await pool.query(
        "SELECT 1 FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()",
      );
      waiting = rowCount === 1;
      if (!waiting) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(waiting, true);
    assert.equal(settled, false);
    await c.query('COMMIT');
    await change;
  } finally {
    await c.query('ROLLBACK').catch(() => undefined);
    c.release();
    updater.release();
  }
  await store.revokeAll(userId);
  const { rows } = await pool.query('SELECT revoked_at FROM session WHERE user_id = $1', [userId]);
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].revoked_at, null);
});

test('revoking inside a rolled back transaction leaves the sessions alive', async (t) => {
  const { pool, store, userId } = await setup(t);
  const token = (await store.issue(userId, { passwordHash: 'h' }))!;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await store.revokeAll(userId, client);
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
  assert.equal(await store.resolve(token), userId);
});

test('the table holds the sha-256 hash of the token and never the token', async (t) => {
  const { pool, store, userId } = await setup(t);
  const token = (await store.issue(userId, { passwordHash: 'h' }))!;
  const { rows } = await pool.query<{ token_hash: Buffer; row: string }>(
    'SELECT token_hash, row_to_json(session)::text AS row FROM session',
  );
  assert.deepEqual(rows[0]!.token_hash, createHash('sha256').update(token).digest());
  assert.equal(rows[0]!.row.includes(token), false);
});

test('an unknown token does not resolve', async (t) => {
  const { store } = await setup(t);
  assert.equal(await store.resolve('never-issued'), undefined);
});

test('revoking one token keeps the other session of the same user', async (t) => {
  const { store, userId } = await setup(t);
  const first = (await store.issue(userId, { passwordHash: 'h' }))!;
  const second = (await store.issue(userId, { passwordHash: 'h' }))!;
  await store.revoke(first);
  assert.equal(await store.resolve(first), undefined);
  assert.equal(await store.resolve(second), userId);
});

test('revoking all sessions of a user keeps the sessions of other users', async (t) => {
  const { store, userId, createUser } = await setup(t);
  const otherId = await createUser('anna@student.pk.edu.pl');
  const first = (await store.issue(userId, { passwordHash: 'h' }))!;
  const second = (await store.issue(userId, { passwordHash: 'h' }))!;
  const other = (await store.issue(otherId, { passwordHash: 'h' }))!;
  await store.revokeAll(userId);
  assert.equal(await store.resolve(first), undefined);
  assert.equal(await store.resolve(second), undefined);
  assert.equal(await store.resolve(other), otherId);
});

test('an unused session expires after thirty days', async (t) => {
  const early = await setup(t);
  const late = await setup(t);
  const stillValid = (await early.store.issue(early.userId, { passwordHash: 'h' }))!;
  const expired = (await late.store.issue(late.userId, { passwordHash: 'h' }))!;
  early.advance(30 * DAY - 1);
  late.advance(30 * DAY);
  assert.equal(await early.store.resolve(stillValid), early.userId);
  assert.equal(await late.store.resolve(expired), undefined);
});

test('use after a day moves the expiry thirty days ahead', async (t) => {
  const { store, userId, times, advance } = await setup(t);
  const token = (await store.issue(userId, { passwordHash: 'h' }))!;
  advance(DAY);
  await store.resolve(token);
  assert.deepEqual(await times(), { lastUsed: START + DAY, expires: START + 31 * DAY });
});

test('use within the same day writes nothing', async (t) => {
  const { store, userId, times, advance } = await setup(t);
  const token = (await store.issue(userId, { passwordHash: 'h' }))!;
  advance(23 * HOUR);
  await store.resolve(token);
  assert.deepEqual(await times(), { lastUsed: START, expires: START + 30 * DAY });
});

test('a session in daily use still ends ninety days after it was issued', async (t) => {
  const { store, userId, times, advance } = await setup(t);
  const token = (await store.issue(userId, { passwordHash: 'h' }))!;
  for (let day = 1; day < 90; day++) {
    advance(DAY);
    assert.equal(await store.resolve(token), userId, `day ${day}`);
  }
  assert.equal((await times()).expires, START + 90 * DAY);
  advance(DAY);
  assert.equal(await store.resolve(token), undefined);
});
