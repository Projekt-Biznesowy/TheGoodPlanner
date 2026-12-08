import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createTestVerification } from './support/test-verification.ts';
import { buildApp } from '../src/app.ts';
import type { SessionStore } from '../src/session/session-store.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { assignRole } from './support/groups.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const UNAUTHORIZED = { error: 'unauthorized' };
const FORBIDDEN = { error: 'forbidden' };
const ANY_ROLE = ['student', 'starosta', 'lecturer', 'admin'] as const;

async function setup(t: Ctx, sessionStore: SessionStore = createMemorySessionStore()) {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore,
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
  });
  app.get('/test/lecturer-admin', { config: { access: ['lecturer', 'admin'] } }, async () => ({ ok: true }));
  app.get('/test/whoami', { config: { access: ANY_ROLE } }, async (request) => ({
    principal: request.principal,
  }));
  app.post(
    '/test/validated',
    {
      config: { access: ['admin'] },
      schema: { body: { type: 'object', required: ['name'], properties: { name: { type: 'string' } } } },
    },
    async () => ({ ok: true }),
  );
  app.get('/test/throws-401', { config: { access: 'public' } }, async () => {
    throw Object.assign(new Error('x'), { statusCode: 401 });
  });
  app.get('/test/throws-403', { config: { access: 'public' } }, async () => {
    throw Object.assign(new Error('x'), { statusCode: 403 });
  });
  app.get('/test/throws-404', { config: { access: 'public' } }, async () => {
    throw Object.assign(new Error('x'), { statusCode: 404 });
  });
  t.after(() => app.close());

  async function createUser(email: string, baseRole: 'student' | 'lecturer', verified = true) {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
       VALUES ($1, 'not-a-real-hash', $2, ${verified ? 'now()' : 'NULL'}) RETURNING id`,
      [email, baseRole],
    );
    const id = rows[0]!.id;
    return { id, token: (await sessionStore.issue(id, { passwordHash: 'not-a-real-hash' }))! };
  }
  const assign = (userId: string, role: 'admin' | 'starosta') => assignRole(pool, userId, role);
  const get = (url: string, authorization?: string) =>
    app.inject({ method: 'GET', url, ...(authorization ? { headers: { authorization } } : {}) });
  const bearer = (token: string) => `Bearer ${token}`;
  return { pool, app, createUser, assign, get, bearer };
}

test('a protected route without a token is 401 with a generic body', async (t) => {
  const { get } = await setup(t);
  const response = await get('/test/lecturer-admin');
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), UNAUTHORIZED);
});

test('a protected route with an unknown token is 401', async (t) => {
  const { get, bearer } = await setup(t);
  const response = await get('/test/lecturer-admin', bearer('not-issued'));
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), UNAUTHORIZED);
});

test('malformed Authorization headers are 401', async (t) => {
  const { get, createUser } = await setup(t);
  const { token } = await createUser('anna@pk.edu.pl', 'lecturer');
  const headers = [token, `Basic ${token}`, 'Bearer', 'Bearer ', `Bearer ${token} extra`, `Token ${token}`, `Bearer ${'a'.repeat(600)}`];
  for (const header of headers) {
    const response = await get('/test/lecturer-admin', header);
    assert.equal(response.statusCode, 401, header);
    assert.deepEqual(response.json(), UNAUTHORIZED);
  }
});

test('the Bearer scheme is matched case-insensitively', async (t) => {
  const { get, createUser } = await setup(t);
  const { token } = await createUser('anna@pk.edu.pl', 'lecturer');
  const response = await get('/test/lecturer-admin', `bearer ${token}`);
  assert.equal(response.statusCode, 200);
});

test('a student token on a lecturer and admin route is 403 with a generic body', async (t) => {
  const { get, bearer, createUser } = await setup(t);
  const { token } = await createUser('jan@student.pk.edu.pl', 'student');
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), FORBIDDEN);
});

test('a starosta token on a lecturer and admin route is 403', async (t) => {
  const { get, bearer, createUser, assign } = await setup(t);
  const { id, token } = await createUser('jan@student.pk.edu.pl', 'student');
  await assign(id, 'starosta');
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 403);
});

test('a lecturer token on a lecturer and admin route is 200', async (t) => {
  const { get, bearer, createUser } = await setup(t);
  const { token } = await createUser('anna@pk.edu.pl', 'lecturer');
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { ok: true });
});

test('an admin token on a lecturer and admin route is 200', async (t) => {
  const { get, bearer, createUser, assign } = await setup(t);
  const { id, token } = await createUser('root@pk.edu.pl', 'lecturer');
  await assign(id, 'admin');
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 200);
});

test('deactivating an admin assignment makes the next request with the same token 403', async (t) => {
  const { get, bearer, createUser, assign, pool } = await setup(t);
  const { id, token } = await createUser('adam@student.pk.edu.pl', 'student');
  await assign(id, 'admin');
  assert.equal((await get('/test/lecturer-admin', bearer(token))).statusCode, 200);
  await pool.query('UPDATE role_assignment SET active = false, revoked_by = user_id, revoked_at = now() WHERE user_id = $1', [id]);
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), FORBIDDEN);
});

test('granting an admin assignment lifts the next request with the same token from 403 to 200', async (t) => {
  const { get, bearer, createUser, assign } = await setup(t);
  const { id, token } = await createUser('adam@student.pk.edu.pl', 'student');
  assert.equal((await get('/test/lecturer-admin', bearer(token))).statusCode, 403);
  await assign(id, 'admin');
  assert.equal((await get('/test/lecturer-admin', bearer(token))).statusCode, 200);
});

test('a token whose account was deleted is 401', async (t) => {
  const { get, bearer, createUser, pool } = await setup(t);
  const { id, token } = await createUser('anna@pk.edu.pl', 'lecturer');
  await pool.query('DELETE FROM app_user WHERE id = $1', [id]);
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), UNAUTHORIZED);
});

test('a token whose account is unverified is 401', async (t) => {
  const { get, bearer, createUser } = await setup(t);
  const { token } = await createUser('anna@pk.edu.pl', 'lecturer', false);
  const response = await get('/test/lecturer-admin', bearer(token));
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), UNAUTHORIZED);
});

test('a session that resolves to something other than an account id is 401', async (t) => {
  const store = createMemorySessionStore();
  const { get, bearer } = await setup(t, { ...store, resolve: async () => 'not-a-uuid' });
  const response = await get('/test/lecturer-admin', bearer('anything'));
  assert.equal(response.statusCode, 401);
});

test('a failing session store answers 500 internal and not 401', async (t) => {
  const store = createMemorySessionStore();
  const { get, bearer } = await setup(t, {
    ...store,
    resolve: async () => {
      throw new Error('store down');
    },
  });
  const response = await get('/test/lecturer-admin', bearer('anything'));
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
});

test('the access check runs before body validation', async (t) => {
  const { app, bearer, createUser } = await setup(t);
  const anonymous = await app.inject({ method: 'POST', url: '/test/validated', payload: {} });
  assert.equal(anonymous.statusCode, 401);
  const { token } = await createUser('jan@student.pk.edu.pl', 'student');
  const student = await app.inject({
    method: 'POST',
    url: '/test/validated',
    payload: {},
    headers: { authorization: bearer(token) },
  });
  assert.equal(student.statusCode, 403);
});

test('the resolved principal is available to the handler with the effective role', async (t) => {
  const { get, bearer, createUser, assign } = await setup(t);
  const { id, token } = await createUser('adam@student.pk.edu.pl', 'student');
  await assign(id, 'starosta');
  const response = await get('/test/whoami', bearer(token));
  assert.deepEqual(response.json(), {
    principal: { id, email: 'adam@student.pk.edu.pl', role: 'starosta' },
  });
});

test('GET /auth/me returns the id, e-mail and role of the signed-in account', async (t) => {
  const { get, bearer, createUser } = await setup(t);
  const { id, token } = await createUser('anna@pk.edu.pl', 'lecturer');
  const response = await get('/auth/me', bearer(token));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { id, email: 'anna@pk.edu.pl', role: 'lecturer' });
});

test('GET /auth/me does not return the password hash', async (t) => {
  const { get, bearer, createUser } = await setup(t);
  const { token } = await createUser('anna@pk.edu.pl', 'lecturer');
  const response = await get('/auth/me', bearer(token));
  assert.equal(response.body.includes('not-a-real-hash'), false);
});

test('GET /auth/me serves every signed-in role', async (t) => {
  const { get, bearer, createUser, assign } = await setup(t);
  const student = await createUser('jan@student.pk.edu.pl', 'student');
  const starosta = await createUser('ola@student.pk.edu.pl', 'student');
  const admin = await createUser('root@pk.edu.pl', 'lecturer');
  await assign(starosta.id, 'starosta');
  await assign(admin.id, 'admin');
  const roles = [];
  for (const user of [student, starosta, admin]) {
    roles.push((await get('/auth/me', bearer(user.token))).json().role);
  }
  assert.deepEqual(roles, ['student', 'starosta', 'admin']);
});

test('a handler error with status 401 stays 401 and is not turned into invalid-input', async (t) => {
  const { get } = await setup(t);
  const response = await get('/test/throws-401');
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), UNAUTHORIZED);
});

test('a handler error with status 403 stays 403 and is not turned into invalid-input', async (t) => {
  const { get } = await setup(t);
  const response = await get('/test/throws-403');
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), FORBIDDEN);
});

test('other client errors from a handler are still invalid-input', async (t) => {
  const { get } = await setup(t);
  const response = await get('/test/throws-404');
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'invalid-input' });
});
