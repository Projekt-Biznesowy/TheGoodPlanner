import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CODE_MAX_ATTEMPTS, CODE_TTL_MS, hashCode } from '../src/accounts/verification-code.ts';
import { createVerificationRepo } from '../src/accounts/verification-repo.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';

const KEY = Buffer.alloc(32, 9);
const START = Date.parse('2026-12-01T10:00:00Z');
const MINUTE = 60_000;

async function setup(t: CleanupContext) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = START;
  const repo = createVerificationRepo(pool, { key: KEY, now: () => new Date(time) });
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('jan@student.pk.edu.pl', 'h', 'student') RETURNING id",
  );
  const userId = rows[0]!.id;
  const wrongFor = (code: string) => (code === '000000' ? '000001' : '000000');
  const state = async () => {
    const result = await pool.query<{ attempts: number; used_at: Date | null; purpose: string }>(
      'SELECT attempts, used_at, purpose FROM email_verification ORDER BY created_at, id',
    );
    return result.rows;
  };
  return { pool, repo, userId, wrongFor, state, advance: (ms: number) => (time += ms) };
}

test('the right code verifies once and marks the row used', async (t) => {
  const { repo, userId, state } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  assert.equal(await repo.attempt(userId, 'email-verify', code), 'ok');
  assert.notEqual((await state())[0]!.used_at, null);
});

test('a used code is rejected as invalid-code', async (t) => {
  const { repo, userId } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  await repo.attempt(userId, 'email-verify', code);
  assert.equal(await repo.attempt(userId, 'email-verify', code), 'invalid-code');
});

test('a user without any code gets invalid-code', async (t) => {
  const { repo, userId } = await setup(t);
  assert.equal(await repo.attempt(userId, 'email-verify', '123456'), 'invalid-code');
});

test('issuing a new code kills the earlier one', async (t) => {
  const { repo, pool, userId, wrongFor, advance } = await setup(t);
  const first = await repo.issue(userId, 'email-verify');
  advance(MINUTE);
  const second = await repo.issue(userId, 'email-verify');
  const { rows } = await pool.query<{ used_at: Date | null }>(
    'SELECT used_at FROM email_verification ORDER BY created_at',
  );
  assert.notEqual(rows[0]!.used_at, null);
  assert.equal(rows[1]!.used_at, null);
  const stale = first.code === second.code ? wrongFor(second.code) : first.code;
  assert.equal(await repo.attempt(userId, 'email-verify', stale), 'invalid-code');
  assert.equal(await repo.attempt(userId, 'email-verify', second.code), 'ok');
});

test('a wrong code increments attempts by one', async (t) => {
  const { repo, userId, wrongFor, state } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  assert.equal(await repo.attempt(userId, 'email-verify', wrongFor(code)), 'invalid-code');
  assert.equal((await state())[0]!.attempts, 1);
});

test('five wrong codes block the sixth even when it is right', async (t) => {
  const { repo, userId, wrongFor, state } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  for (let i = 0; i < CODE_MAX_ATTEMPTS; i++) {
    assert.equal(await repo.attempt(userId, 'email-verify', wrongFor(code)), 'invalid-code');
  }
  assert.equal(await repo.attempt(userId, 'email-verify', code), 'code-blocked');
  assert.equal((await state())[0]!.attempts, CODE_MAX_ATTEMPTS);
});

test('an expired code answers code-expired and does not count an attempt', async (t) => {
  const { repo, userId, wrongFor, state, advance } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  advance(CODE_TTL_MS);
  assert.equal(await repo.attempt(userId, 'email-verify', wrongFor(code)), 'code-expired');
  assert.equal(await repo.attempt(userId, 'email-verify', code), 'code-expired');
  assert.equal((await state())[0]!.attempts, 0);
});

test('a code one minute before expiry still verifies', async (t) => {
  const { repo, userId, advance } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  advance(CODE_TTL_MS - MINUTE);
  assert.equal(await repo.attempt(userId, 'email-verify', code), 'ok');
});

test('a password-reset code does not verify the e-mail', async (t) => {
  const { repo, userId, wrongFor, state, advance } = await setup(t);
  const verify = await repo.issue(userId, 'email-verify');
  advance(MINUTE);
  const reset = await repo.issue(userId, 'password-reset');
  const probe = reset.code === verify.code ? wrongFor(verify.code) : reset.code;
  assert.equal(await repo.attempt(userId, 'email-verify', probe), 'invalid-code');
  assert.equal(await repo.attempt(userId, 'password-reset', reset.code), 'ok');
  const resetRow = (await state()).find((row) => row.purpose === 'password_reset');
  assert.notEqual(resetRow!.used_at, null);
});

