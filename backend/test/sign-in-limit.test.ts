import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createAttemptLimiter } from '../src/accounts/attempt-limiter.ts';
import { verifyPassword } from '../src/accounts/password.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const WRONG = 'wrong-password-123';
const EMAIL = 'jan@student.pk.edu.pl';
const MINUTE = 60_000;

async function setup(t: Ctx, sessionStore = createMemorySessionStore()) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = 5_000_000;
  let verifies = 0;
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore,
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
    attemptLimiter: createAttemptLimiter({ now: () => time }),
    verifyPassword: (input) => {
      verifies += 1;
      return verifyPassword(input);
    },
  });
  t.after(() => app.close());
  const signIn = (email: string, password: string, ip = '10.0.0.1') =>
    app.inject({ method: 'POST', url: '/auth/sign-in', remoteAddress: ip, payload: { email, password } });
  const register = async (email: string, verified = true) => {
    await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: PASSWORD } });
    if (verified) await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [email]);
  };
  return { signIn, register, advance: (ms: number) => (time += ms), verifies: () => verifies, app };
}

test('the sixth attempt for an existing e-mail gets 429 even with the right password', async (t) => {
  const { signIn, register } = await setup(t);
  await register(EMAIL);
  for (let i = 0; i < 5; i++) assert.equal((await signIn(EMAIL, WRONG)).statusCode, 401);
  const blocked = await signIn(EMAIL, PASSWORD);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body, '{"error":"too-many-attempts"}');
});

test('known and unknown e-mails get a byte-identical 429 response', async (t) => {
  const { signIn, register } = await setup(t);
  await register(EMAIL);
  const unknown = 'nobody@student.pk.edu.pl';
  for (let i = 0; i < 5; i++) {
    await signIn(EMAIL, WRONG, `10.0.1.${i}`);
    await signIn(unknown, WRONG, `10.0.2.${i}`);
  }
  const known = await signIn(EMAIL, PASSWORD, '10.0.3.1');
  const missing = await signIn(unknown, PASSWORD, '10.0.3.2');
  assert.equal(known.statusCode, 429);
  assert.equal(known.body, missing.body);
  assert.equal(known.headers['content-type'], missing.headers['content-type']);
  assert.equal(known.headers['content-length'], missing.headers['content-length']);
  assert.equal(known.headers['retry-after'], missing.headers['retry-after']);
});

test('a blocked attempt sends retry-after in seconds and runs no password verify', async (t) => {
  const { signIn, verifies } = await setup(t);
  for (let i = 0; i < 5; i++) await signIn(EMAIL, WRONG, `10.0.1.${i}`);
  const before = verifies();
  const blocked = await signIn(EMAIL, PASSWORD, '10.0.9.9');
  assert.equal(blocked.headers['retry-after'], '900');
  assert.equal(verifies(), before);
});

