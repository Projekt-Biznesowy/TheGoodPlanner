import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

const PASSWORD = 'correct-horse-battery';
const DAY = 24 * 60 * 60 * 1000;

async function setup(t: CleanupContext) {
  const { pool } = await createMigratedTestDatabase(t);
  let time = Date.parse('2026-10-01T08:00:00Z');
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createPgSessionStore(pool, { now: () => new Date(time) }),
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
  });
  t.after(() => app.close());
  const createUser = async (email: string) => {
    const created = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: PASSWORD } });
    assert.equal(created.statusCode, 201);
    const id: string = (await pool.query('SELECT id FROM app_user WHERE email = $1', [email])).rows[0].id;
    await pool.query('UPDATE app_user SET email_verified_at = now() WHERE id = $1', [id]);
    return id;
  };
  const signIn = async (email: string): Promise<string> => {
    const response = await app.inject({ method: 'POST', url: '/auth/sign-in', payload: { email, password: PASSWORD } });
    assert.equal(response.statusCode, 200);
    return response.json().token;
  };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const me = async (token: string) =>
    (await app.inject({ method: 'GET', url: '/auth/me', headers: bearer(token) })).statusCode;
  const post = (url: string, token?: string) =>
    app.inject({ method: 'POST', url, headers: token ? bearer(token) : {} });
  const createAdmin = async () => {
    const id = await createUser('admin@pk.edu.pl');
    await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [id]);
    return signIn('admin@pk.edu.pl');
  };
  return { createUser, createAdmin, signIn, me, post, advance: (ms: number) => (time += ms) };
}

const JAN = 'jan@student.pk.edu.pl';
const ANNA = 'anna@student.pk.edu.pl';

test('after sign-out the same token gets 401 and another session of the user stays', async (t) => {
  const { createUser, signIn, me, post } = await setup(t);
  await createUser(JAN);
  const phone = await signIn(JAN);
  const laptop = await signIn(JAN);
  const response = await post('/auth/sign-out', phone);
  assert.equal(response.statusCode, 204);
  assert.equal(response.body, '');
  assert.equal(await me(phone), 401);
  assert.equal(await me(laptop), 200);
});

test('sign-out-all ends every session of the user and no session of anyone else', async (t) => {
  const { createUser, signIn, me, post } = await setup(t);
  await createUser(JAN);
  await createUser(ANNA);
  const phone = await signIn(JAN);
  const laptop = await signIn(JAN);
  const anna = await signIn(ANNA);
  assert.equal((await post('/auth/sign-out-all', phone)).statusCode, 204);
  assert.equal(await me(phone), 401);
  assert.equal(await me(laptop), 401);
  assert.equal(await me(anna), 200);
});

test('sign-out without a token or with a signed-out token gets 401', async (t) => {
  const { createUser, signIn, post } = await setup(t);
  await createUser(JAN);
  const token = await signIn(JAN);
  await post('/auth/sign-out', token);
  for (const url of ['/auth/sign-out', '/auth/sign-out-all']) {
    assert.equal((await post(url)).statusCode, 401, url);
    assert.equal((await post(url, token)).statusCode, 401, url);
  }
});

test('an admin signs a user out of all devices and stays signed in', async (t) => {
  const { createUser, createAdmin, signIn, me, post } = await setup(t);
  const id = await createUser(JAN);
  const phone = await signIn(JAN);
  const laptop = await signIn(JAN);
  const admin = await createAdmin();
  assert.equal((await post(`/admin/users/${id}/sign-out`, admin)).statusCode, 204);
  assert.equal(await me(phone), 401);
  assert.equal(await me(laptop), 401);
  assert.equal(await me(admin), 200);
});

test('a user who is not an admin cannot sign another user out', async (t) => {
  const { createUser, signIn, me, post } = await setup(t);
  const janId = await createUser(JAN);
  await createUser(ANNA);
  const jan = await signIn(JAN);
  const anna = await signIn(ANNA);
  const response = await post(`/admin/users/${janId}/sign-out`, anna);
  assert.equal(response.statusCode, 403);
  assert.equal(await me(jan), 200);
});

test('signing out an unknown or malformed user id gets 404', async (t) => {
  const { createAdmin, post } = await setup(t);
  const admin = await createAdmin();
  for (const id of ['00000000-0000-0000-0000-000000000000', 'not-a-uuid']) {
    const response = await post(`/admin/users/${id}/sign-out`, admin);
    assert.equal(response.statusCode, 404, id);
    assert.deepEqual(response.json(), { error: 'not-found' });
  }
});

test('an expired session token gets 401', async (t) => {
  const { createUser, signIn, me, advance } = await setup(t);
  await createUser(JAN);
  const token = await signIn(JAN);
  advance(30 * DAY);
  assert.equal(await me(token), 401);
});
