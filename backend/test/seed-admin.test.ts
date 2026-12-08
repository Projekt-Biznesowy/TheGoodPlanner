import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createTestVerification } from './support/test-verification.ts';
import { buildApp } from '../src/app.ts';
import { seedAdmin } from '../scripts/seed-admin.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const EMAIL = 'admin@pk.edu.pl';
const PASSWORD = 'seed-admin-password-1';
const SCRIPT = fileURLToPath(new URL('../scripts/seed-admin.ts', import.meta.url));
const run = promisify(execFile);

async function setup(t: Ctx) {
  const { pool } = await createMigratedTestDatabase(t);
  const seed =(overrides: Partial<Parameters<typeof seedAdmin>[1]> = {}) =>
    seedAdmin(pool, { email: EMAIL, password: PASSWORD, ...overrides });
  return { pool, seed };
}

async function counts(pool: Pool) {
  const users = await pool.query('SELECT count(*)::int AS n FROM app_user');
  const assignments = await pool.query('SELECT count(*)::int AS n FROM role_assignment');
  return { users: users.rows[0].n, assignments: assignments.rows[0].n };
}

function cliEnv(databaseUrl: string, extra: Record<string, string>) {
  return { ...process.env, DATABASE_URL: databaseUrl, ...extra };
}

test('seeding creates a verified account with one active admin assignment from the seed', async (t) => {
  const { pool, seed } = await setup(t);
  const result = await seed();
  assert.equal(result.created, true);
  const user = await pool.query('SELECT email, base_role, email_verified_at FROM app_user');
  assert.equal(user.rowCount, 1);
  assert.equal(user.rows[0].email, EMAIL);
  assert.equal(user.rows[0].base_role, 'lecturer');
  assert.notEqual(user.rows[0].email_verified_at, null);
  const roles = await pool.query('SELECT user_id, role, student_group_id, assigned_by, revoked_by, revoked_at, active FROM role_assignment');
  assert.deepEqual(roles.rows, [
    { user_id: result.id, role: 'admin', student_group_id: null, assigned_by: null, revoked_by: null, revoked_at: null, active: true },
  ]);
});

test('the stored password is an argon2id hash and not the password', async (t) => {
  const { pool, seed } = await setup(t);
  await seed();
  const { rows } = await pool.query('SELECT password_hash FROM app_user');
  assert.match(rows[0].password_hash, /^\$argon2id\$/);
  assert.equal(rows[0].password_hash.includes(PASSWORD), false);
});

test('a second run changes nothing and creates no duplicates', async (t) => {
  const { pool, seed } = await setup(t);
  const first = await seed();
  const before = await pool.query('SELECT * FROM app_user');
  const second = await seed({ email: ' Admin@PK.edu.pl ' });
  assert.equal(second.id, first.id);
  assert.deepEqual([second.created, second.assignedNow], [false, false]);
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
  assert.deepEqual((await pool.query('SELECT * FROM app_user')).rows, before.rows);
});

test('a verified existing account gets the admin assignment and keeps its password hash', async (t) => {
  const { pool, seed } = await setup(t);
  const existing = await pool.query(
    "INSERT INTO app_user (email, password_hash, base_role, email_verified_at) VALUES ($1, 'existing-hash', 'lecturer', now()) RETURNING id",
    [EMAIL],
  );
  const result = await seed();
  assert.equal(result.id, existing.rows[0].id);
  assert.deepEqual([result.created, result.assignedNow], [false, true]);
  const { rows } = await pool.query('SELECT password_hash FROM app_user');
  assert.equal(rows[0].password_hash, 'existing-hash');
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
});

test('an unverified existing account is refused and left untouched', async (t) => {
  const { pool, seed } = await setup(t);
  await pool.query(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, 'existing-hash', 'lecturer')",
    [EMAIL],
  );
  await assert.rejects(seed(), /unverified/);
  const { rows } = await pool.query('SELECT password_hash, email_verified_at FROM app_user');
  assert.equal(rows[0].password_hash, 'existing-hash');
  assert.equal(rows[0].email_verified_at, null);
  assert.deepEqual(await counts(pool), { users: 1, assignments: 0 });
});

test('two concurrent seeds leave exactly one verified admin account', async (t) => {
  const { pool, seed } = await setup(t);
  const results = await Promise.allSettled([seed(), seed()]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2);
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
  const { rows } = await pool.query('SELECT email_verified_at FROM app_user');
  assert.notEqual(rows[0].email_verified_at, null);
});

test('a student e-mail gets the student base role and still the admin assignment', async (t) => {
  const { pool, seed } = await setup(t);
  await seed({ email: 'root@student.pk.edu.pl' });
  const { rows } = await pool.query('SELECT base_role FROM app_user');
  assert.equal(rows[0].base_role, 'student');
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
});

test('a doctoral e-mail gets the student base role and the admin assignment', async (t) => {
  const { pool, seed } = await setup(t);
  await seed({ email: 'root@doktorant.pk.edu.pl' });
  const { rows } = await pool.query('SELECT base_role FROM app_user');
  assert.equal(rows[0].base_role, 'student');
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
});

