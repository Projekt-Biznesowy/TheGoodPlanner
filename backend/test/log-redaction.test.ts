import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import Fastify, { type LogLevel } from 'fastify';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createDispatchTracker } from '../src/accounts/dispatch-tracker.ts';
import { createResendLimiter } from '../src/accounts/resend-limiter.ts';
import { buildApp, CENSOR, REDACT } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

const PASSWORD = 'log-redaction-password-Q7x';
const WRONG_PASSWORD = 'log-redaction-wrong-Z9k';
const EMAIL = 'logs@student.pk.edu.pl';
const QUERY_TOKEN = 'QUERYTOKEN-8d2f';
const QUERY_PASSWORD = 'QUERYPW-3c7a';
const CAUSE_MESSAGE = 'duplicate key value violates unique constraint';
const TEXT_SESSION_TOKEN = 'TEXTSESSIONTOKEN-5e1b';
const TEXT_NEW_PASSWORD = 'TEXTNEWPASSWORD-9a4c';

async function run(t: CleanupContext, level: LogLevel) {
  let output = '';
  const stream = new Writable({
    write(chunk, _enc, cb) {
      output += chunk.toString();
      cb();
    },
  });
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
    logger: { stream, level },
  });
  app.post<{ Body: Record<string, unknown> }>(
    '/test/careless-error',
    { config: { access: 'public' } },
    async (request) => {
      const { body, headers } = request;
      throw Object.assign(new Error(`upstream rejected ${JSON.stringify({ body, headers })}`), {
        body,
        headers,
        request: { body, headers },
        cause: { body, headers },
      });
    },
  );
  app.post<{ Body: Record<string, unknown> }>(
    '/test/careless-fields',
    { config: { access: 'public' } },
    async (request, reply) => {
      const { body, headers } = request;
      const bearer = headers.authorization ?? '';
      request.log.info(
        {
          headers,
          body,
          ctx: { request: { headers } },
          password_hash: body?.password_hash,
          passwordHash: body?.password_hash,
          sessionToken: bearer.replace('Bearer ', ''),
          cookie: 'sid=COOKIEVALUE',
        },
        'careless',
      );
      return reply.code(204).send();
    },
  );
  app.post('/test/pg-error', { config: { access: 'public' } }, async () => {
    throw new Error('insert failed', {
      cause: Object.assign(new Error(CAUSE_MESSAGE), { code: '23505' }),
    });
  });
  app.post('/test/status-error', { config: { access: 'public' } }, async () => {
    throw new Error('upstream answered statusCode=503 code: FST_ERR_VALIDATION');
  });
  app.post('/test/thrown-object', { config: { access: 'public' } }, async () => {
    throw { token: 'THROWNOBJECTSECRET' };
  });
  app.post('/test/thrown-undefined', { config: { access: 'public' } }, async () => {
    throw undefined;
  });
  app.post('/test/thrown-null', { config: { access: 'public' } }, async () => {
    throw null;
  });
  app.post('/test/aggregate-undefined', { config: { access: 'public' } }, async () => {
    throw new AggregateError([undefined, null], 'several failed');
  });
  app.post('/test/session-token-text', { config: { access: 'public' } }, async () => {
    throw new Error(`refused sessionToken=${TEXT_SESSION_TOKEN} and session_token: "${TEXT_SESSION_TOKEN}"`);
  });
  app.post('/test/new-password-text', { config: { access: 'public' } }, async () => {
    throw new Error(`refused newPassword=${TEXT_NEW_PASSWORD} and new_password: "${TEXT_NEW_PASSWORD}"`);
  });
  t.after(() => app.close());

  const signUp = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(signUp.statusCode, 201);
  await pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [EMAIL]);
  const { rows } = await pool.query('SELECT password_hash FROM app_user WHERE email = $1', [EMAIL]);
  const hash = rows[0].password_hash as string;

  const failed = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: EMAIL, password: WRONG_PASSWORD },
  });
  assert.equal(failed.statusCode, 401);
  const signIn = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: EMAIL, password: PASSWORD },
  });
  assert.equal(signIn.statusCode, 200);
  const token = signIn.json().token as string;
  const authorization = `Bearer ${token}`;

  const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { authorization } });
  assert.equal(me.statusCode, 200);
  const carelessPayload = { password: PASSWORD, password_hash: hash, note: 'x' };
  const carelessError = await app.inject({
    method: 'POST',
    url: '/test/careless-error',
    headers: { authorization },
    payload: carelessPayload,
  });
  assert.equal(carelessError.statusCode, 500);
  const carelessFields = await app.inject({
    method: 'POST',
    url: '/test/careless-fields',
    headers: { authorization, cookie: 'sid=COOKIEVALUE' },
    payload: carelessPayload,
  });
  assert.equal(carelessFields.statusCode, 204);
  const signOut = await app.inject({ method: 'POST', url: '/auth/sign-out', headers: { authorization } });
  assert.equal(signOut.statusCode, 204);

  return { app, getOutput: () => output, secrets: { PASSWORD, WRONG_PASSWORD, token, authorization, hash } };
}

