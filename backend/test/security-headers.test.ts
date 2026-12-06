import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { stubAccountDeps } from './support/app-stubs.ts';

type Ctx = { after: (fn: () => Promise<void>) => void };

const EXPECTED = {
  'x-content-type-options': 'nosniff',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=31536000',
  'cache-control': 'no-store',
};

function build(t: Ctx, principalRole?: 'student', db: { query: () => Promise<unknown> } = { query: async () => ({}) }) {
  const sessionStore = createMemorySessionStore();
  const accounts: AccountsRepo = {
    findByEmail: async () => undefined,
    findByPkEmail: async () => undefined,
    findDomainRole: async () => undefined,
    findPrincipalById: async (id) =>
      principalRole
        ? { id, email: 'a@student.pk.edu.pl', baseRole: principalRole, assignmentRoles: [], verifiedAt: new Date() }
        : undefined,
    registerPending: async () => {
      throw new Error('not used');
    },
    inTransaction: async () => {
      throw new Error('not used');
    },
    verifyPendingEmail: async () => {
      throw new Error('not used');
    },
    resetPassword: async () => {
      throw new Error('not used');
    },
  };
  const app = buildApp({ mailer: createMemoryMailer(), db, sessionStore, accounts, verification: stubAccountDeps().verification });
  app.get('/test/boom', { config: { access: 'public' } }, async () => {
    throw new Error('boom');
  });
  app.get('/test/own-cache', { config: { access: 'public' } }, async (_request, reply) => {
    reply.header('cache-control', 'public, max-age=60');
    return { ok: true };
  });
  app.get('/test/admin-only', { config: { access: ['admin'] } }, async () => ({ ok: true }));
  t.after(() => app.close());
  return { app, sessionStore };
}

function assertHeaders(headers: Record<string, unknown>) {
  for (const [name, value] of Object.entries(EXPECTED)) {
    assert.equal(headers[name], value, name);
  }
}

test('a 200 response carries the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  assertHeaders(response.headers);
});

test('a 401 sent by the guard carries the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'GET', url: '/auth/me' });
  assert.equal(response.statusCode, 401);
  assertHeaders(response.headers);
});

test('a 403 sent by the guard carries the security headers', async (t) => {
  const { app, sessionStore } = build(t, 'student');
  const token = (await sessionStore.issue('11111111-1111-1111-1111-111111111111', { passwordHash: 'h' }))!;
  const response = await app.inject({
    method: 'GET',
    url: '/test/admin-only',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.statusCode, 403);
  assertHeaders(response.headers);
});

test('a 404 carries the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'GET', url: '/nope' });
  assert.equal(response.statusCode, 404);
  assertHeaders(response.headers);
});

test('a 400 from body validation carries the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'POST', url: '/auth/sign-in', payload: {} });
  assert.equal(response.statusCode, 400);
  assertHeaders(response.headers);
});

test('a 500 from a throwing handler carries the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'GET', url: '/test/boom' });
  assert.equal(response.statusCode, 500);
  assertHeaders(response.headers);
});

test('a malformed URL gets a 400 invalid-input body with the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'GET', url: '/%zz' });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'invalid-input' });
  assertHeaders(response.headers);
});

test('a 503 from an unreachable database carries the security headers', async (t) => {
  const { app } = build(t, undefined, {
    query: async () => {
      throw new Error('down');
    },
  });
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 503);
  assertHeaders(response.headers);
});

test('a 413 from an oversized body carries the security headers', async (t) => {
  const { app } = build(t);
  const response = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: 'a'.repeat(2 * 1024 * 1024), password: 'x' },
  });
  assert.equal(response.statusCode, 413);
  assertHeaders(response.headers);
});

test('a route that sets its own cache-control keeps it while the other defaults are added', async (t) => {
  const { app } = build(t);
  const response = await app.inject({ method: 'GET', url: '/test/own-cache' });
  assert.equal(response.statusCode, 200);
  assertHeaders({ ...response.headers, 'cache-control': 'no-store' });
  assert.equal(response.headers['cache-control'], 'public, max-age=60');
});
