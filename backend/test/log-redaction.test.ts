import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import type { LogLevel } from 'fastify';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';

const PASSWORD = 'log-redaction-password-Q7x';
const WRONG_PASSWORD = 'log-redaction-wrong-Z9k';
const EMAIL = 'logs@student.pk.edu.pl';
const QUERY_TOKEN = 'QUERYTOKEN-8d2f';
const QUERY_PASSWORD = 'QUERYPW-3c7a';
const CAUSE_MESSAGE = 'duplicate key value violates unique constraint';
const TEXT_SESSION_TOKEN = 'TEXTSESSIONTOKEN-5e1b';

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
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool),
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
