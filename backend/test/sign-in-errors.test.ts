import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { ARGON2_PARAMS, createDummyHashProvider, getDummyHash, verifyPassword } from '../src/accounts/password.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const PASSWORD = 'correct-horse-battery';
const EMAIL = 'jan@student.pk.edu.pl';

async function setup(t: Ctx, logger?: { stream?: Writable }) {
  const { pool } = await createMigratedTestDatabase(t);
  const calls: { storedHash: string; password: string }[] = [];
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
    verifyPassword: (input) => {
      calls.push(input);
      return verifyPassword(input);
    },
    ...(logger ? { logger } : {}),
  });
  t.after(() => app.close());
  const signIn = (payload: unknown) =>
    app.inject({ method: 'POST', url: '/auth/sign-in', payload: payload as object });
  const signUp = (email: string) =>
    app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: PASSWORD } });
  const verify = (email: string) =>
    pool.query('UPDATE app_user SET email_verified_at = now() WHERE email = $1', [email]);
  return { pool, calls, signIn, signUp, verify };
}

test('unknown, wrong-password and malformed e-mails give the same 401 and a byte-identical response', async (t) => {
  const { signIn, signUp, verify } = await setup(t);
  await signUp(EMAIL);
  await verify(EMAIL);
  const attempts = [
    { email: 'nobody@student.pk.edu.pl', password: PASSWORD },
    { email: EMAIL, password: 'wrong-password-123' },
    { email: 'not-an-email', password: PASSWORD },
    { email: 'jan@gmail.com', password: PASSWORD },
    { email: `${'a'.repeat(230)}@student.pk.edu.pl`, password: PASSWORD },
    { email: 'a\u0000b@student.pk.edu.pl', password: PASSWORD },
  ];
  const responses = [];
  for (const payload of attempts) responses.push(await signIn(payload));
  const first = responses[0]!;
  assert.equal(first.statusCode, 401);
  assert.equal(first.body, '{"error":"invalid-credentials"}');
  for (const response of responses) {
    assert.equal(response.statusCode, first.statusCode);
    assert.equal(response.body, first.body);
    assert.equal(response.headers['content-type'], first.headers['content-type']);
    assert.equal(response.headers['content-length'], first.headers['content-length']);
  }
});

test('an unknown e-mail runs a verify against the dummy hash', async (t) => {
  const { calls, signIn } = await setup(t);
  await signIn({ email: 'nobody@student.pk.edu.pl', password: PASSWORD });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.storedHash, await getDummyHash());
});

test('a malformed e-mail runs a verify against the dummy hash', async (t) => {
  const { calls, signIn } = await setup(t);
  await signIn({ email: 'not-an-email', password: PASSWORD });
  await signIn({ email: 'jan@gmail.com', password: PASSWORD });
  assert.equal(calls.length, 2);
  for (const call of calls) assert.equal(call.storedHash, await getDummyHash());
});

test('a known e-mail runs a verify against the stored hash and not the dummy hash', async (t) => {
  const { pool, calls, signIn, signUp } = await setup(t);
  await signUp(EMAIL);
  const response = await signIn({ email: EMAIL, password: 'wrong-password-123' });
  assert.equal(response.statusCode, 401);
  assert.equal(response.body, '{"error":"invalid-credentials"}');
  const { rows } = await pool.query('SELECT password_hash FROM app_user');
  assert.equal(calls.length, 1);
  assert.equal(calls[0]!.storedHash, rows[0].password_hash);
  assert.notEqual(calls[0]!.storedHash, await getDummyHash());
});

test('the dummy hash is an argon2id hash with the shared parameters computed once', async () => {
  const hash = await getDummyHash();
  const { memoryCost, timeCost, parallelism } = ARGON2_PARAMS;
  assert.ok(hash.startsWith(`$argon2id$v=19$m=${memoryCost},t=${timeCost},p=${parallelism}$`));
  assert.equal(await getDummyHash(), hash);
});

test('a failed dummy hash computation is not cached and the next call retries', async () => {
  let calls = 0;
  const provider = createDummyHashProvider(async () => {
    calls += 1;
    if (calls === 1) throw new Error('hasher failed');
    return 'hash-after-retry';
  });
  await assert.rejects(provider(), /hasher failed/);
  assert.equal(await provider(), 'hash-after-retry');
  assert.equal(await provider(), 'hash-after-retry');
  assert.equal(calls, 2);
});

test('the dummy hash does not accept the submitted password', async () => {
  assert.equal(await verifyPassword({ storedHash: await getDummyHash(), password: PASSWORD }), false);
});

test('a non-string e-mail still gets 400 invalid-input from the schema without a verify', async (t) => {
  const { calls, signIn } = await setup(t);
  const response = await signIn({ email: 5, password: PASSWORD });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'invalid-input' });
  assert.equal(calls.length, 0);
});

const EMPTY_FIELDS = [
  { email: '', password: PASSWORD },
  { email: '   ', password: PASSWORD },
  { email: EMAIL, password: '' },
  { email: '', password: '' },
];

test('an empty or blank e-mail or an empty password gets 400 invalid-input without a verify', async (t) => {
  const { calls, signIn } = await setup(t);
  for (const payload of EMPTY_FIELDS) {
    const response = await signIn(payload);
    assert.equal(response.statusCode, 400, JSON.stringify(payload));
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
  assert.equal(calls.length, 0);
});

test('empty sign-in fields do not count toward the attempt limit', async (t) => {
  const { signIn } = await setup(t);
  for (let i = 0; i < 20; i++) for (const payload of EMPTY_FIELDS) await signIn(payload);
  const response = await signIn({ email: EMAIL, password: PASSWORD });
  assert.equal(response.statusCode, 401);
});

test('the sign-in password never appears in log output', async (t) => {
  const secret = 'sign-in-secret-password-xyz';
  let output = '';
  const stream = new Writable({
    write(chunk, _enc, cb) {
      output += chunk.toString();
      cb();
    },
  });
  const { signIn, signUp, verify } = await setup(t, { stream });
  await signUp(EMAIL);
  await verify(EMAIL);
  await signIn({ email: EMAIL, password: secret });
  await signIn({ email: 'nobody@student.pk.edu.pl', password: secret });
  await signIn({ email: 5, password: secret });
  assert.ok(output.length > 0);
  assert.equal(output.includes(secret), false);
});
