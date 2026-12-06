import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo, type AccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createDispatchTracker } from '../src/accounts/dispatch-tracker.ts';
import { hashPassword } from '../src/accounts/password.ts';
import { createResendLimiter } from '../src/accounts/resend-limiter.ts';
import { buildApp } from '../src/app.ts';
import { createVerificationRepo } from '../src/accounts/verification-repo.ts';
import { createPool } from '../src/db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { TEST_VERIFICATION_KEY } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const PENDING = 'jan@student.pk.edu.pl';
const SECOND = 1000;
const MINUTE = 60 * SECOND;

async function setup(t: Ctx, limits: { signUpIpHourLimit?: number } = {}) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = Date.now();
  let failMail = false;
  let accountCalls = 0;
  let hashCalls = 0;
  const mailer = createMemoryMailer();
  const flakyMailer = {
    async send(message: Parameters<typeof mailer.send>[0]) {
      if (failMail) throw new Error('smtp down');
      await mailer.send(message);
    },
  };
  const base = createAccountsRepo(pool);
  const accounts = Object.fromEntries(
    Object.entries(base).map(([name, method]) => [
      name,
      (...args: unknown[]) => {
        accountCalls++;
        return (method as (...a: unknown[]) => unknown)(...args);
      },
    ]),
  ) as unknown as AccountsRepo;
  const dispatches = createDispatchTracker();
  const app = buildApp({
    dispatches,
    mailer: flakyMailer,
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts,
    verification: createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY, now: () => new Date(time) }),
    resendLimiter: createResendLimiter({ now: () => time, ...limits }),
    hashPassword: (password) => {
      hashCalls++;
      return hashPassword(password);
    },
  });
  t.after(() => app.close());
  const signUp = (email = PENDING) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: PASSWORD } });
  const resend = async (email = PENDING, purpose = 'email-verify') => {
    const response = await app.inject({ method: 'POST', url: '/auth/resend-code', payload: { email, purpose } });
    await dispatches.settled();
    return response;
  };
  const verify = (code: string, email = PENDING) =>
    app.inject({ method: 'POST', url: '/auth/verify-email', payload: { email, code, password: PASSWORD } });
  return {
    pool,
    app,
    mailer,
    signUp,
    resend,
    verify,
    mailedCode: () => mailer.last()!.text.match(/\d{6}/)![0],
    advance: (ms: number) => {
      time += ms;
    },
    failMail: (value: boolean) => {
      failMail = value;
    },
    accountCalls: () => accountCalls,
    hashCalls: () => hashCalls,
  };
}

test('resending for a pending account answers 200, mails a new code and kills the old one', async (t) => {
  const { pool, signUp, resend, verify, mailer, mailedCode, advance } = await setup(t);
  await signUp();
  advance(61 * SECOND);
  const response = await resend();
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { email: PENDING, expiresInSeconds: 900, resendAfterSeconds: 60 });
  assert.equal(mailer.sent.length, 2);
  const { rows } = await pool.query('SELECT used_at FROM email_verification ORDER BY created_at');
  assert.equal(rows.length, 2);
  assert.notEqual(rows[0].used_at, null);
  assert.equal(rows[1].used_at, null);
  const fresh = await verify(mailedCode());
  assert.equal(fresh.statusCode, 200);
  assert.equal(typeof fresh.json().token, 'string');
});

test('resending within 60 seconds of the sign-up code answers 429 resend-cooldown with the wait', async (t) => {
  const { signUp, resend, mailer, advance } = await setup(t);
  await signUp();
  advance(10 * SECOND);
  const response = await resend();
  assert.equal(response.statusCode, 429);
  assert.deepEqual(response.json(), { error: 'resend-cooldown', retryAfterSeconds: 50 });
  assert.equal(response.headers['retry-after'], '50');
  assert.equal(mailer.sent.length, 1);
});

test('resending at second 59 is refused and at second 61 allowed', async (t) => {
  const { signUp, resend, advance } = await setup(t);
  await signUp();
  advance(59 * SECOND);
  assert.equal((await resend()).statusCode, 429);
  advance(2 * SECOND);
  assert.equal((await resend()).statusCode, 200);
});

