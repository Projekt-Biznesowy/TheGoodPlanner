import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import { createAccountsRepo, type AccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createDispatchTracker } from '../src/accounts/dispatch-tracker.ts';
import { createResendLimiter } from '../src/accounts/resend-limiter.ts';
import { createVerificationRepo } from '../src/accounts/verification-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { TEST_VERIFICATION_KEY } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const KNOWN = 'jan@student.pk.edu.pl';
const UNKNOWN = 'kot@student.pk.edu.pl';
const OTHER = 'ola@student.pk.edu.pl';
const SECOND = 1000;

async function setup(t: Ctx, { maxPending }: { maxPending?: number } = {}) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = Date.now();
  let failMail = false;
  let gate: Promise<void> | undefined;
  let releaseGate: (() => void) | undefined;
  const calls: Record<string, number> = {};
  const mailer = createMemoryMailer();
  const flakyMailer = {
    async send(message: Parameters<typeof mailer.send>[0]) {
      if (gate) await gate;
      if (failMail) throw new Error(`smtp down for ${message.to} with ${message.text}`);
      await mailer.send(message);
    },
  };
  const base = createAccountsRepo(pool);
  const accounts = Object.fromEntries(
    Object.entries(base).map(([name, method]) => [
      name,
      async (...args: unknown[]) => {
        calls[name] = (calls[name] ?? 0) + 1;
        if (gate && name === 'findByPkEmail') await gate;
        return (method as (...a: unknown[]) => unknown)(...args);
      },
    ]),
  ) as unknown as AccountsRepo;
  const verification = createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY, now: () => new Date(time) });
  const dispatches = createDispatchTracker({ maxPending });
  let logs = '';
  const stream = new Writable({
    write(chunk, _encoding, done) {
      logs += String(chunk);
      done();
    },
  });
  const app = buildApp({
    mailer: flakyMailer,
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts,
    verification,
    dispatches,
    resendLimiter: createResendLimiter({ now: () => time }),
    logger: { stream, level: 'info' },
  });
  t.after(async () => {
    releaseGate?.();
    await app.close();
  });
  const signUp = (email = KNOWN) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: PASSWORD } });
  const senders = {
    'password-reset request': (email: string) =>
      app.inject({ method: 'POST', url: '/auth/password-reset/request', payload: { email } }),
    'resend-code for password-reset': (email: string) =>
      app.inject({ method: 'POST', url: '/auth/resend-code', payload: { email, purpose: 'password-reset' } }),
    'resend-code for email-verify': (email: string) =>
      app.inject({ method: 'POST', url: '/auth/resend-code', payload: { email, purpose: 'email-verify' } }),
  };
  const raw = senders;
  const requests = Object.fromEntries(
    Object.entries(senders).map(([name, send]) => [
      name,
      async (email: string) => {
        const response = await send(email);
        await dispatches.settled();
        return response;
      },
    ]),
  ) as typeof senders;
  return {
    pool,
    app,
    mailer,
    verification,
    dispatches,
    signUp,
    requests,
    raw,
    reset: requests['password-reset request'],
    calls,
    logs: () => logs,
    advance: (ms: number) => {
      time += ms;
    },
    failMail: (value: boolean) => {
      failMail = value;
    },
    hold: () => {
      let release!: () => void;
      gate = new Promise<void>((resolve) => {
        release = () => {
          gate = undefined;
          releaseGate = undefined;
          resolve();
        };
      });
      releaseGate = release;
      return release;
    },
    userId: async (email: string) =>
      (await pool.query<{ id: string }>('SELECT id FROM app_user WHERE email = $1', [email])).rows[0]!.id,
  };
}

test('an existing account and an unknown PK address get a byte-identical answer and only the account is mailed', async (t) => {
  const { pool, signUp, reset, mailer } = await setup(t);
  await signUp();
  await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [KNOWN]);
  mailer.clear();
  const known = await reset(KNOWN);
  const unknown = await reset(UNKNOWN);
  assert.equal(known.statusCode, 200);
  assert.deepEqual(known.json(), { email: KNOWN, expiresInSeconds: 900, resendAfterSeconds: 60 });
  assert.equal(known.statusCode, unknown.statusCode);
  assert.equal(known.headers['content-type'], unknown.headers['content-type']);
  assert.equal(known.headers['content-length'], unknown.headers['content-length']);
  assert.equal(known.body.replace(KNOWN, 'E'), unknown.body.replace(UNKNOWN, 'E'));
  assert.deepEqual(
    mailer.sent.map((m) => m.to),
    [KNOWN],
  );
  assert.match(mailer.sent[0]!.subject, /zmian/);
});

for (const name of [
  'password-reset request',
  'resend-code for password-reset',
  'resend-code for email-verify',
] as const) {
  test(`${name} replies before the account lookup and the mail finish, alike for a real and an unknown address`, async (t) => {
    const { signUp, raw, mailer, hold, dispatches, advance } = await setup(t);
    await signUp();
    advance(61 * SECOND);
    mailer.clear();
    const release = hold();
    const known = await raw[name](KNOWN);
    const unknown = await raw[name](UNKNOWN);
    assert.equal(known.statusCode, 200);
    assert.equal(unknown.statusCode, 200);
    assert.equal(known.body.replace(KNOWN, 'E'), unknown.body.replace(UNKNOWN, 'E'));
    assert.equal(mailer.sent.length, 0);
    release();
    await dispatches.settled();
    assert.deepEqual(
      mailer.sent.map((m) => m.to),
      [KNOWN],
    );
  });

  test(`${name} answers an existing and an unknown address with the same 429 inside the cooldown`, async (t) => {
    const { signUp, requests, advance, mailer } = await setup(t);
    await signUp();
    advance(61 * SECOND);
    mailer.clear();
    await requests[name](KNOWN);
    await requests[name](UNKNOWN);
    const known = await requests[name](KNOWN);
    const unknown = await requests[name](UNKNOWN);
    assert.equal(known.statusCode, 429);
    assert.equal(known.statusCode, unknown.statusCode);
    assert.equal(known.headers['retry-after'], unknown.headers['retry-after']);
    assert.equal(known.body, unknown.body);
    assert.deepEqual(known.json(), { error: 'resend-cooldown', retryAfterSeconds: 60 });
    assert.equal(mailer.sent.length, 1);
  });
}

