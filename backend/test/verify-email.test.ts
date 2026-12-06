import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createAttemptLimiter } from '../src/accounts/attempt-limiter.ts';
import { createResendLimiter } from '../src/accounts/resend-limiter.ts';
import { verifyPassword } from '../src/accounts/password.ts';
import { CODE_TTL_MS } from '../src/accounts/verification-code.ts';
import { createVerificationRepo } from '../src/accounts/verification-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { TEST_VERIFICATION_KEY } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const OTHER_PASSWORD = 'squatter-chosen-password';
const EMAIL = 'jan@student.pk.edu.pl';
const WRONG_CODE_BODY = '{"error":"invalid-code"}';

async function setup(t: Ctx, withLogs = false) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = new Date('2026-12-01T10:00:00.000Z');
  let output = '';
  const stream = new Writable({
    write(chunk, _enc, cb) {
      output += chunk.toString();
      cb();
    },
  });
  const mailer = createMemoryMailer();
  const sessionStore = createMemorySessionStore();
  const passwordChecks: string[] = [];
  const app = buildApp({
    mailer,
    db: pool,
    sessionStore,
    accounts: createAccountsRepo(pool),
    verification: createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY, now: () => time }),
    attemptLimiter: createAttemptLimiter({ now: () => time.getTime() }),
    resendLimiter: createResendLimiter({ now: () => time.getTime(), cooldownMs: 0 }),
    verifyPassword: (input) => {
      passwordChecks.push(input.storedHash);
      return verifyPassword(input);
    },
    ...(withLogs ? { logger: { stream, level: 'debug' as const } } : {}),
  });
  t.after(() => app.close());
  const signUp = (email = EMAIL, password = PASSWORD) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password } });
  const verify = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/auth/verify-email', payload: payload as object });
  const signIn = (email = EMAIL, password = PASSWORD) =>
    app.inject({ method: 'POST', url: '/auth/sign-in', payload: { email, password } });
  const mailedCode = () => mailer.last()!.text.match(/\d{6}/)![0];
  const wrongCode = () => (mailedCode() === '000000' ? '000001' : '000000');
  const advance = (ms: number) => {
    time = new Date(time.getTime() + ms);
  };
  const row = async (email = EMAIL) =>
    (
      await pool.query(
        `SELECT u.email_verified_at, v.attempts, v.used_at FROM app_user u
           JOIN email_verification v ON v.user_id = u.id WHERE u.email = $1
          ORDER BY v.created_at DESC LIMIT 1`,
        [email],
      )
    ).rows[0];
  return {
    pool,
    app,
    mailer,
    sessionStore,
    passwordChecks,
    signUp,
    verify,
    signIn,
    mailedCode,
    wrongCode,
    advance,
    row,
    logs: () => output,
  };
}

test('the right code and password verify the account, answer 200 with a token and the user', async (t) => {
  const { pool, signUp, verify, mailedCode, sessionStore } = await setup(t);
  await signUp();
  const response = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(response.statusCode, 200);
  const body = response.json();
  const { rows } = await pool.query('SELECT id, email_verified_at FROM app_user');
  assert.deepEqual(Object.keys(body).sort(), ['token', 'user']);
  assert.deepEqual(body.user, { id: rows[0].id, email: EMAIL, role: 'student' });
  assert.notEqual(rows[0].email_verified_at, null);
  assert.equal(await sessionStore.resolve(body.token), rows[0].id);
});