for (const level of ['info', 'debug', 'trace'] as const) {
  test(`log output at ${level} level contains no password, token, Authorization value or password hash`, async (t) => {
    const { getOutput, secrets } = await run(t, level);
    const output = getOutput();
    assert.ok(output.includes('unhandled error'));
    assert.ok(output.includes('request completed'));
    assert.ok(output.includes('careless'));
    assert.ok(output.includes('[Redacted]'));
    for (const [name, value] of Object.entries(secrets)) {
      assert.equal(output.includes(value), false, `${name} leaked at ${level}`);
    }
    assert.equal(output.includes('COOKIEVALUE'), false);
  });
}

test('a careless log call with headers, body and password fields is redacted by the redact paths alone', async (t) => {
  const { getOutput, secrets } = await run(t, 'info');
  const line = getOutput()
    .split('\n')
    .find((entry) => entry.includes('"msg":"careless"'));
  assert.ok(line);
  const entry = JSON.parse(line);
  assert.equal(entry.body, '[Redacted]');
  assert.equal(entry.headers.authorization, '[Redacted]');
  assert.equal(entry.ctx.request.headers.authorization, '[Redacted]');
  assert.equal(entry.password_hash, '[Redacted]');
  assert.equal(entry.passwordHash, '[Redacted]');
  assert.equal(entry.sessionToken, '[Redacted]');
  assert.equal(entry.cookie, '[Redacted]');
  assert.equal(entry.headers.cookie, '[Redacted]');
  for (const value of Object.values(secrets)) assert.equal(line.includes(value), false);
});

test('an error that carries a pg-like cause logs the cause message and code', async (t) => {
  const { app, getOutput } = await run(t, 'info');
  const response = await app.inject({ method: 'POST', url: '/test/pg-error' });
  assert.equal(response.statusCode, 500);
  const line = getOutput()
    .split('\n')
    .filter((entry) => entry.includes('"msg":"unhandled error"'))
    .map((entry) => JSON.parse(entry))
    .find((entry) => entry.err.message === 'insert failed');
  assert.ok(line);
  assert.equal(line.err.cause.message, CAUSE_MESSAGE);
  assert.equal(line.err.cause.code, '23505');
});

test('a thrown plain object logs its type and not its content', async (t) => {
  const { app, getOutput } = await run(t, 'info');
  const response = await app.inject({ method: 'POST', url: '/test/thrown-object' });
  assert.equal(response.statusCode, 500);
  assert.equal(getOutput().includes('THROWNOBJECTSECRET'), false);
  assert.ok(getOutput().includes('non-Error value thrown'));
});

test('the text scrub keeps statusCode and code values in a logged error message', async (t) => {
  const { app, getOutput } = await run(t, 'info');
  const response = await app.inject({ method: 'POST', url: '/test/status-error' });
  assert.equal(response.statusCode, 500);
  const output = getOutput();
  assert.ok(output.includes('statusCode=503'));
  assert.ok(output.includes('code: FST_ERR_VALIDATION'));
});

