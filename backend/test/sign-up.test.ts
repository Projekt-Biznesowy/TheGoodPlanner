import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import argon2 from 'argon2';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { CODE_TTL_MS } from '../src/accounts/verification-code.ts';
import { RESEND_COOLDOWN_SECONDS, createResendLimiter } from '../src/accounts/resend-limiter.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createTestVerification } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

async function setup(t: Ctx, logger?: { stream?: Writable }) {
  const { pool } = await createMigratedTestDatabase(t);
  const mailer = createMemoryMailer();
  const verification = createTestVerification(pool);
  const app = buildApp({
    mailer,
    verification,
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool),
    resendLimiter: createResendLimiter({ cooldownMs: 0 }),
    ...(logger ? { logger } : {}),
  });
  t.after(() => app.close());
  const signUp = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: payload as object });
  return { pool, app, signUp, mailer, verification };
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
    status: 'pending-verification',
    email: 'marek@doktorant.pk.edu.pl',
    role: 'student',
    expiresInSeconds: CODE_TTL_MS / 1000,
    resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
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
  assert.deepEqual(removed.json(), { error: 'unsupported-domain' });
});

test('the e-mail is stored trimmed and lower-cased', async (t) => {
  const { pool, signUp } = await setup(t);
  await signUp({ email: '  Jan.Kowalski@Student.PK.edu.pl ', password: PASSWORD });
  const { rows } = await pool.query('SELECT email FROM app_user');
  assert.equal(rows[0].email, 'jan.kowalski@student.pk.edu.pl');
});

test('domains outside the table are rejected with unsupported-domain, nothing is stored and no mail is sent', async (t) => {
  const { pool, signUp, mailer } = await setup(t);
  for (const email of ['a@gmail.com', 'a@evilpk.edu.pl', 'a@pk.edu.pl.evil.com', 'a@x.pk.edu.pl']) {
    const response = await signUp({ email, password: PASSWORD });
    assert.equal(response.statusCode, 400, email);
    assert.deepEqual(response.json(), { error: 'unsupported-domain' }, email);
  }
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(rows[0].n, 0);
  assert.equal(mailer.sent.length, 0);
});

