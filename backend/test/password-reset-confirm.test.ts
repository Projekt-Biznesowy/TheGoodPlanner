import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createAttemptLimiter } from '../src/accounts/attempt-limiter.ts';
import { createDispatchTracker } from '../src/accounts/dispatch-tracker.ts';
import { createResendLimiter, type ResendLimiterOptions } from '../src/accounts/resend-limiter.ts';
import { CODE_TTL_MS } from '../src/accounts/verification-code.ts';
import { createVerificationRepo } from '../src/accounts/verification-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { TEST_VERIFICATION_KEY } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const NEW_PASSWORD = 'brand-new-password-42';
const SQUATTER_PASSWORD = 'squatter-chosen-password';
const EMAIL = 'jan@student.pk.edu.pl';
const OTHER = 'ola@student.pk.edu.pl';
const UNKNOWN = 'kot@student.pk.edu.pl';
const WRONG_CODE_BODY = '{"error":"invalid-code"}';

async function setup(t: Ctx, limits: ResendLimiterOptions = {}, realSessions = false) {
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
  const sessionStore = realSessions ? createPgSessionStore(pool) : createMemorySessionStore();
  const dispatches = createDispatchTracker();
  const attemptLimiter = createAttemptLimiter({ now: () => time.getTime() });
  const resetAttemptLimiter = createAttemptLimiter({ now: () => time.getTime() });
  const app = buildApp({
    mailer,
    db: pool,
    sessionStore,
    dispatches,
    accounts: createAccountsRepo(pool),
    verification: createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY, now: () => time }),
    attemptLimiter,
    resetAttemptLimiter,
    resendLimiter: createResendLimiter({ now: () => time.getTime(), cooldownMs: 0, ...limits }),
    logger: { stream, level: 'debug' },
  });
  t.after(() => app.close());
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  const signUp = (email = EMAIL, password = PASSWORD) => post('/auth/sign-up', { email, password });
  const signIn = (email = EMAIL, password = PASSWORD) => post('/auth/sign-in', { email, password });
  const me = (token: string) =>
    app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: `Bearer ${token}` } });
  const requestReset = async (email = EMAIL) => {
    const response = await post('/auth/password-reset/request', { email });
    await dispatches.settled();
    return response;
  };
  const confirm = (payload: object) => post('/auth/password-reset/confirm', payload);
  const mailedCode = () => mailer.last()!.text.match(/\d{6}/)![0];
  const wrongCode = () => (mailedCode() === '000000' ? '000001' : '000000');
  const verifiedAccount = async (email = EMAIL, password = PASSWORD) => {
    await signUp(email, password);
    await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [email]);
  };
  const row = async (email = EMAIL) =>
    (
      await pool.query<{ password_hash: string; email_verified_at: Date | null }>(
        'SELECT password_hash, email_verified_at FROM app_user WHERE email = $1',
        [email],
      )
    ).rows[0]!;
  const codeRows = async (purpose: string, email = EMAIL) =>
    (
      await pool.query<{ attempts: number; used_at: Date | null }>(
        `SELECT v.attempts, v.used_at FROM email_verification v JOIN app_user u ON u.id = v.user_id
          WHERE u.email = $1 AND v.purpose = $2 ORDER BY v.created_at`,
        [email, purpose],
      )
    ).rows;
  return {
    pool,
    app,
    mailer,
    sessionStore,
    resetAttemptLimiter,
    signUp,
    signIn,
    me,
    requestReset,
    confirm,
    mailedCode,
    wrongCode,
    verifiedAccount,
    row,
    codeRows,
    advance: (ms: number) => {
      time = new Date(time.getTime() + ms);
    },
    logs: () => output,
  };
}

test('the right code sets a new argon2id hash and answers 200 ok', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, row } = await setup(t);
  await verifiedAccount();
  const before = (await row()).password_hash;
  await requestReset();
  const response = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { ok: true });
  const after = (await row()).password_hash;
  assert.match(after, /^\$argon2id\$/);
  assert.notEqual(after, before);
});