test('the token from verify-email opens GET /auth/me', async (t) => {
  const { app, signUp, verify, mailedCode } = await setup(t);
  await signUp();
  const { token, user } = (await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD })).json();
  const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${token}` } });
  assert.equal(me.statusCode, 200);
  assert.deepEqual(me.json(), user);
});

test('after verification the normal sign-in works without touching the database by hand', async (t) => {
  const { signUp, verify, signIn, mailedCode } = await setup(t);
  await signUp();
  assert.equal((await signIn()).statusCode, 403);
  await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal((await signIn()).statusCode, 200);
});

test('a lecturer address gets the lecturer role in the verify-email answer', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp('anna@pk.edu.pl');
  const response = await verify({ email: 'anna@pk.edu.pl', code: mailedCode(), password: PASSWORD });
  assert.equal(response.json().user.role, 'lecturer');
});

test('the e-mail is matched case-insensitively and trimmed', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp();
  const response = await verify({ email: '  JAN@Student.PK.edu.pl ', code: mailedCode(), password: PASSWORD });
  assert.equal(response.statusCode, 200);
});

test('a wrong code answers 400 invalid-code, leaves the account unverified and issues no token', async (t) => {
  const { signUp, verify, wrongCode, row } = await setup(t);
  await signUp();
  const response = await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body, WRONG_CODE_BODY);
  assert.equal((await row()).email_verified_at, null);
});

test('a wrong code increments the attempt counter and the increment stays committed', async (t) => {
  const { signUp, verify, wrongCode, row } = await setup(t);
  await signUp();
  await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
  await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
  assert.equal((await row()).attempts, 2);
});

test('a code older than 15 minutes answers 400 code-expired even when it is right', async (t) => {
  const { signUp, verify, mailedCode, advance, row } = await setup(t);
  await signUp();
  advance(CODE_TTL_MS);
  const response = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'code-expired' });
  assert.equal((await row()).email_verified_at, null);
});

test('a code one millisecond before expiry is still accepted', async (t) => {
  const { signUp, verify, mailedCode, advance } = await setup(t);
  await signUp();
  advance(CODE_TTL_MS - 1);
  const response = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(response.statusCode, 200);
});

test('the sixth attempt answers 400 code-blocked even with the right code', async (t) => {
  const { signUp, verify, mailedCode, wrongCode, row } = await setup(t);
  await signUp();
  for (let i = 0; i < 5; i += 1) {
    const response = await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
    assert.equal(response.body, WRONG_CODE_BODY);
  }
  const sixth = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(sixth.statusCode, 400);
  assert.deepEqual(sixth.json(), { error: 'code-blocked' });
  const stored = await row();
  assert.equal(stored.email_verified_at, null);
  assert.equal(stored.attempts, 5);
});

test('a used code answers invalid-code the second time', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp();
  const code = mailedCode();
  assert.equal((await verify({ email: EMAIL, code, password: PASSWORD })).statusCode, 200);
  const again = await verify({ email: EMAIL, code, password: PASSWORD });
  assert.equal(again.statusCode, 400);
  assert.equal(again.body, WRONG_CODE_BODY);
});

test('a wrong password answers byte-identically to a wrong code and starts no session', async (t) => {
  const { signUp, verify, mailedCode, wrongCode, row } = await setup(t);
  await signUp();
  const wrongPassword = await verify({ email: EMAIL, code: mailedCode(), password: 'not-the-password-1' });
  const wrongCodeResponse = await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
  assert.equal(wrongPassword.statusCode, wrongCodeResponse.statusCode);
  assert.equal(wrongPassword.body, wrongCodeResponse.body);
  assert.equal(wrongPassword.body, WRONG_CODE_BODY);
  assert.equal((await row()).email_verified_at, null);
});

test('a wrong password does not consume a code attempt', async (t) => {
  const { signUp, verify, mailedCode, row } = await setup(t);
  await signUp();
  for (let i = 0; i < 4; i += 1) {
    await verify({ email: EMAIL, code: mailedCode(), password: `not-the-password-${i}` });
  }
  assert.equal((await row()).attempts, 0);
  const response = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(response.statusCode, 200);
});

test('an unknown address, a verified account, a foreign domain and a malformed code answer like a wrong code', async (t) => {
  const { signUp, verify, signIn, mailedCode, wrongCode } = await setup(t);
  await signUp('verified@student.pk.edu.pl');
  await verify({ email: 'verified@student.pk.edu.pl', code: mailedCode(), password: PASSWORD });
  await signUp();
  const attempts = [
    { email: 'nobody@student.pk.edu.pl', code: '123456', password: PASSWORD },
    { email: 'verified@student.pk.edu.pl', code: mailedCode(), password: PASSWORD },
    { email: 'jan@gmail.com', code: '123456', password: PASSWORD },
    { email: EMAIL, code: 'abcdef', password: PASSWORD },
    { email: EMAIL, code: wrongCode(), password: PASSWORD },
  ];
  for (const payload of attempts) {
    const response = await verify(payload);
    assert.equal(response.statusCode, 400);
    assert.equal(response.body, WRONG_CODE_BODY);
  }
  assert.equal((await signIn('verified@student.pk.edu.pl')).statusCode, 200);
});

test('every request runs one password check, against the dummy hash when there is no pending account', async (t) => {
  const { signUp, verify, passwordChecks, wrongCode, mailedCode } = await setup(t);
  await signUp();
  passwordChecks.length = 0;
  await verify({ email: 'nobody@student.pk.edu.pl', code: '123456', password: PASSWORD });
  await verify({ email: 'jan@gmail.com', code: '123456', password: PASSWORD });
  await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
  assert.equal(passwordChecks.length, 3);
  const dummyHash = passwordChecks[0];
  assert.equal(passwordChecks[0], passwordChecks[1]);
  assert.notEqual(passwordChecks[0], passwordChecks[2]);
  await signUp('verified@student.pk.edu.pl');
  await verify({ email: 'verified@student.pk.edu.pl', code: mailedCode(), password: PASSWORD });
  passwordChecks.length = 0;
  await verify({ email: 'verified@student.pk.edu.pl', code: '123456', password: PASSWORD });
  assert.deepEqual(passwordChecks, [dummyHash]);
});

test("a squatter's account is not verified when the address owner enters the code with their own password", async (t) => {
  const { signUp, verify, signIn, mailedCode, row } = await setup(t);
  const squat = await signUp(EMAIL, OTHER_PASSWORD);
  assert.equal(squat.statusCode, 201);
  const ownerSignUp = await signUp(EMAIL, PASSWORD);
  assert.equal(ownerSignUp.statusCode, 409);
  const ownerAttempt = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(ownerAttempt.statusCode, 400);
  assert.equal(ownerAttempt.body, WRONG_CODE_BODY);
  const stored = await row();
  assert.equal(stored.email_verified_at, null);
  assert.equal(stored.attempts, 0);
  assert.equal((await signIn(EMAIL, OTHER_PASSWORD)).statusCode, 403);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 401);
});

test('a right code and the old password after the hash changed answer invalid-code and leave the code unused', async (t) => {
  const { pool, signUp, verify, mailedCode, row } = await setup(t);
  await signUp();
  const code = mailedCode();
  const original = await pool.query('SELECT password_hash FROM app_user');
  await pool.query('UPDATE app_user SET password_hash = $1', ['changed-' + original.rows[0].password_hash]);
  const response = await verify({ email: EMAIL, code, password: PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body, WRONG_CODE_BODY);
  const stored = await row();
  assert.equal(stored.email_verified_at, null);
  assert.equal(stored.used_at, null);
});

test('a right code for an account verified in the meantime answers invalid-code and leaves the code unused', async (t) => {
  const { pool, signUp, mailedCode, row } = await setup(t);
  await signUp();
  const code = mailedCode();
  const { rows } = await pool.query('SELECT id, password_hash FROM app_user');
  await pool.query('UPDATE app_user SET email_verified_at = now()');
  const verification = createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY, now: () => new Date('2026-12-01T10:00:00.000Z') });
  const result = await createAccountsRepo(pool).verifyPendingEmail(rows[0].id, rows[0].password_hash, (client) =>
    verification.attempt(rows[0].id, 'email-verify', code, client),
  );
  assert.equal(result, 'invalid-code');
  const stored = await row();
  assert.equal(stored.used_at, null);
  assert.equal(stored.attempts, 0);
});

test('earlier wrong passwords do not block the first sign-in after a successful verify', async (t) => {
  const { signUp, verify, signIn, mailedCode } = await setup(t);
  await signUp();
  for (let i = 0; i < 4; i += 1) {
    await verify({ email: EMAIL, code: mailedCode(), password: `not-the-password-${i}` });
  }
  assert.equal((await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD })).statusCode, 200);
  assert.equal((await signIn()).statusCode, 200);
});

test('repeated wrong passwords hit the sign-in limit and answer 429 with Retry-After', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp();
  for (let i = 0; i < 5; i += 1) {
    const response = await verify({ email: EMAIL, code: mailedCode(), password: `not-the-password-${i}` });
    assert.equal(response.statusCode, 400);
  }
  const limited = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(limited.statusCode, 429);
  assert.deepEqual(limited.json(), { error: 'too-many-attempts' });
  assert.ok(Number(limited.headers['retry-after']) >= 1);
});

test('wrong passwords on verify-email and on sign-in share one budget per e-mail', async (t) => {
  const { signUp, verify, signIn, mailedCode } = await setup(t);
  await signUp();
  for (let i = 0; i < 3; i += 1) await signIn(EMAIL, `not-the-password-${i}`);
  for (let i = 0; i < 2; i += 1) {
    await verify({ email: EMAIL, code: mailedCode(), password: `not-the-password-${i}` });
  }
  const limited = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(limited.statusCode, 429);
});

test('wrong codes with the right password do not use up the password budget', async (t) => {
  const { signUp, verify, wrongCode, mailedCode } = await setup(t);
  await signUp();
  for (let i = 0; i < 5; i += 1) await verify({ email: EMAIL, code: wrongCode(), password: PASSWORD });
  const response = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'code-blocked' });
});

test('a missing field, a wrong type and a blank e-mail answer 400 without a session', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp();
  const code = mailedCode();
  for (const payload of [
    { email: EMAIL, code },
    { email: EMAIL, password: PASSWORD },
    { code, password: PASSWORD },
    { email: EMAIL, code: 123456, password: PASSWORD },
    { email: '   ', code, password: PASSWORD },
  ]) {
    const response = await verify(payload);
    assert.equal(response.statusCode, 400);
    assert.equal('token' in response.json(), false);
  }
});

test('an extra role field is ignored and the role comes from the account', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp();
  const response = await verify({ email: EMAIL, code: mailedCode(), password: PASSWORD, role: 'admin' });
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().user.role, 'student');
});

test('the response never contains the code, the password or a hash', async (t) => {
  const { signUp, verify, mailedCode } = await setup(t);
  await signUp();
  const code = mailedCode();
  const response = await verify({ email: EMAIL, code, password: PASSWORD });
  assert.equal(response.body.includes(PASSWORD), false);
  assert.equal(response.body.includes(code), false);
  assert.equal(response.body.includes('argon2'), false);
});

test('neither the code nor the password reaches the log, on success or failure', async (t) => {
  const { signUp, verify, mailedCode, logs } = await setup(t, true);
  await signUp();
  const code = mailedCode();
  await verify({ email: EMAIL, code: '654321', password: 'logged-wrong-password-9' });
  await verify({ email: EMAIL, code: '654321', password: PASSWORD });
  await verify({ email: EMAIL, code, password: PASSWORD });
  const output = logs();
  assert.ok(output.includes('/auth/verify-email'));
  assert.equal(output.includes(code), false);
  assert.equal(output.includes('654321'), false);
  assert.equal(output.includes(PASSWORD), false);
  assert.equal(output.includes('logged-wrong-password-9'), false);
});

test('a failing session store answers 500 but leaves the verification committed', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const mailer = createMemoryMailer();
  const app = buildApp({
    mailer,
    db: pool,
    sessionStore: {
      ...createMemorySessionStore(),
      async issue() {
        throw new Error('session store down');
      },
    },
    accounts: createAccountsRepo(pool),
    verification: createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY }),
  });
  t.after(() => app.close());
  await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email: EMAIL, password: PASSWORD } });
  const response = await app.inject({
    method: 'POST',
    url: '/auth/verify-email',
    payload: { email: EMAIL, code: mailer.last()!.text.match(/\d{6}/)![0], password: PASSWORD },
  });
  assert.equal(response.statusCode, 500);
  const { rows } = await pool.query('SELECT email_verified_at FROM app_user');
  assert.notEqual(rows[0].email_verified_at, null);
});