test('malformed e-mail addresses are rejected with invalid-input and nothing is stored', async (t) => {
  const { pool, signUp } = await setup(t);
  const emails = [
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
  await pool.query('UPDATE app_user SET email_verified_at = now()');
  const response = await signUp({ email: 'JAN@Student.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.json(), { error: 'email-taken' });
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(rows[0].n, 1);
});

test('two concurrent sign-ups with the same new e-mail give one 201 and one 409 and leave one account, one live code and one mail', async (t) => {
  const { pool, signUp, mailer } = await setup(t);
  const body = { email: 'race@student.pk.edu.pl', password: PASSWORD };
  const results = await Promise.all([signUp(body), signUp(body)]);
  assert.deepEqual(results.map((r) => r.statusCode).sort(), [201, 409]);
  assert.equal(mailer.sent.length, 1);
  const users = await pool.query('SELECT count(*)::int AS n FROM app_user');
  assert.equal(users.rows[0].n, 1);
  const live = await pool.query('SELECT count(*)::int AS n FROM email_verification WHERE used_at IS NULL');
  assert.equal(live.rows[0].n, 1);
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
    mailer: createMemoryMailer(),
    db: { query: async () => ({}) },
    sessionStore: createMemorySessionStore(),
    accounts: {
      registerPending: async () => {
        throw new Error('connection to db-secret-host refused');
      },
      inTransaction: async () => {
        throw new Error('not used');
      },
      verifyPendingEmail: async () => {
        throw new Error('not used');
      },
      resetPassword: async () => {
        throw new Error('not used');
      },
      findByEmail: async () => undefined,
      findByPkEmail: async () => undefined,
      findPrincipalById: async () => undefined,
      findDomainRole: async () => 'student',
    },
    verification: stubAccountDeps().verification,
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

test('sign-up on student.pk.edu.pl yields the student role and sends one code to that address', async (t) => {
  const { signUp, mailer } = await setup(t);
  const response = await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.json(), {
    status: 'pending-verification',
    email: 'jan@student.pk.edu.pl',
    role: 'student',
    expiresInSeconds: CODE_TTL_MS / 1000,
    resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
  });
  assert.equal(mailer.sent.length, 1);
  assert.equal(mailer.last()!.to, 'jan@student.pk.edu.pl');
});

test('sign-up on pk.edu.pl yields the lecturer role', async (t) => {
  const { signUp } = await setup(t);
  const response = await signUp({ email: 'anna@pk.edu.pl', password: PASSWORD });
  assert.equal(response.statusCode, 201);
  assert.equal(response.json().role, 'lecturer');
});

test('a role of admin or starosta in the body is ignored and creates no role assignment', async (t) => {
  const { pool, signUp } = await setup(t);
  for (const [i, role] of ['admin', 'starosta'].entries()) {
    const response = await signUp({ email: `u${i}@student.pk.edu.pl`, password: PASSWORD, role });
    assert.equal(response.statusCode, 201);
    assert.equal(response.json().role, 'student');
  }
  const users = await pool.query('SELECT base_role FROM app_user');
  assert.deepEqual(users.rows.map((r) => r.base_role), ['student', 'student']);
  const assignments = await pool.query('SELECT count(*)::int AS n FROM role_assignment');
  assert.equal(assignments.rows[0].n, 0);
});

test('the code in the e-mail verifies through the repository for the new account', async (t) => {
  const { pool, signUp, mailer, verification } = await setup(t);
  await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  const code = mailer.last()!.text.match(/\b\d{6}\b/)![0];
  const { rows } = await pool.query('SELECT id FROM app_user');
  assert.equal(await verification.attempt(rows[0].id, 'email-verify', code), 'ok');
});

test('the code is stored only as a hash', async (t) => {
  const { pool, signUp, mailer } = await setup(t);
  await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  const code = mailer.last()!.text.match(/\b\d{6}\b/)![0];
  const { rows } = await pool.query('SELECT code_hash FROM email_verification');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].code_hash.length, 32);
  assert.equal(rows[0].code_hash.toString('utf8').includes(code), false);
});

test('signing up again on an unverified address answers 409 email-taken and keeps the first password, role and code', async (t) => {
  const { pool, signUp, mailer, verification } = await setup(t);
  await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  const code = mailer.last()!.text.match(/\b\d{6}\b/)![0];
  const before = await pool.query('SELECT id, password_hash, base_role FROM app_user');
  await pool.query("UPDATE email_domain_role SET role = 'lecturer' WHERE domain = 'student.pk.edu.pl'");
  const again = await signUp({ email: 'JAN@student.pk.edu.pl', password: 'another-long-password' });
  assert.equal(again.statusCode, 409);
  assert.deepEqual(again.json(), { error: 'email-taken' });
  assert.equal(mailer.sent.length, 1);
  const after = await pool.query('SELECT id, password_hash, base_role FROM app_user');
  assert.deepEqual(after.rows, before.rows);
  assert.equal(after.rows[0].base_role, 'student');
  assert.equal(await verification.attempt(after.rows[0].id, 'email-verify', code), 'ok');
});

test('signing up on a verified address answers 409 email-taken, keeps the password and sends no mail', async (t) => {
  const { pool, signUp, mailer } = await setup(t);
  await signUp({ email: 'jan@student.pk.edu.pl', password: PASSWORD });
  await pool.query('UPDATE app_user SET email_verified_at = now()');
  mailer.clear();
  const response = await signUp({ email: 'jan@student.pk.edu.pl', password: 'another-long-password' });
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.json(), { error: 'email-taken' });
  assert.equal(mailer.sent.length, 0);
  const { rows } = await pool.query('SELECT password_hash FROM app_user');
  assert.equal(await argon2.verify(rows[0].password_hash, PASSWORD), true);
});

test('a mailer failure answers 500 internal and leaves no account and no code', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({
    mailer: {
      send: async () => {
        throw new Error('smtp down');
      },
    },
    verification: createTestVerification(pool),
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool),
  });
  t.after(() => app.close());
  const response = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: 'jan@student.pk.edu.pl', password: PASSWORD },
  });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
  const users = await pool.query('SELECT count(*)::int AS n FROM app_user');
  const codes = await pool.query('SELECT count(*)::int AS n FROM email_verification');
  assert.equal(users.rows[0].n, 0);
  assert.equal(codes.rows[0].n, 0);
});

test('a mailer failure does not put the code or the SMTP error in the logs or the response', async (t) => {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(chunk.toString());
      cb();
    },
  });
  const { pool } = await createMigratedTestDatabase(t);
  let issued = '';
  const inner = createTestVerification(pool);
  const app = buildApp({
    mailer: {
      send: async () => {
        throw Object.assign(new Error('mail delivery failed'), { code: 'ECONNREFUSED' });
      },
    },
    verification: {
      ...inner,
      issue: async (...args) => {
        const result = await inner.issue(...args);
        issued = result.code;
        return result;
      },
    },
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool),
    logger: { stream },
  });
  t.after(() => app.close());
  const response = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: 'jan@student.pk.edu.pl', password: PASSWORD },
  });
  assert.equal(response.statusCode, 500);
  assert.match(issued, /^\d{6}$/);
  assert.equal(chunks.join('').includes(issued), false);
  assert.equal(response.body.includes(issued), false);
});