test('after a confirmed reset the old password fails sign-in and the new one works', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, signIn } = await setup(t);
  await verifiedAccount();
  await requestReset();
  await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 401);
  assert.equal((await signIn(EMAIL, NEW_PASSWORD)).statusCode, 200);
});

test('a token issued before the reset gets 401 on GET /auth/me afterwards', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, signIn, me } = await setup(t);
  await verifiedAccount();
  const first = (await signIn()).json().token;
  const second = (await signIn()).json().token;
  assert.equal((await me(first)).statusCode, 200);
  await requestReset();
  await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal((await me(first)).statusCode, 401);
  assert.equal((await me(second)).statusCode, 401);
});

test('a reset does not touch the sessions of another account', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, signIn, me } = await setup(t);
  await verifiedAccount();
  await verifiedAccount(OTHER);
  const otherToken = (await signIn(OTHER)).json().token;
  await requestReset();
  await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal((await me(otherToken)).statusCode, 200);
});

test('a token issued after the reset works', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, signIn, me } = await setup(t);
  await verifiedAccount();
  await requestReset();
  await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  const token = (await signIn(EMAIL, NEW_PASSWORD)).json().token;
  assert.equal((await me(token)).statusCode, 200);
});

test('a wrong code answers 400 invalid-code, counts one attempt and keeps the old password', async (t) => {
  const { verifiedAccount, requestReset, confirm, wrongCode, signIn, codeRows } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const response = await confirm({ email: EMAIL, code: wrongCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body, WRONG_CODE_BODY);
  assert.equal((await codeRows('password_reset'))[0]!.attempts, 1);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
  assert.equal((await signIn(EMAIL, NEW_PASSWORD)).statusCode, 401);
});

test('a code older than 15 minutes answers 400 code-expired even when it is right', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, advance, signIn } = await setup(t);
  await verifiedAccount();
  await requestReset();
  advance(CODE_TTL_MS);
  const response = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'code-expired' });
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('a code one millisecond before expiry is still accepted', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, advance } = await setup(t);
  await verifiedAccount();
  await requestReset();
  advance(CODE_TTL_MS - 1);
  const response = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 200);
});

test('the sixth attempt on one code answers code-blocked even with the right code when the limiter is cleared between guesses', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, wrongCode, resetAttemptLimiter, signIn, codeRows } =
    await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  const wrong = wrongCode();
  for (let i = 0; i < 5; i += 1) {
    await confirm({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD });
    resetAttemptLimiter.reset(EMAIL);
  }
  const sixth = await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD });
  assert.equal(sixth.statusCode, 400);
  assert.deepEqual(sixth.json(), { error: 'code-blocked' });
  assert.equal((await codeRows('password_reset'))[0]!.attempts, 5);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('a used code answers invalid-code the second time', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  assert.equal((await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD })).statusCode, 200);
  const again = await confirm({ email: EMAIL, code, newPassword: 'another-new-password-7' });
  assert.equal(again.statusCode, 400);
  assert.equal(again.body, WRONG_CODE_BODY);
});

test('an old reset code is dead once a newer one is issued', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const first = mailedCode();
  await requestReset();
  const second = mailedCode();
  const stale = await confirm({ email: EMAIL, code: first === second ? '999999' : first, newPassword: NEW_PASSWORD });
  assert.equal(stale.body, WRONG_CODE_BODY);
  assert.equal((await confirm({ email: EMAIL, code: second, newPassword: NEW_PASSWORD })).statusCode, 200);
});

