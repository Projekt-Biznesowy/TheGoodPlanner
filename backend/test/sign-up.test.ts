import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import argon2 from 'argon2';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

async function setup(t: Ctx, logger?: { stream?: Writable }) {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool),
    ...(logger ? { logger } : {}),
  });
  t.after(() => app.close());
  const signUp = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: payload as object });
  return { pool, app, signUp };
}

const PASSWORD = 'correct-horse-battery';

test('sign-up with a student domain creates an unverified student and answers 201 without a token', async (t) => {
  const { pool, signUp } = await setup(t);
  const response = await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 201);
  assert.equal('token' in response.json(), false);
  const { rows } = await pool.query('SELECT email, base_role, email_verified_at FROM app_user');
  assert.deepEqual(rows, [{ email: 'jan@student.pk.edu.pl', base_role: 'student', email_verified_at: null }]);
});

test('sign-up with the doctoral domain creates an unverified student', async (t) => {
  const { pool, signUp } = await setup(t);
  const response = await signUp({ email: 'marek@doktorant.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.json(), {
    id: response.json().id,
    email: 'marek@doktorant.pk.edu.pl',
    role: 'student',
    verified: false,
  });
  const { rows } = await pool.query('SELECT email, base_role, email_verified_at FROM app_user');
  assert.deepEqual(rows, [{ email: 'marek@doktorant.pk.edu.pl', base_role: 'student', email_verified_at: null }]);
});

test('sign-up with the staff domain creates a lecturer', async (t) => {
  const { pool, signUp } = await setup(t);
  const response = await signUp({ email: 'anna@pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 201);
  const { rows } = await pool.query('SELECT base_role FROM app_user');
  assert.equal(rows[0].base_role, 'lecturer');
});

test('email_domain_role rows in the database drive sign-up domain acceptance', async (t) => {
  const { pool, signUp } = await setup(t);
  await pool.query("INSERT INTO email_domain_role (domain, role) VALUES ('custom.pk.edu.pl', 'lecturer')");
  const added = await signUp({ email: 'guest@custom.pk.edu.pl', password: PASSWORD });
  assert.equal(added.statusCode, 201);
  assert.equal(added.json().role, 'lecturer');

  await pool.query("DELETE FROM email_domain_role WHERE domain = 'student.pk.edu.pl'");
  const removed = await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  assert.equal(removed.statusCode, 400);
  assert.deepEqual(removed.json(), { error: 'invalid-input' });
});

test('a role field sent by the client is ignored', async (t) => {
  const { pool, signUp } = await setup(t);
  const response = await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD, role: 'admin' });
  assert.equal(response.statusCode, 201);
  const { rows } = await pool.query('SELECT base_role FROM app_user');
  assert.equal(rows[0].base_role, 'student');
});

test('the e-mail is stored trimmed and lower-cased', async (t) => {
  const { pool, signUp } = await setup(t);
  await signUp({ email: '  Jan.Kowalski@Student.PK.edu.pl ', password: PASSWORD });
  const { rows } = await pool.query('SELECT email FROM app_user');
  assert.equal(rows[0].email, 'jan.kowalski@student.pk.edu.pl');
});

test('domains outside the table are rejected with invalid-input and nothing is stored', async (t) => {
  const { pool, signUp } = await setup(t);
  const emails = [
    'a@gmail.com',
    'a@evilpk.edu.pl',
    'a@pk.edu.pl.evil.com',
    'a@x.pk.edu.pl',
    'a@student.pk.edu.pl@evil.com',
    'a@pk\u0000.edu.pl',
    'a@<bad>.pk.edu.pl',
    '@pk.edu.pl',
    'no-at-sign',
    '',
  ];
  for (const email of emails) {
    const response = await signUp({ email, password: PASSWORD });
    assert.equal(response.statusCode, 400, email);
    assert.deepEqual(response.json(), { error: 'invalid-input' }, email);
  }
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(rows[0].n, 0);
});