test('the query string of a not-found path and of a health request never reaches the logs', async (t) => {
  const { app, getOutput } = await run(t, 'trace');
  const missing = await app.inject({
    method: 'GET',
    url: `/auth/nothing?token=${QUERY_TOKEN}&password=${QUERY_PASSWORD}`,
  });
  assert.equal(missing.statusCode, 404);
  assert.deepEqual(missing.json(), {
    message: 'Route GET:/auth/nothing not found',
    error: 'Not Found',
    statusCode: 404,
  });
  const health = await app.inject({ method: 'GET', url: `/health?token=${QUERY_TOKEN}` });
  assert.equal(health.statusCode, 200);
  const output = getOutput();
  assert.ok(output.includes('/auth/nothing'));
  assert.ok(output.includes('/health'));
  assert.equal(output.includes(QUERY_TOKEN), false);
  assert.equal(output.includes(QUERY_PASSWORD), false);
});

for (const path of ['/test/thrown-undefined', '/test/thrown-null']) {
  test(`a route that throws ${path.slice('/test/thrown-'.length)} answers internal through the app error handler`, async (t) => {
    const { app, getOutput } = await run(t, 'info');
    const before = getOutput().split('"msg":"unhandled error"').length;
    const response = await app.inject({ method: 'POST', url: path });
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.json(), { error: 'internal' });
    assert.equal(getOutput().split('"msg":"unhandled error"').length, before + 1);
    assert.equal(getOutput().includes('Cannot read properties'), false);
  });
}

test('an aggregate error with undefined and null items logs every item type', async (t) => {
  const { app, getOutput } = await run(t, 'info');
  const response = await app.inject({ method: 'POST', url: '/test/aggregate-undefined' });
  assert.equal(response.statusCode, 500);
  const line = getOutput()
    .split('\n')
    .filter((entry) => entry.includes('"msg":"unhandled error"'))
    .map((entry) => JSON.parse(entry))
    .find((entry) => entry.err.message === 'several failed');
  assert.ok(line);
  assert.deepEqual(
    line.err.errors.map((item: { type: string }) => item.type),
    ['undefined', 'null'],
  );
});

test('a session token written as text in an error message is scrubbed', async (t) => {
  const { app, getOutput } = await run(t, 'info');
  const response = await app.inject({ method: 'POST', url: '/test/session-token-text' });
  assert.equal(response.statusCode, 500);
  const output = getOutput();
  assert.ok(output.includes('refused sessionToken='));
  assert.equal(output.includes(TEXT_SESSION_TOKEN), false);
});

test('a new password written as text in an error message is scrubbed', async (t) => {
  const { app, getOutput } = await run(t, 'info');
  const response = await app.inject({ method: 'POST', url: '/test/new-password-text' });
  assert.equal(response.statusCode, 500);
  const output = getOutput();
  assert.ok(output.includes('refused newPassword='));
  assert.equal(output.includes(TEXT_NEW_PASSWORD), false);
});

const NEW_PASSWORD = 'log-redaction-new-password-M4w';
const OTHER_EMAIL = 'logs-two@student.pk.edu.pl';
const BARE_BODY_PATHS = new Set(['body', '*.body', '*.*.body']);