test('an unknown PK address and a non-PK address answer exactly like a wrong code', async (t) => {
  const { verifiedAccount, requestReset, confirm, wrongCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const known = await confirm({ email: EMAIL, code: wrongCode(), newPassword: NEW_PASSWORD });
  const unknown = await confirm({ email: UNKNOWN, code: '123456', newPassword: NEW_PASSWORD });
  const foreign = await confirm({ email: 'jan@example.com', code: '123456', newPassword: NEW_PASSWORD });
  for (const response of [unknown, foreign]) {
    assert.equal(response.statusCode, known.statusCode);
    assert.equal(response.body, known.body);
    assert.equal(response.headers['content-type'], known.headers['content-type']);
    assert.equal(response.headers['content-length'], known.headers['content-length']);
  }
});

test('an account that never asked for a reset answers like a wrong code', async (t) => {
  const { verifiedAccount, confirm } = await setup(t);
  await verifiedAccount();
  const response = await confirm({ email: EMAIL, code: '123456', newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.equal(response.body, WRONG_CODE_BODY);
});

test('a code of another purpose does not reset the password', async (t) => {
  const { signUp, confirm, mailedCode, signIn } = await setup(t);
  await signUp();
  const response = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.body, WRONG_CODE_BODY);
  assert.equal((await signIn(EMAIL, NEW_PASSWORD)).statusCode, 401);
});

test('a too short new password answers 400 invalid-input and consumes no attempt', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, codeRows } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  const response = await confirm({ email: EMAIL, code, newPassword: 'short' });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'invalid-input' });
  const [stored] = await codeRows('password_reset');
  assert.equal(stored!.attempts, 0);
  assert.equal(stored!.used_at, null);
  assert.equal((await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD })).statusCode, 200);
});

test('a new password of 9 characters is refused and 10 is accepted', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  assert.equal((await confirm({ email: EMAIL, code, newPassword: 'a'.repeat(9) })).statusCode, 400);
  assert.equal((await confirm({ email: EMAIL, code, newPassword: 'a'.repeat(10) })).statusCode, 200);
});

test('a new password of 257 characters answers 400 invalid-input and 256 is accepted', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, codeRows } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  const tooLong = await confirm({ email: EMAIL, code, newPassword: 'a'.repeat(257) });
  assert.equal(tooLong.statusCode, 400);
  assert.deepEqual(tooLong.json(), { error: 'invalid-input' });
  assert.equal((await codeRows('password_reset'))[0]!.attempts, 0);
  assert.equal((await confirm({ email: EMAIL, code, newPassword: 'a'.repeat(256) })).statusCode, 200);
});

test('a missing field answers 400 invalid-input', async (t) => {
  const { confirm } = await setup(t);
  for (const payload of [
    { email: EMAIL, code: '123456' },
    { email: EMAIL, newPassword: NEW_PASSWORD },
    { code: '123456', newPassword: NEW_PASSWORD },
  ]) {
    const response = await confirm(payload);
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
});

test('the e-mail is matched case-insensitively and trimmed', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const response = await confirm({ email: '  JAN@Student.PK.edu.pl ', code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 200);
});

test('a confirmed reset on an unverified account verifies it, kills its e-mail codes and drops the squatter password', async (t) => {
  const { signUp, requestReset, confirm, mailedCode, signIn, row, codeRows, app } = await setup(t);
  await signUp(EMAIL, SQUATTER_PASSWORD);
  const verifyCode = mailedCode();
  assert.equal((await row()).email_verified_at, null);
  await requestReset();
  const response = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 200);
  assert.notEqual((await row()).email_verified_at, null);
  assert.equal((await codeRows('email_verify')).every((code) => code.used_at !== null), true);
  assert.equal((await signIn(EMAIL, SQUATTER_PASSWORD)).statusCode, 401);
  assert.equal((await signIn(EMAIL, NEW_PASSWORD)).statusCode, 200);
  const late = await app.inject({
    method: 'POST',
    url: '/auth/verify-email',
    payload: { email: EMAIL, code: verifyCode, password: NEW_PASSWORD },
  });
  assert.equal(late.statusCode, 400);
  assert.equal(late.body, WRONG_CODE_BODY);
});

test('a reset keeps the verification time of an already verified account', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, row, pool } = await setup(t);
  await verifiedAccount();
  await pool.query("UPDATE app_user SET email_verified_at = '2026-01-01T00:00:00Z' WHERE email = $1", [EMAIL]);
  await requestReset();
  await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal((await row()).email_verified_at!.toISOString(), '2026-01-01T00:00:00.000Z');
});