test('email_domain_role rows in the database drive seedAdmin domain acceptance', async (t) => {
  const { pool, seed } = await setup(t);
  await pool.query("INSERT INTO email_domain_role (domain, role) VALUES ('custom.pk.edu.pl', 'lecturer')");
  const result = await seed({ email: 'boss@custom.pk.edu.pl' });
  assert.equal(result.created, true);
  const { rows } = await pool.query('SELECT base_role FROM app_user WHERE id = $1', [result.id]);
  assert.equal(rows[0].base_role, 'lecturer');

  await pool.query("DELETE FROM email_domain_role WHERE domain = 'student.pk.edu.pl'");
  await assert.rejects(seed({ email: 'root@student.pk.edu.pl' }), /PK domain/);
});

test('an e-mail outside the PK domains is refused and nothing is written', async (t) => {
  const { pool, seed } = await setup(t);
  await assert.rejects(seed({ email: 'admin@example.com' }), /PK domain/);
  assert.deepEqual(await counts(pool), { users: 0, assignments: 0 });
});

test('a missing e-mail is refused', async (t) => {
  const { seed } = await setup(t);
  await assert.rejects(seed({ email: undefined }), /ADMIN_EMAIL is required/);
});

test('a missing or empty password is refused', async (t) => {
  const { pool, seed } = await setup(t);
  await assert.rejects(seed({ password: undefined }), /ADMIN_PASSWORD is required/);
  await assert.rejects(seed({ password: '' }), /ADMIN_PASSWORD is required/);
  assert.deepEqual(await counts(pool), { users: 0, assignments: 0 });
});

test('a password shorter than the sign-up minimum is refused in every environment', async (t) => {
  const { pool, seed } = await setup(t);
  await assert.rejects(seed({ password: 'x'.repeat(9) }), /at least 10/);
  assert.deepEqual(await counts(pool), { users: 0, assignments: 0 });
});

test('a password of exactly the minimum length is accepted', async (t) => {
  const { seed } = await setup(t);
  const result = await seed({ password: 'x'.repeat(10) });
  assert.equal(result.created, true);
});

test('a password longer than the maximum is refused', async (t) => {
  const { pool, seed } = await setup(t);
  await assert.rejects(seed({ password: 'x'.repeat(257) }), /at most 256/);
  assert.deepEqual(await counts(pool), { users: 0, assignments: 0 });
});

test('a failure after the account insert rolls the whole seed back', async (t) => {
  const { pool, seed } = await setup(t);
  await pool.query('ALTER TABLE role_assignment ADD CONSTRAINT always_fails CHECK (false)');
  await assert.rejects(seed());
  assert.deepEqual(await counts(pool), { users: 0, assignments: 0 });
});

test('the seeded admin signs in and reaches an admin-only route', async (t) => {
  const { pool, seed } = await setup(t);
  await seed();
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
  });
  t.after(() => app.close());
  app.get('/test/admin', { config: { access: ['admin'] } }, async () => ({ ok: true }));
  await app.ready();
  const signIn = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(signIn.statusCode, 200);
  assert.equal(signIn.json().user.role, 'admin');
  const response = await app.inject({
    method: 'GET',
    url: '/test/admin',
    headers: { authorization: `Bearer ${signIn.json().token}` },
  });
  assert.equal(response.statusCode, 200);
});

test('the CLI reads the environment, never prints the password and is idempotent', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  const env = cliEnv(databaseUrl, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD: PASSWORD });
  const first = await run(process.execPath, ['--import', 'tsx', SCRIPT], { env });
  const second = await run(process.execPath, ['--import', 'tsx', SCRIPT], { env });
  for (const out of [first.stdout, first.stderr, second.stdout, second.stderr]) {
    assert.equal(out.includes(PASSWORD), false);
  }
  assert.match(second.stdout, /nothing to change/);
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
});

test('the CLI exits with code 1 and does not print the password when it is too short', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  const env = cliEnv(databaseUrl, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD: 'tiny-pw' });
  await assert.rejects(run(process.execPath, ['--import', 'tsx', SCRIPT], { env }), (error: {
    code?: number;
    stdout: string;
    stderr: string;
  }) => {
    assert.equal(error.code, 1);
    assert.equal(`${error.stdout}${error.stderr}`.includes('tiny-pw'), false);
    assert.match(error.stderr, /at least 10/);
    return true;
  });
  assert.deepEqual(await counts(pool), { users: 0, assignments: 0 });
});

test('the CLI runs when invoked with a relative script path', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  const backendDir = fileURLToPath(new URL('..', import.meta.url));
  const env = cliEnv(databaseUrl, { ADMIN_EMAIL: EMAIL, ADMIN_PASSWORD: PASSWORD });
  const { stdout } = await run(process.execPath, ['--import', 'tsx', 'scripts/seed-admin.ts'], {
    cwd: backendDir,
    env,
  });
  assert.match(stdout, /admin ready/);
  assert.deepEqual(await counts(pool), { users: 1, assignments: 1 });
});