test('unknown, verified, non-PK and pending addresses get the same status and body and only the pending one is mailed', async (t) => {
  const { pool, signUp, resend, mailer, advance } = await setup(t);
  await signUp(PENDING);
  await signUp('done@student.pk.edu.pl');
  await pool.query("UPDATE app_user SET email_verified_at = now() WHERE email = 'done@student.pk.edu.pl'");
  advance(61 * SECOND);
  mailer.clear();
  const emails = [PENDING, 'done@student.pk.edu.pl', 'nobody@student.pk.edu.pl', 'x@gmail.com'];
  const first = [];
  for (const email of emails) {
    const response = await resend(email);
    first.push({ status: response.statusCode, body: response.body.replaceAll(email, 'E') });
  }
  assert.equal(new Set(first.map((a) => JSON.stringify(a))).size, 1);
  assert.equal(first[0]!.status, 200);
  assert.deepEqual(
    mailer.sent.map((m) => m.to),
    [PENDING],
  );
  const second = [];
  for (const email of emails) {
    const response = await resend(email);
    second.push({
      status: response.statusCode,
      body: response.body,
      retryAfter: response.headers['retry-after'],
    });
  }
  assert.equal(new Set(second.map((a) => JSON.stringify(a))).size, 1);
  assert.equal(second[0]!.status, 429);
  assert.equal(mailer.sent.length, 1);
});

test('password-reset resend mails a reset code only to an existing account', async (t) => {
  const { signUp, resend, mailer, advance } = await setup(t);
  await signUp();
  advance(61 * SECOND);
  mailer.clear();
  const known = await resend(PENDING, 'password-reset');
  const unknown = await resend('nobody@student.pk.edu.pl', 'password-reset');
  assert.equal(known.statusCode, 200);
  assert.equal(unknown.statusCode, 200);
  assert.equal(known.body.replace(PENDING, 'E'), unknown.body.replace('nobody@student.pk.edu.pl', 'E'));
  assert.equal(mailer.sent.length, 1);
  assert.equal(mailer.sent[0]!.to, PENDING);
  assert.match(mailer.sent[0]!.subject, /zmian/);
});

test('a second sign-up for the same address within 60 seconds is 429 before the 409', async (t) => {
  const { signUp } = await setup(t);
  assert.equal((await signUp()).statusCode, 201);
  const second = await signUp();
  assert.equal(second.statusCode, 429);
  assert.equal(second.json().error, 'resend-cooldown');
  assert.equal(second.headers['retry-after'], '60');
});

test('a second sign-up for the same address after the cooldown reaches the 409', async (t) => {
  const { signUp, advance } = await setup(t);
  await signUp();
  advance(61 * SECOND);
  assert.equal((await signUp()).statusCode, 409);
});

test('sign-ups for different new addresses within 60 seconds are all accepted', async (t) => {
  const { signUp } = await setup(t);
  assert.equal((await signUp('a@student.pk.edu.pl')).statusCode, 201);
  assert.equal((await signUp('b@student.pk.edu.pl')).statusCode, 201);
});

test('a limited sign-up neither hashes the password nor touches the accounts repository', async (t) => {
  const { signUp, hashCalls, accountCalls, mailer } = await setup(t);
  await signUp();
  const hashed = hashCalls();
  const touched = accountCalls();
  assert.equal(hashed, 1);
  const limited = await signUp();
  assert.equal(limited.statusCode, 429);
  assert.equal(hashCalls(), hashed);
  assert.equal(accountCalls(), touched);
  assert.equal(mailer.sent.length, 1);
});

test('a limited resend does not touch the accounts repository', async (t) => {
  const { signUp, resend, accountCalls } = await setup(t);
  await signUp();
  const touched = accountCalls();
  assert.equal((await resend()).statusCode, 429);
  assert.equal(accountCalls(), touched);
});

test('a mail failure on resend still answers 200 and the old code still verifies the account', async (t) => {
  const { signUp, resend, verify, mailedCode, advance, failMail, pool, mailer } = await setup(t);
  await signUp();
  const oldCode = mailedCode();
  advance(61 * SECOND);
  failMail(true);
  const failed = await resend();
  assert.equal(failed.statusCode, 200);
  assert.equal(mailer.sent.length, 1);
  failMail(false);
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM email_verification WHERE used_at IS NULL');
  assert.equal(rows[0].n, 1);
  const response = await verify(oldCode);
  assert.equal(response.statusCode, 200);
});