test('a wrong code leaves an unverified account unverified and its e-mail codes live', async (t) => {
  const { signUp, requestReset, confirm, wrongCode, row, codeRows } = await setup(t);
  await signUp();
  await requestReset();
  await confirm({ email: EMAIL, code: wrongCode(), newPassword: NEW_PASSWORD });
  assert.equal((await row()).email_verified_at, null);
  assert.equal((await codeRows('email_verify')).some((code) => code.used_at === null), true);
});

test('a successful reset clears the sign-in attempt counter for that e-mail', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, wrongCode, signIn } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  const wrong = wrongCode();
  for (let i = 0; i < 3; i += 1) await signIn(EMAIL, 'not-the-password');
  await confirm({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD });
  assert.equal((await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD })).statusCode, 200);
  for (let i = 0; i < 5; i += 1) assert.equal((await signIn(EMAIL, 'not-the-password')).statusCode, 401);
  assert.equal((await signIn(EMAIL, 'not-the-password')).statusCode, 429);
});

test('wrong reset codes are limited per e-mail and the sixth request is 429', async (t) => {
  const { verifiedAccount, requestReset, confirm, wrongCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const wrong = wrongCode();
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await confirm({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD })).statusCode, 400);
  }
  const sixth = await confirm({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD });
  assert.equal(sixth.statusCode, 429);
  assert.deepEqual(sixth.json(), { error: 'too-many-attempts' });
  assert.notEqual(sixth.headers['retry-after'], undefined);
});

test('the sixth wrong request for an unknown address is 429 exactly like for a real one', async (t) => {
  const { verifiedAccount, requestReset, confirm, wrongCode } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const wrong = wrongCode();
  const last: Record<string, { statusCode: number; body: string; retry: unknown }> = {};
  for (const email of [EMAIL, UNKNOWN]) {
    let response;
    for (let i = 0; i < 6; i += 1) response = await confirm({ email, code: wrong, newPassword: NEW_PASSWORD });
    last[email] = { statusCode: response!.statusCode, body: response!.body, retry: response!.headers['retry-after'] };
  }
  assert.equal(last[EMAIL]!.statusCode, 429);
  assert.deepEqual(last[UNKNOWN], last[EMAIL]);
});

test('the right code is refused once wrong guesses used up the reset slots, and is expired when the window ends', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, wrongCode, advance } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const code = mailedCode();
  for (let i = 0; i < 5; i += 1) await confirm({ email: EMAIL, code: wrongCode(), newPassword: NEW_PASSWORD });
  assert.equal((await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD })).statusCode, 429);
  advance(15 * 60 * 1000);
  const late = await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD });
  assert.equal(late.statusCode, 400);
  assert.deepEqual(late.json(), { error: 'code-expired' });
});

test('five wrong sign-in passwords do not block the right reset code and the new password signs in at once', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, signIn } = await setup(t);
  await verifiedAccount();
  for (let i = 0; i < 5; i += 1) await signIn(EMAIL, 'not-the-password');
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 429);
  await requestReset();
  assert.equal((await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD })).statusCode, 200);
  assert.equal((await signIn(EMAIL, NEW_PASSWORD)).statusCode, 200);
});

test('wrong reset codes do not use up sign-in attempts', async (t) => {
  const { verifiedAccount, requestReset, confirm, wrongCode, signIn } = await setup(t);
  await verifiedAccount();
  await requestReset();
  for (let i = 0; i < 6; i += 1) await confirm({ email: EMAIL, code: wrongCode(), newPassword: NEW_PASSWORD });
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
});

test('the ip bound counts wrong reset codes across different accounts', async (t) => {
  const { confirm } = await setup(t);
  let refused = 0;
  for (let i = 0; i < 52; i += 1) {
    const response = await confirm({ email: `u${i}@student.pk.edu.pl`, code: '123456', newPassword: NEW_PASSWORD });
    if (response.statusCode === 429) refused += 1;
  }
  assert.equal(refused, 2);
});

