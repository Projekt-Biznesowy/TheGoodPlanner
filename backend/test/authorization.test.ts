import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createTestVerification } from './support/test-verification.ts';
import { buildApp } from '../src/app.ts';
import type { Access } from '../src/auth/guard.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };
type Role = 'student' | 'starosta' | 'lecturer' | 'admin';

const FORBIDDEN = { error: 'forbidden' };
const ROLES: readonly Role[] = ['student', 'starosta', 'lecturer', 'admin'];

async function setup(t: Ctx, routes: Record<string, unknown>) {
  const { pool } = await createMigratedTestDatabase(t);
  const sessionStore = createMemorySessionStore();
  const app = buildApp({ mailer: createMemoryMailer(), db: pool, sessionStore, accounts: createAccountsRepo(pool), verification: createTestVerification(pool) });
  const calls: string[] = [];
  for (const [path, action] of Object.entries(routes)) {
    app.get(path, { config: { access: { action } as Access } }, async () => {
      calls.push(path);
      return { ok: true };
    });
  }
  await app.ready();
  t.after(() => app.close());

  async function tokenFor(role: Role) {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
       VALUES ($1, 'not-a-real-hash', $2, now()) RETURNING id`,
      [`${role}@pk.edu.pl`, role === 'lecturer' ? 'lecturer' : 'student'],
    );
    const id = rows[0]!.id;
    if (role === 'starosta' || role === 'admin') {
      await pool.query('INSERT INTO role_assignment (user_id, role) VALUES ($1, $2)', [id, role]);
    }
    return (await sessionStore.issue(id, { passwordHash: 'not-a-real-hash' }))!;
  }
  const get = (url: string, token?: string) =>
    app.inject({ method: 'GET', url, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) });
  return { get, tokenFor, calls };
}

test('an allow action lets an admin through to the handler', async (t) => {
  const { get, tokenFor, calls } = await setup(t, { '/test/import': 'import-plan' });
  const response = await get('/test/import', await tokenFor('admin'));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(calls, ['/test/import']);
});

test('a deny cell answers 403 for student, starosta and lecturer without calling the handler', async (t) => {
  const { get, tokenFor, calls } = await setup(t, { '/test/import': 'import-plan' });
  for (const role of ['student', 'starosta', 'lecturer'] as const) {
    const response = await get('/test/import', await tokenFor(role));
    assert.equal(response.statusCode, 403, role);
    assert.deepEqual(response.json(), FORBIDDEN);
  }
  assert.deepEqual(calls, []);
});

test('an action outside the matrix answers 403 for every role without calling the handler', async (t) => {
  const { get, tokenFor, calls } = await setup(t, {
    '/test/unknown': 'delete-everything',
    '/test/prototype': 'constructor',
  });
  for (const role of ROLES) {
    const token = await tokenFor(role);
    for (const url of ['/test/unknown', '/test/prototype']) {
      const response = await get(url, token);
      assert.equal(response.statusCode, 403, `${role} ${url}`);
      assert.deepEqual(response.json(), FORBIDDEN);
    }
  }
  assert.deepEqual(calls, []);
});

test('an action route without a token is 401', async (t) => {
  const { get, calls } = await setup(t, { '/test/import': 'import-plan', '/test/unknown': 'delete-everything' });
  for (const url of ['/test/import', '/test/unknown']) {
    const response = await get(url);
    assert.equal(response.statusCode, 401, url);
    assert.deepEqual(response.json(), { error: 'unauthorized' });
  }
  assert.deepEqual(calls, []);
});

test('an action row that allows every role lets each role through to the handler', async (t) => {
  const { get, tokenFor } = await setup(t, { '/test/sign-in': 'sign-in' });
  for (const role of ROLES) {
    const response = await get('/test/sign-in', await tokenFor(role));
    assert.equal(response.statusCode, 200, role);
  }
});

test('a malformed action declaration fails at registration', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createMemorySessionStore(),
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
  });
  t.after(() => app.close());
  for (const access of [{ action: 42 }, {}, { action: '' }, { action: ['import-plan'] }]) {
    assert.throws(
      () => app.get('/test/bad', { config: { access: access as unknown as Access } }, async () => ({})),
      /declares no access/,
    );
  }
});