test('at most 10 email-verify codes per address are issued in 24 hours and the 11th is refused', async (t) => {
  const { signUp, resend, mailer, advance } = await setup(t);
  assert.equal((await signUp()).statusCode, 201);
  for (let i = 0; i < 9; i++) {
    advance(13 * MINUTE);
    assert.equal((await resend()).statusCode, 200, `resend ${i + 1}`);
  }
  advance(13 * MINUTE);
  const refused = await resend();
  assert.equal(refused.statusCode, 429);
  assert.equal(refused.json().error, 'resend-cooldown');
  assert.equal(mailer.sent.length, 10);
});

test('the sixth code for one address within an hour is refused', async (t) => {
  const { signUp, resend, mailer, advance } = await setup(t);
  await signUp();
  for (let i = 0; i < 4; i++) {
    advance(61 * SECOND);
    assert.equal((await resend()).statusCode, 200);
  }
  advance(61 * SECOND);
  assert.equal((await resend()).statusCode, 429);
  assert.equal(mailer.sent.length, 5);
});

test('the thirty-first sign-up from one IP within an hour is accepted', async (t) => {
  const { signUp } = await setup(t);
  for (let i = 0; i < 31; i++) {
    assert.equal((await signUp(`user${i}@student.pk.edu.pl`)).statusCode, 201, `sign-up ${i + 1}`);
  }
});

test('the sign-up beyond the configured sign-up IP limit is refused', async (t) => {
  const { signUp } = await setup(t, { signUpIpHourLimit: 3 });
  for (let i = 0; i < 3; i++) {
    assert.equal((await signUp(`user${i}@student.pk.edu.pl`)).statusCode, 201);
  }
  const response = await signUp('user3@student.pk.edu.pl');
  assert.equal(response.statusCode, 429);
  assert.equal(response.json().error, 'resend-cooldown');
});

test('the thirty-first resend request from one IP within an hour is refused for a new address', async (t) => {
  const { resend } = await setup(t);
  for (let i = 0; i < 30; i++) {
    assert.equal((await resend(`user${i}@student.pk.edu.pl`)).statusCode, 200, `resend ${i + 1}`);
  }
  const response = await resend('user30@student.pk.edu.pl');
  assert.equal(response.statusCode, 429);
  assert.equal(response.json().error, 'resend-cooldown');
});

test('an unknown purpose and a malformed address are 400 and send no mail', async (t) => {
  const { resend, mailer } = await setup(t);
  assert.equal((await resend(PENDING, 'sign-in')).statusCode, 400);
  assert.deepEqual((await resend('not-an-email')).json(), { error: 'invalid-input' });
  assert.equal((await resend('')).statusCode, 400);
  assert.equal(mailer.sent.length, 0);
});

test('an extra field in the body is stripped and changes nothing', async (t) => {
  const { app } = await setup(t);
  const response = await app.inject({
    method: 'POST',
    url: '/auth/resend-code',
    payload: { email: PENDING, purpose: 'email-verify', role: 'admin' },
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { email: PENDING, expiresInSeconds: 900, resendAfterSeconds: 60 });
});

test('a resend after the code is blocked gives a fresh code that verifies the account', async (t) => {
  const { signUp, resend, verify, mailedCode, advance } = await setup(t);
  await signUp();
  const oldCode = mailedCode();
  const wrong = oldCode === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await verify(wrong)).statusCode, 400);
  const blocked = await verify(oldCode);
  assert.equal(blocked.statusCode, 400);
  assert.deepEqual(blocked.json(), { error: 'code-blocked' });
  advance(61 * SECOND);
  assert.equal((await resend()).statusCode, 200);
  const fresh = await verify(mailedCode());
  assert.equal(fresh.statusCode, 200);
  assert.equal(typeof fresh.json().token, 'string');
});

test('a resend after the code expired gives a fresh code that verifies the account', async (t) => {
  const { signUp, resend, verify, mailedCode, advance } = await setup(t);
  await signUp();
  const oldCode = mailedCode();
  advance(16 * MINUTE);
  const expired = await verify(oldCode);
  assert.equal(expired.statusCode, 400);
  assert.deepEqual(expired.json(), { error: 'code-expired' });
  assert.equal((await resend()).statusCode, 200);
  const fresh = await verify(mailedCode());
  assert.equal(fresh.statusCode, 200);
  assert.equal(typeof fresh.json().token, 'string');
});

test('createPool sets a five-second connection timeout', async () => {
  const pool = createPool('postgres://user:pw@127.0.0.1:1/none');
  try {
    assert.equal(pool.options.connectionTimeoutMillis, 5000);
  } finally {
    await pool.end();
  }
});