test('a limited password-reset request does not touch the accounts repository', async (t) => {
  const { signUp, reset, calls, advance } = await setup(t);
  await signUp();
  advance(61 * SECOND);
  await reset(KNOWN);
  const touched = JSON.stringify(calls);
  assert.equal((await reset(KNOWN)).statusCode, 429);
  assert.equal(JSON.stringify(calls), touched);
});

test('a non-PK address gets the same answer shape with one account lookup and no mail', async (t) => {
  const { reset, calls, mailer } = await setup(t);
  const response = await reset('x@gmail.com');
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { email: 'x@gmail.com', expiresInSeconds: 900, resendAfterSeconds: 60 });
  assert.equal(calls.findByPkEmail, 1);
  assert.equal(calls.findDomainRole ?? 0, 0);
  assert.equal(calls.findByEmail ?? 0, 0);
  assert.equal(mailer.sent.length, 0);
});

test('an unverified account also gets a reset code that the confirm step can check', async (t) => {
  const { signUp, reset, mailer, verification, userId } = await setup(t);
  await signUp();
  mailer.clear();
  assert.equal((await reset(KNOWN)).statusCode, 200);
  assert.equal(mailer.sent.length, 1);
  const code = mailer.sent[0]!.text.match(/\d{6}/)![0];
  assert.equal(await verification.attempt(await userId(KNOWN), 'password-reset', code), 'ok');
});

test('a mail failure answers 200, keeps the old reset code live and logs no code, recipient or SMTP text', async (t) => {
  const { signUp, reset, mailer, verification, userId, advance, failMail, logs, pool } = await setup(t);
  await signUp();
  mailer.clear();
  await reset(KNOWN);
  const oldCode = mailer.sent[0]!.text.match(/\d{6}/)![0];
  advance(61 * SECOND);
  failMail(true);
  const failed = await reset(KNOWN);
  assert.equal(failed.statusCode, 200);
  assert.equal(mailer.sent.length, 1);
  const { rows } = await pool.query(
    "SELECT count(*)::int AS n FROM email_verification WHERE purpose = 'password_reset' AND used_at IS NULL",
  );
  assert.equal(rows[0].n, 1);
  assert.equal(await verification.attempt(await userId(KNOWN), 'password-reset', oldCode), 'ok');
  assert.match(logs(), /code dispatch failed/);
  assert.match(logs(), /"reqId"/);
  assert.equal(logs().includes(KNOWN), false);
  assert.equal(logs().includes('smtp down'), false);
  assert.equal(logs().includes(oldCode), false);
});

test('a malformed address is 400 invalid-input and a stray field is stripped', async (t) => {
  const { app, reset, mailer, signUp, dispatches } = await setup(t);
  assert.deepEqual((await reset('not-an-email')).json(), { error: 'invalid-input' });
  const empty = await app.inject({ method: 'POST', url: '/auth/password-reset/request', payload: {} });
  assert.equal(empty.statusCode, 400);
  await signUp();
  mailer.clear();
  const response = await app.inject({
    method: 'POST',
    url: '/auth/password-reset/request',
    payload: { email: KNOWN, role: 'admin' },
  });
  assert.equal(response.statusCode, 200);
  await dispatches.settled();
  assert.deepEqual(response.json(), { email: KNOWN, expiresInSeconds: 900, resendAfterSeconds: 60 });
  assert.equal(mailer.sent.length, 1);
});

test('a dispatch beyond the pending cap is dropped with the same 200, no mail and a log line', async (t) => {
  const { signUp, raw, mailer, hold, dispatches, advance, logs } = await setup(t, { maxPending: 1 });
  await signUp();
  await signUp(OTHER);
  advance(61 * SECOND);
  mailer.clear();
  const release = hold();
  const first = await raw['password-reset request'](KNOWN);
  const second = await raw['password-reset request'](OTHER);
  assert.equal(second.statusCode, 200);
  assert.equal(first.body.replace(KNOWN, 'E'), second.body.replace(OTHER, 'E'));
  release();
  await dispatches.settled();
  assert.deepEqual(
    mailer.sent.map((m) => m.to),
    [KNOWN],
  );
  assert.match(logs(), /code dispatch dropped/);
});

test('closing the app waits for a dispatch still in flight', async (t) => {
  const { app, signUp, mailer, hold } = await setup(t);
  await signUp();
  mailer.clear();
  const release = hold();
  const response = await app.inject({
    method: 'POST',
    url: '/auth/password-reset/request',
    payload: { email: KNOWN },
  });
  assert.equal(response.statusCode, 200);
  const closing = app.close();
  release();
  await closing;
  assert.equal(mailer.sent.length, 1);
});