test('issuing for one purpose leaves the live code of the other purpose', async (t) => {
  const { repo, userId } = await setup(t);
  const verify = await repo.issue(userId, 'email-verify');
  await repo.issue(userId, 'password-reset');
  assert.equal(await repo.attempt(userId, 'email-verify', verify.code), 'ok');
});

test('two parallel wrong attempts at four prior attempts count only one', async (t) => {
  const { repo, pool, userId, wrongFor, state } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  await pool.query('UPDATE email_verification SET attempts = $1', [CODE_MAX_ATTEMPTS - 1]);
  const wrong = wrongFor(code);
  const holder = await pool.connect();
  let results: string[];
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT id FROM email_verification FOR UPDATE');
    const pending = [
      repo.attempt(userId, 'email-verify', wrong),
      repo.attempt(userId, 'email-verify', wrong),
    ];
    const deadline = Date.now() + 2000;
    for (;;) {
      const { rows } = await pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
      );
      if (rows[0]!.n === 2) break;
      assert.ok(Date.now() < deadline, 'both attempts should be waiting on the row lock');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    await holder.query('COMMIT');
    results = await Promise.all(pending);
  } finally {
    holder.release();
  }
  assert.deepEqual([...results].sort(), ['code-blocked', 'invalid-code']);
  assert.equal((await state())[0]!.attempts, CODE_MAX_ATTEMPTS);
});

test('issue inside a rolled back caller transaction leaves no row', async (t) => {
  const { repo, pool, userId } = await setup(t);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await repo.issue(userId, 'email-verify', client);
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
  const { rows } = await pool.query('SELECT 1 FROM email_verification');
  assert.equal(rows.length, 0);
});

test('attempt inside a rolled back caller transaction leaves the code live and attempts unchanged', async (t) => {
  const { repo, pool, userId, wrongFor, state } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    assert.equal(await repo.attempt(userId, 'email-verify', wrongFor(code), client), 'invalid-code');
    assert.equal(await repo.attempt(userId, 'email-verify', code, client), 'ok');
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
  const rows = await state();
  assert.equal(rows[0]!.attempts, 0);
  assert.equal(rows[0]!.used_at, null);
  assert.equal(await repo.attempt(userId, 'email-verify', code), 'ok');
});

test('the row holds only the keyed hash and never the plain code', async (t) => {
  const { repo, pool, userId } = await setup(t);
  const { code } = await repo.issue(userId, 'email-verify');
  const hashed = await pool.query<{ code_hash: Buffer }>('SELECT code_hash FROM email_verification');
  assert.deepEqual(hashed.rows[0]!.code_hash, hashCode(code, 'email_verify', userId, KEY));
  const { rows } = await pool.query<{ rest: unknown }>(
    "SELECT to_jsonb(e) - 'code_hash' - 'id' - 'user_id' AS rest FROM email_verification e",
  );
  assert.equal(JSON.stringify(rows[0]!.rest).includes(code), false);
});

test('issue stores the expiry and the attempt limit explicitly', async (t) => {
  const { repo, pool, userId } = await setup(t);
  const { expiresAt } = await repo.issue(userId, 'email-verify');
  const { rows } = await pool.query<{ expires_at: Date; max_attempts: number }>(
    'SELECT expires_at, max_attempts FROM email_verification',
  );
  assert.equal(rows[0]!.expires_at.getTime(), START + CODE_TTL_MS);
  assert.equal(expiresAt.getTime(), START + CODE_TTL_MS);
  assert.equal(rows[0]!.max_attempts, CODE_MAX_ATTEMPTS);
});

test('lastIssuedAt returns the time of the newest code per purpose', async (t) => {
  const { repo, userId, advance } = await setup(t);
  assert.equal(await repo.lastIssuedAt(userId, 'email-verify'), undefined);
  await repo.issue(userId, 'email-verify');
  advance(2 * MINUTE);
  await repo.issue(userId, 'email-verify');
  assert.equal((await repo.lastIssuedAt(userId, 'email-verify'))!.getTime(), START + 2 * MINUTE);
  assert.equal(await repo.lastIssuedAt(userId, 'password-reset'), undefined);
});