test('the block ends after fifteen minutes', async (t) => {
  const { signIn, register, advance } = await setup(t);
  await register(EMAIL);
  for (let i = 0; i < 5; i++) await signIn(EMAIL, WRONG);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 429);
  advance(15 * MINUTE);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('e-mail case and spaces count toward the same counter', async (t) => {
  const { signIn } = await setup(t);
  const variants = [EMAIL, EMAIL.toUpperCase(), ` ${EMAIL} `, 'Jan@Student.PK.edu.pl', EMAIL];
  for (const [i, email] of variants.entries()) await signIn(email, WRONG, `10.0.1.${i}`);
  assert.equal((await signIn(EMAIL, WRONG, '10.0.9.9')).statusCode, 429);
});

test('a non-PK e-mail string is limited too', async (t) => {
  const { signIn } = await setup(t);
  for (let i = 0; i < 5; i++) assert.equal((await signIn('Someone@Gmail.com', WRONG, `10.0.1.${i}`)).statusCode, 401);
  assert.equal((await signIn('someone@gmail.com', WRONG, '10.0.9.9')).statusCode, 429);
});

test('a successful sign-in resets the e-mail counter', async (t) => {
  const { signIn, register } = await setup(t);
  await register(EMAIL);
  for (let i = 0; i < 4; i++) await signIn(EMAIL, WRONG, `10.0.1.${i}`);
  assert.equal((await signIn(EMAIL, PASSWORD, '10.0.2.1')).statusCode, 200);
  for (let i = 0; i < 4; i++) assert.equal((await signIn(EMAIL, WRONG, `10.0.3.${i}`)).statusCode, 401);
  assert.equal((await signIn(EMAIL, PASSWORD, '10.0.4.1')).statusCode, 200);
});

test('one ip is blocked after fifty failures across different e-mails', async (t) => {
  const { signIn } = await setup(t);
  for (let i = 0; i < 50; i++) assert.equal((await signIn(`user${i}@student.pk.edu.pl`, WRONG)).statusCode, 401);
  const blocked = await signIn('fresh@student.pk.edu.pl', WRONG);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body, '{"error":"too-many-attempts"}');
  assert.equal((await signIn('fresh@student.pk.edu.pl', WRONG, '10.9.9.9')).statusCode, 401);
});

test('successful sign-ins do not use up the ip budget', async (t) => {
  const { signIn, register } = await setup(t);
  await register(EMAIL);
  for (let i = 0; i < 60; i++) assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('failures for another e-mail do not block a different e-mail from the same ip', async (t) => {
  const { signIn, register } = await setup(t);
  await register(EMAIL);
  for (let i = 0; i < 5; i++) await signIn('other@student.pk.edu.pl', WRONG);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('an unverified account with the right password uses up neither the e-mail nor the ip budget', async (t) => {
  const { signIn, register } = await setup(t);
  await register(EMAIL, false);
  for (let i = 0; i < 55; i++) assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 403);
});

test('a server error during sign-in uses up neither the e-mail nor the ip budget', async (t) => {
  const store = createMemorySessionStore();
  store.issue = async () => {
    throw new Error('store down');
  };
  const { signIn, register } = await setup(t, store);
  await register(EMAIL);
  for (let i = 0; i < 55; i++) assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 500);
});

test('a schema violation gets 400 and is not counted', async (t) => {
  const { app, signIn, register } = await setup(t);
  await register(EMAIL);
  for (let i = 0; i < 10; i++) {
    const response = await app.inject({
      method: 'POST',
      url: '/auth/sign-in',
      payload: { email: EMAIL, password: 5 } as object,
    });
    assert.equal(response.statusCode, 400);
  }
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('parallel failed attempts cannot pass the limit', async (t) => {
  const { signIn } = await setup(t);
  const responses = await Promise.all(Array.from({ length: 12 }, () => signIn('parallel@example.com', WRONG)));
  const statuses = responses.map((r) => r.statusCode);
  assert.equal(statuses.filter((s) => s === 401).length, 5);
  assert.equal(statuses.filter((s) => s === 429).length, 7);
});

test('the app error handler keeps a 429 raised by a plugin as 429', async (t) => {
  const { app } = await setup(t);
  app.get('/test-limited', { config: { access: 'public' } }, async () => {
    throw Object.assign(new Error('slow down'), { statusCode: 429 });
  });
  await app.ready();
  const response = await app.inject({ method: 'GET', url: '/test-limited' });
  assert.equal(response.statusCode, 429);
  assert.equal(response.body, '{"error":"too-many-attempts"}');
});

test('buildApp without an injected limiter still limits sign-in', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({ mailer: createMemoryMailer(), db: pool, sessionStore: createMemorySessionStore(), accounts: createAccountsRepo(pool), verification: createTestVerification(pool) });
  t.after(() => app.close());
  let last = 0;
  for (let i = 0; i < 6; i++) {
    last = (await app.inject({ method: 'POST', url: '/auth/sign-in', payload: { email: EMAIL, password: WRONG } })).statusCode;
  }
  assert.equal(last, 429);
});
