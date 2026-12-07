import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

const PASSWORD = 'correct-horse-battery';
const JAN = 'jan@student.pk.edu.pl';
const PAYLOADS = [
  "' OR '1'='1",
  "x'; DROP TABLE app_user; --",
  "admin@pk.edu.pl' --",
  "jan@student.pk.edu.pl' OR '1'='1' --",
  '"; DELETE FROM app_user; --',
];

async function setup(t: CleanupContext) {
  const { pool } = await createMigratedTestDatabase(t);
  const accounts = createAccountsRepo(pool);
  const app = buildApp({ mailer: createMemoryMailer(), db: pool, accounts, verification: createTestVerification(pool), sessionStore: createMemorySessionStore() });
  t.after(() => app.close());
  const signUp = (email: string, password = PASSWORD) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password } });
  const signIn = (email: string, password: string) =>
    app.inject({ method: 'POST', url: '/auth/sign-in', payload: { email, password } });
  const snapshot = async () =>
    (await pool.query('SELECT id, email, password_hash, base_role, email_verified_at FROM app_user ORDER BY email')).rows;
  const createAdmin = async () => {
    const created = await signUp('admin@pk.edu.pl');
    assert.equal(created.statusCode, 201);
    const id: string = (await pool.query('SELECT id FROM app_user WHERE email = $1', ['admin@pk.edu.pl'])).rows[0].id;
    await pool.query('UPDATE app_user SET email_verified_at = now() WHERE id = $1', [id]);
    await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [id]);
    const response = await signIn('admin@pk.edu.pl', PASSWORD);
    return response.json().token as string;
  };
  return { pool, accounts, app, signUp, signIn, snapshot, createAdmin };
}

test('injection payloads as the sign-up e-mail are rejected with invalid-input and store nothing', async (t) => {
  const { signUp, snapshot } = await setup(t);
  for (const email of PAYLOADS) {
    const response = await signUp(email);
    assert.equal(response.statusCode, 400, email);
    assert.deepEqual(response.json(), { error: 'invalid-input' }, email);
  }
  assert.deepEqual(await snapshot(), []);
});

test('injection payloads as the sign-in e-mail get 401 invalid-credentials and leave the existing account unchanged', async (t) => {
  const { signUp, signIn, snapshot } = await setup(t);
  await signUp(JAN);
  const before = await snapshot();
  for (const email of PAYLOADS) {
    const response = await signIn(email, PASSWORD);
    assert.equal(response.statusCode, 401, email);
    assert.deepEqual(response.json(), { error: 'invalid-credentials' }, email);
  }
  assert.deepEqual(await snapshot(), before);
});

test('injection payloads as the sign-in password get 401 for an existing verified account', async (t) => {
  const { pool, signUp, signIn, snapshot } = await setup(t);
  await signUp(JAN);
  await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [JAN]);
  const before = await snapshot();
  for (const password of PAYLOADS) {
    const response = await signIn(JAN, password);
    assert.equal(response.statusCode, 401, password);
    assert.deepEqual(response.json(), { error: 'invalid-credentials' }, password);
  }
  assert.deepEqual(await snapshot(), before);
});

test('an injection payload as the sign-up password is stored only as a hash and creates exactly one account', async (t) => {
  const { pool, signUp, signIn } = await setup(t);
  const password = "x'; DROP TABLE app_user; --";
  const response = await signUp(JAN, password);
  assert.equal(response.statusCode, 201);
  const { rows } = await pool.query('SELECT email, password_hash FROM app_user');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, JAN);
  assert.equal(rows[0].password_hash.includes('DROP'), false);
  await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [JAN]);
  assert.equal((await signIn(JAN, password)).statusCode, 200);
  assert.equal((await signIn(JAN, "' OR '1'='1")).statusCode, 401);
});

test('the account repository treats injection payloads as plain values and matches no account', async (t) => {
  const { pool, accounts, signUp, snapshot } = await setup(t);
  await signUp(JAN);
  const before = await snapshot();
  for (const payload of PAYLOADS) {
    assert.equal(await accounts.findByEmail(payload), undefined, payload);
    assert.equal(await accounts.findPrincipalById(payload), undefined, payload);
    assert.equal(await accounts.findDomainRole(payload), undefined, payload);
    assert.equal(await accounts.findByPkEmail({ email: payload, domain: payload }), undefined, payload);
    assert.equal(await accounts.findByPkEmail({ email: JAN, domain: payload }), undefined, payload);
  }
  assert.deepEqual(await snapshot(), before);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM email_domain_role')).rows[0].n, 3);
});

test('injection payloads in the admin sign-out path id get 404 not-found and change nothing', async (t) => {
  const { app, createAdmin, signUp, snapshot } = await setup(t);
  await signUp(JAN);
  const admin = await createAdmin();
  const before = await snapshot();
  const ids = [...PAYLOADS, "00000000-0000-0000-0000-000000000000' OR '1'='1"];
  for (const id of ids) {
    const response = await app.inject({
      method: 'POST',
      url: `/admin/users/${encodeURIComponent(id)}/sign-out`,
      headers: { authorization: `Bearer ${admin}` },
    });
    assert.equal(response.statusCode, 404, id);
    assert.deepEqual(response.json(), { error: 'not-found' }, id);
  }
  assert.deepEqual(await snapshot(), before);
});

test('app_user still exists and holds no account after every payload was tried as e-mail and password', async (t) => {
  const { pool, signUp, signIn } = await setup(t);
  for (const payload of PAYLOADS) {
    await signUp(payload, payload.padEnd(12, 'x'));
    await signIn(payload, payload);
  }
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM app_user')).rows[0].n, 0);
});

test('the account repository stores payload e-mails literally and keeps the table', async (t) => {
  const { pool, accounts } = await setup(t);
  const emails = [
    "x'); drop table app_user; --@student.pk.edu.pl",
    "a' or '1'='1@student.pk.edu.pl",
  ];
  for (const email of emails) {
    const result = await accounts.registerPending({ email, passwordHash: 'h', baseRole: 'student' }, async () => {});
    assert.equal(result.ok, true, email);
  }
  const { rows } = await pool.query<{ email: string }>('SELECT email FROM app_user ORDER BY email');
  assert.deepEqual(rows.map((row) => row.email).sort(), [...emails].sort());
  assert.equal((await pool.query("SELECT to_regclass('app_user') AS name")).rows[0].name, 'app_user');
});

test('the postgres session store resolves payload tokens to nothing and keeps the session table', async (t) => {
  const { pool } = await setup(t);
  const store = createPgSessionStore(pool);
  for (const token of PAYLOADS) {
    assert.equal(await store.resolve(token), undefined, token);
  }
  assert.equal((await pool.query("SELECT to_regclass('session') AS name")).rows[0].name, 'session');
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM session')).rows[0].n, 0);
});