async function runCodeFlow(t: CleanupContext, level: LogLevel) {
  let output = '';
  const stream = new Writable({
    write(chunk, _enc, cb) {
      output += chunk.toString();
      cb();
    },
  });
  const { pool } = await createMigratedTestDatabase(t);
  const mailer = createMemoryMailer();
  const dispatches = createDispatchTracker();
  const app = buildApp({
    mailer,
    db: pool,
    sessionStore: createMemorySessionStore(),
    dispatches,
    accounts: createAccountsRepo(pool),
    verification: createTestVerification(pool),
    resendLimiter: createResendLimiter({ cooldownMs: 0 }),
    logger: { stream, level },
  });
  t.after(() => app.close());
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  const lastCode = () => mailer.last()!.text.match(/\d{6}/)![0];
  const otherThan = (code: string) => (code === '000000' ? '111111' : '000000');
  const codes: string[] = [];
  const wrongCodes: string[] = [];

  assert.equal((await post('/auth/sign-up', { email: EMAIL, password: PASSWORD })).statusCode, 201);
  const signUpCode = lastCode();
  codes.push(signUpCode);
  assert.equal((await post('/auth/sign-up', { email: OTHER_EMAIL, password: PASSWORD })).statusCode, 201);
  codes.push(lastCode());

  const wrongVerify = otherThan(signUpCode);
  wrongCodes.push(wrongVerify);
  const wrongVerified = await post('/auth/verify-email', { email: EMAIL, code: wrongVerify, password: PASSWORD });
  assert.equal(wrongVerified.statusCode, 400);
  const verified = await post('/auth/verify-email', { email: EMAIL, code: signUpCode, password: PASSWORD });
  assert.equal(verified.statusCode, 200);
  const tokens = [verified.json().token as string];

  mailer.clear();
  assert.equal(
    (await post('/auth/resend-code', { email: OTHER_EMAIL, purpose: 'email-verify' })).statusCode,
    200,
  );
  await dispatches.settled();
  codes.push(lastCode());

  assert.equal((await post('/auth/password-reset/request', { email: EMAIL })).statusCode, 200);
  await dispatches.settled();
  const resetCode = lastCode();
  codes.push(resetCode);

  const wrongReset = otherThan(resetCode);
  wrongCodes.push(wrongReset);
  const wrongConfirm = await post('/auth/password-reset/confirm', {
    email: EMAIL,
    code: wrongReset,
    newPassword: NEW_PASSWORD,
  });
  assert.equal(wrongConfirm.statusCode, 400);
  const confirmed = await post('/auth/password-reset/confirm', {
    email: EMAIL,
    code: resetCode,
    newPassword: NEW_PASSWORD,
  });
  assert.equal(confirmed.statusCode, 200);
  const signIn = await post('/auth/sign-in', { email: EMAIL, password: NEW_PASSWORD });
  assert.equal(signIn.statusCode, 200);
  tokens.push(signIn.json().token as string);

  const { rows } = await pool.query<{ password_hash: string }>('SELECT password_hash FROM app_user');
  return { getOutput: () => output, codes: [...codes, ...wrongCodes], tokens, hashes: rows.map((row) => row.password_hash) };
}

for (const level of ['info', 'debug', 'trace'] as const) {
  test(`log output at ${level} level after sign-up, verify-email, resend, reset request and reset confirm contains no mailed code, password, new password, token or password hash`, async (t) => {
    const { getOutput, codes, tokens, hashes } = await runCodeFlow(t, level);
    const output = getOutput();
    assert.ok(output.includes('request completed'));
    assert.equal(codes.length, 6);
    for (const code of codes) {
      assert.doesNotMatch(output, new RegExp(String.raw`(?<![\d.])${code}(?!\d)`), `code ${code} leaked at ${level}`);
    }
    for (const secret of [PASSWORD, NEW_PASSWORD, ...tokens, ...hashes]) {
      assert.equal(output.includes(secret), false, `secret leaked at ${level}`);
    }
  });
}

test('the body paths for code and newPassword redact a logged body on their own when the bare body paths are absent', async () => {
  const logged = { body: { code: '482913', newPassword: NEW_PASSWORD, note: 'kept' } };
  const lines = async (paths: string[]) => {
    let output = '';
    const stream = new Writable({
      write(chunk, _enc, cb) {
        output += chunk.toString();
        cb();
      },
    });
    const app = Fastify({ logger: { stream, level: 'info', redact: { paths, censor: CENSOR } } });
    app.log.info(logged, 'plain');
    app.log.info({ ctx: logged }, 'nested');
    app.log.info({ ctx: { req: logged } }, 'deep');
    app.log.info({ err: { code: 'ECONNREFUSED' } }, 'error code');
    await app.close();
    return output;
  };
  const withoutBareBody = REDACT.filter((path) => !BARE_BODY_PATHS.has(path));
  const protectedOutput = await lines(withoutBareBody);
  assert.equal(protectedOutput.includes('482913'), false);
  assert.equal(protectedOutput.includes(NEW_PASSWORD), false);
  assert.ok(protectedOutput.includes('"note":"kept"'));
  assert.ok(protectedOutput.includes('ECONNREFUSED'));
  const withoutBodyPaths = withoutBareBody.filter((path) => !/\.body\.(code|newPassword)$|^body\.(code|newPassword)$/.test(path));
  assert.equal(withoutBodyPaths.length, withoutBareBody.length - 6);
  const unprotectedOutput = await lines(withoutBodyPaths);
  assert.ok(unprotectedOutput.includes('482913'));
  assert.ok(unprotectedOutput.includes(NEW_PASSWORD));
});
