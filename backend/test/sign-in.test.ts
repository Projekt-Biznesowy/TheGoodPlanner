import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import type { SessionStore } from '../src/session/session-store.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const EMAIL = 'jan@student.pk.edu.pl';

async function setup(t: Ctx) {
  const { pool } = await createMigratedTestDatabase(t);
  const base = createMemorySessionStore();
  const issued: string[] = [];
  const sessionStore: SessionStore = {
    ...base,
    async issue(userId, credential) {
      issued.push(userId);
      return base.issue(userId, credential);
    },
  };
  const app = buildApp({ mailer: createMemoryMailer(), db: pool, sessionStore, accounts: createAccountsRepo(pool), verification: createTestVerification(pool) });
  t.after(() => app.close());
  const signUp = (email: string, password = PASSWORD) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password } });
  const signIn = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/auth/sign-in', payload: payload as object });
  const verify = (email: string) =>
    pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [email]);
  const idOf = async (email: string): Promise<string> =>
    (await pool.query('SELECT id FROM app_user WHERE email = $1', [email])).rows[0].id;
  return { pool, sessionStore, issued, signUp, signIn, verify, idOf };
}

test('a verified account with the right password gets 200, a token and its user', async (t) => {
  const { sessionStore, signUp, signIn, verify, idOf } = await setup(t);
  await signUp(EMAIL);
  const created = { id: await idOf(EMAIL) };
  await verify(EMAIL);
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.deepEqual(body.user, { id: created.id, email: EMAIL, role: 'student' });
  assert.equal(await sessionStore.resolve(body.token), created.id);
});

test('a session refused for a changed password hash answers 401 invalid-credentials', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createMemorySessionStore({ currentHash: async () => 'changed-in-between' }),
    accounts: createAccountsRepo(pool),
    verification: createTestVerification(pool),
  });
  t.after(() => app.close());
  await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email: EMAIL, password: PASSWORD } });
  await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [EMAIL]);
  const response = await app.inject({ method: 'POST', url: '/auth/sign-in', payload: { email: EMAIL, password: PASSWORD } });
  assert.equal(response.statusCode, 401);
  assert.equal(response.body, '{"error":"invalid-credentials"}');
});

test('the response body does not contain the password or its hash', async (t) => {
  const { signUp, signIn, verify } = await setup(t);
  await signUp(EMAIL);
  await verify(EMAIL);
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.body.includes(PASSWORD), false);
  assert.equal(response.body.includes('argon2'), false);
});

test('the e-mail is matched trimmed and in any letter case', async (t) => {
  const { signUp, signIn, verify } = await setup(t);
  await signUp(EMAIL);
  await verify(EMAIL);
  const response = await signIn({ email: '  Jan@Student.PK.edu.pl ', password: PASSWORD });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().user.email, EMAIL);
});

test('an unverified account with the right password gets 403 unverified and no session', async (t) => {
  const { issued, signUp, signIn } = await setup(t);
  await signUp(EMAIL);
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), { error: 'unverified' });
  assert.deepEqual(issued, []);
});

test('a wrong password gets 401 invalid-credentials and no session', async (t) => {
  const { issued, signUp, signIn, verify } = await setup(t);
  await signUp(EMAIL);
  await verify(EMAIL);
  const response = await signIn({ email: EMAIL, password: 'wrong-password-123' });
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), { error: 'invalid-credentials' });
  assert.deepEqual(issued, []);
});

test('an unknown e-mail gets 401 invalid-credentials and no session', async (t) => {
  const { issued, signIn } = await setup(t);
  const response = await signIn({ email: 'nobody@student.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), { error: 'invalid-credentials' });
  assert.deepEqual(issued, []);
});

test('an unverified account with a wrong password gets 401 and not 403', async (t) => {
  const { issued, signUp, signIn } = await setup(t);
  await signUp(EMAIL);
  const response = await signIn({ email: EMAIL, password: 'wrong-password-123' });
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), { error: 'invalid-credentials' });
  assert.deepEqual(issued, []);
});