test('a taken e-mail in any letter case answers 409 email-taken', async (t) => {
  const { pool, signUp } = await setup(t);
  await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  const response = await signUp({ email: 'JAN@Student.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.json(), { error: 'email-taken' });
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(rows[0].n, 1);
});

test('two concurrent sign-ups with the same e-mail give one 201 and one 409', async (t) => {
  const { signUp } = await setup(t);
  const body = { email: 'race@student.pk.edu.pl', password: PASSWORD };
  const results = await Promise.all([signUp(body), signUp(body)]);
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [201, 409]);
});

test('a password shorter than the minimum or longer than 256 characters is rejected with invalid-input', async (t) => {
  const { pool, signUp } = await setup(t);
  for (const password of ['x'.repeat(9), 'x'.repeat(257)]) {
    const response = await signUp({ email: 'jan@student.pk.edu.pl', password });
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
  const accepted = await signUp({ email: 'jan@student.pk.edu.pl', password: 'x'.repeat(256) });
  assert.equal(accepted.statusCode, 201);
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(rows[0].n, 1);
});

test('missing or non-string fields and malformed JSON are rejected with invalid-input', async (t) => {
  const { app, signUp } = await setup(t);
  for (const payload of [{}, { email: 'a@pk.edu.pl' }, { password: PASSWORD }, { email: 5, password: PASSWORD }]) {
    const response = await signUp(payload);
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
  const malformed = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    headers: { 'content-type': 'application/json' },
    payload: '{"email":',
  });
  assert.equal(malformed.statusCode, 400);
  assert.deepEqual(malformed.json(), { error: 'invalid-input' });
});

test('the stored password is an argon2id hash that verifies and never the plain text', async (t) => {
  const { pool, signUp } = await setup(t);
  await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  const { rows } = await pool.query('SELECT password_hash FROM app_user');
  const hash: string = rows[0].password_hash;
  assert.match(hash, /^\$argon2id\$/);
  assert.equal(hash.includes(PASSWORD), false);
  assert.equal(await argon2.verify(hash, PASSWORD), true);
});

test('the response body does not contain the password or its hash', async (t) => {
  const { signUp } = await setup(t);
  const response = await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  assert.equal(response.body.includes(PASSWORD), false);
  assert.equal(response.body.includes('argon2'), false);
});

test('the request body and password never appear in the logs', async (t) => {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(chunk.toString());
      cb();
    },
  });
  const { app, signUp } = await setup(t, { stream });
  app.addHook('preHandler', async (request) => {
    request.log.info({ body: request.body }, 'probe');
  });
  const secret = 'S3cret-passw0rd-for-logs';
  await signUp({ email: 'jan@student.pk.edu.pl', password: secret });
  await signUp({ email: 'bad@gmail.com', password: secret });
  const lines = chunks.join('').split('\n').filter(Boolean);
  assert.ok(lines.some((l) => l.includes('"incoming request"') && l.includes('/auth/sign-up')));
  assert.ok(lines.some((l) => l.includes('"body":"[Redacted]"')));
  assert.equal(lines.some((l) => l.includes(secret)), false);
});

test('e-mails with a NUL byte or markup characters in the local part are rejected with invalid-input', async (t) => {
  const { signUp } = await setup(t);
  for (const email of ['a\u0000b@student.pk.edu.pl', 'a<script>"@student.pk.edu.pl', `${'a'.repeat(65)}@pk.edu.pl`]) {
    const response = await signUp({ email, password: PASSWORD });
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
});

test('a numeric password and an array e-mail are rejected instead of coerced', async (t) => {
  const { pool, signUp } = await setup(t);
  const numeric = await signUp({ email: 'a@student.pk.edu.pl', password: 12345678901 });
  const array = await signUp({ email: ['c@student.pk.edu.pl'], password: PASSWORD });
  assert.equal(numeric.statusCode, 400);
  assert.equal(array.statusCode, 400);
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(rows[0].n, 0);
});

test('a body above the size limit is a client error and not a 500', async (t) => {
  const { signUp } = await setup(t);
  const response = await signUp({ email: 'a@student.pk.edu.pl', password: 'x'.repeat(2_000_000) });
  assert.equal(response.statusCode, 413);
  assert.deepEqual(response.json(), { error: 'invalid-input' });
});

test('a repository failure answers 500 internal without leaking details', async (t) => {
  const app = buildApp({
    db: { query: async () => ({}) },
    sessionStore: createMemorySessionStore(),
    accounts: {
      findByEmail: async () => undefined,
      findPrincipalById: async () => undefined,
      findDomainRole: async () => 'student',
      createAccount: async () => {
        throw new Error('connection to db-secret-host refused');
      },
    },
  });
  t.after(() => app.close());
  const response = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: 'jan@student.pk.edu.pl', password: PASSWORD },
  });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
  assert.equal(response.body.includes('db-secret-host'), false);
});