test('the daily cap refuses the 11th reset request for one address with 429', async (t) => {
  const { verifiedAccount, app, advance, mailer } = await setup(t, { emailHourLimit: 100, ipHourLimit: 100, resetIpHourLimit: 100 });
  await verifiedAccount();
  mailer.clear();
  const statuses: number[] = [];
  for (let i = 0; i < 11; i += 1) {
    const response = await app.inject({ method: 'POST', url: '/auth/password-reset/request', payload: { email: EMAIL } });
    statuses.push(response.statusCode);
    advance(60 * 1000);
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 200, 200, 200, 200, 200, 429]);
});

test('the daily cap answers an unknown address the same as a real one', async (t) => {
  const { verifiedAccount, app, advance } = await setup(t, { emailHourLimit: 100, ipHourLimit: 100, resetIpHourLimit: 100 });
  await verifiedAccount();
  const bodies: string[] = [];
  for (const email of [EMAIL, UNKNOWN]) {
    let last;
    for (let i = 0; i < 11; i += 1) {
      last = await app.inject({ method: 'POST', url: '/auth/password-reset/request', payload: { email } });
      advance(60 * 1000);
    }
    bodies.push(`${last!.statusCode} ${last!.body.replace(email, 'E')}`);
  }
  assert.equal(bodies[0], bodies[1]);
  assert.match(bodies[0]!, /^429 /);
});

test('the daily cap also applies to resend-code for password-reset', async (t) => {
  const { verifiedAccount, app, advance } = await setup(t, { emailHourLimit: 100, ipHourLimit: 100, resetIpHourLimit: 100 });
  await verifiedAccount();
  let last;
  for (let i = 0; i < 11; i += 1) {
    last = await app.inject({ method: 'POST', url: '/auth/resend-code', payload: { email: EMAIL, purpose: 'password-reset' } });
    advance(60 * 1000);
  }
  assert.equal(last!.statusCode, 429);
});

test('requests, wrong codes and the success leave no code, password, hash or token in the logs', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, wrongCode, signIn, row, logs } = await setup(t);
  await verifiedAccount();
  const oldToken = (await signIn()).json().token;
  await requestReset();
  const code = mailedCode();
  const wrong = wrongCode();
  await confirm({ email: EMAIL, code: wrong, newPassword: NEW_PASSWORD });
  await confirm({ email: EMAIL, code, newPassword: NEW_PASSWORD });
  const output = logs();
  assert.notEqual(output.length, 0);
  assert.equal(output.includes(NEW_PASSWORD), false);
  assert.equal(output.includes(PASSWORD), false);
  assert.equal(output.includes((await row()).password_hash), false);
  assert.equal(output.includes(oldToken), false);
  assert.equal(output.includes(`"${code}"`), false);
  assert.equal(output.includes(`"${wrong}"`), false);
});

test('a failure while revoking sessions answers 500 and rolls the reset back', async (t) => {
  const { verifiedAccount, requestReset, confirm, mailedCode, sessionStore, signIn } = await setup(t);
  await verifiedAccount();
  await requestReset();
  const revokeAll = sessionStore.revokeAll;
  sessionStore.revokeAll = async () => {
    throw new Error('store down');
  };
  const response = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(response.statusCode, 500);
  assert.equal((await signIn(EMAIL, PASSWORD)).statusCode, 200);
  assert.equal((await signIn(EMAIL, NEW_PASSWORD)).statusCode, 401);
  sessionStore.revokeAll = revokeAll;
  const retry = await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal(retry.statusCode, 200);
});

test('with the postgres session store a reset revokes the old token and marks its row revoked', async (t) => {
  const { pool, verifiedAccount, requestReset, confirm, mailedCode, signIn, me } = await setup(t, {}, true);
  await verifiedAccount();
  const token = (await signIn()).json().token;
  assert.equal((await me(token)).statusCode, 200);
  await requestReset();
  await confirm({ email: EMAIL, code: mailedCode(), newPassword: NEW_PASSWORD });
  assert.equal((await me(token)).statusCode, 401);
  const { rows } = await pool.query<{ revoked_at: Date | null }>('SELECT revoked_at FROM session');
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0]!.revoked_at, null);
});