test('extra fields in the sign-in body are stripped and sign-in still succeeds', async (t) => {
  const { signUp, signIn, verify } = await setup(t);
  await signUp(EMAIL);
  await verify(EMAIL);
  const response = await signIn({ email: EMAIL, password: PASSWORD, role: 'admin' });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().user.role, 'student');
});

test('an active starosta assignment makes the signed-in role starosta', async (t) => {
  const { pool, signUp, signIn, verify, idOf } = await setup(t);
  await signUp(EMAIL);
  const id = await idOf(EMAIL);
  await verify(EMAIL);
  await pool.query("INSERT INTO role_assignment (user_id, role, scope) VALUES ($1, 'starosta', 'group-1')", [id]);
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.json().user.role, 'starosta');
});

test('an active admin assignment wins over starosta', async (t) => {
  const { pool, signUp, signIn, verify, idOf } = await setup(t);
  await signUp(EMAIL);
  const id = await idOf(EMAIL);
  await verify(EMAIL);
  await pool.query(
    "INSERT INTO role_assignment (user_id, role, scope) VALUES ($1, 'starosta', 'group-1'), ($1, 'admin', NULL)",
    [id],
  );
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.json().user.role, 'admin');
});

test('an inactive assignment is ignored', async (t) => {
  const { pool, signUp, signIn, verify, idOf } = await setup(t);
  await signUp(EMAIL);
  const id = await idOf(EMAIL);
  await verify(EMAIL);
  await pool.query("INSERT INTO role_assignment (user_id, role, active) VALUES ($1, 'admin', false)", [id]);
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.json().user.role, 'student');
});

test('a lecturer keeps the lecturer role without assignments', async (t) => {
  const { signUp, signIn, verify } = await setup(t);
  await signUp('anna@pk.edu.pl');
  await verify('anna@pk.edu.pl');
  const response = await signIn({ email: 'anna@pk.edu.pl', password: PASSWORD });
  assert.equal(response.json().user.role, 'lecturer');
});

test('a doctoral student signs in with the student role', async (t) => {
  const { signUp, signIn, verify } = await setup(t);
  await signUp('marek@doktorant.pk.edu.pl');
  await verify('marek@doktorant.pk.edu.pl');
  const response = await signIn({ email: 'marek@doktorant.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().user.role, 'student');
});

test('email_domain_role rows in the database drive sign-in domain acceptance and malformed domains return 401', async (t) => {
  const { pool, issued, signUp, signIn, verify } = await setup(t);
  await pool.query("INSERT INTO email_domain_role (domain, role) VALUES ('custom.pk.edu.pl', 'lecturer')");
  await signUp('guest@custom.pk.edu.pl');
  await verify('guest@custom.pk.edu.pl');
  const allowed = await signIn({ email: 'guest@custom.pk.edu.pl', password: PASSWORD });
  assert.equal(allowed.statusCode, 200);
  assert.equal(allowed.json().user.role, 'lecturer');

  await pool.query("DELETE FROM email_domain_role WHERE domain = 'custom.pk.edu.pl'");
  const denied = await signIn({ email: 'guest@custom.pk.edu.pl', password: PASSWORD });
  assert.equal(denied.statusCode, 401);
  assert.deepEqual(denied.json(), { error: 'invalid-credentials' });

  const malformed = await signIn({ email: 'a@student\u0000.pk.edu.pl', password: PASSWORD });
  assert.equal(malformed.statusCode, 401);
  assert.deepEqual(malformed.json(), { error: 'invalid-credentials' });
  assert.equal(issued.length, 1);
});

test('missing, non-string and oversized fields are rejected with invalid-input and no session', async (t) => {
  const { issued, signIn } = await setup(t);
  const payloads = [
    {},
    { email: EMAIL },
    { password: PASSWORD },
    { email: 5, password: PASSWORD },
    { email: EMAIL, password: 12345678901 },
    { email: [EMAIL], password: PASSWORD },
    { email: EMAIL, password: 'x'.repeat(257) },
  ];
  for (const payload of payloads) {
    const response = await signIn(payload);
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
  assert.deepEqual(issued, []);
});
