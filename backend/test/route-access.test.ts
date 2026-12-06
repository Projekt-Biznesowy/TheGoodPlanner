import assert from 'node:assert/strict';
import { test } from 'node:test';
import Fastify from 'fastify';
import type { AccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { registerGuard } from '../src/auth/guard.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { stubAccountDeps } from './support/app-stubs.ts';

type Ctx = { after: (fn: () => Promise<void>) => void };

const accounts: AccountsRepo = {
  findByEmail: async () => undefined,
  findByPkEmail: async () => undefined,
  findPrincipalById: async () => undefined,
  findDomainRole: async () => undefined,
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

function build(t: Ctx) {
  const db = { query: async () => ({}) };
  const app = buildApp({ mailer: createMemoryMailer(), db, sessionStore: createMemorySessionStore(), accounts, verification: stubAccountDeps().verification });
  t.after(() => app.close());
  return app;
}

function bare(t: Ctx) {
  const app = Fastify();
  t.after(() => app.close());
  return app;
}

const guardDeps = { sessionStore: createMemorySessionStore(), accounts };

test('the real app starts because every route declares its access', async (t) => {
  await build(t).ready();
});

test('adding a route that declares no access fails', (t) => {
  const app = build(t);
  assert.throws(() => app.get('/undeclared', async () => ({ ok: true })), /GET \/undeclared declares no access/);
});

test('adding a route with a config without access fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/undeclared', { config: {} }, async () => ({ ok: true })),
    /declares no access/,
  );
});

test('adding a route that lists no roles fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/empty', { config: { access: [] as never } }, async () => ({ ok: true })),
    /declares no access/,
  );
});

test('adding a route with a bare role name instead of a list fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/bare', { config: { access: 'admin' as never } }, async () => ({ ok: true })),
    /declares no access/,
  );
});

test('adding a route with an unknown role in the list fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/bogus', { config: { access: ['admin', 'bogus'] as never } }, async () => ({ ok: true })),
    /declares no access/,
  );
});

test('adding a route with a non-string role in the list fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/number', { config: { access: [1] as never } }, async () => ({ ok: true })),
    /declares no access/,
  );
});

test('adding a route with public inside a list fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/listed-public', { config: { access: ['public'] as never } }, async () => ({ ok: true })),
    /declares no access/,
  );
});

test('adding a route with an allow-if-owner action and no resource loader fails', (t) => {
  const app = build(t);
  assert.throws(
    () => app.get('/owned', { config: { access: { action: 'read-own-plan' } } }, async () => ({ ok: true })),
    /GET \/owned action 'read-own-plan' needs a resource loader/,
  );
});

test('adding a POST route that declares no access fails', (t) => {
  const app = build(t);
  assert.throws(() => app.post('/undeclared', async () => ({ ok: true })), /POST \/undeclared declares no access/);
});

test('a route registered before the guard is denied with 500 and not served', async (t) => {
  const app = bare(t);
  app.get('/early', async () => ({ secret: true }));
  registerGuard(app, guardDeps);
  const response = await app.inject({ method: 'GET', url: '/early' });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
});

test('a route whose access is cleared by a later hook is denied with 500 and not served', async (t) => {
  const app = bare(t);
  registerGuard(app, guardDeps);
  app.addHook('onRoute', (route) => {
    route.config = {};
  });
  app.get('/cleared', { config: { access: 'public' } }, async () => ({ secret: true }));
  const response = await app.inject({ method: 'GET', url: '/cleared' });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
});

test('a public route answers without a token', async (t) => {
  const app = build(t);
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
});

test('sign-up and sign-in are public and reach body validation without a token', async (t) => {
  const app = build(t);
  for (const url of ['/auth/sign-up', '/auth/sign-in']) {
    const response = await app.inject({ method: 'POST', url, payload: {} });
    assert.equal(response.statusCode, 400, url);
  }
});

test('GET /auth/me without a token is 401', async (t) => {
  const app = build(t);
  const response = await app.inject({ method: 'GET', url: '/auth/me' });
  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.json(), { error: 'unauthorized' });
});

test('an unknown path is 404 and not an access error', async (t) => {
  const app = build(t);
  const response = await app.inject({ method: 'GET', url: '/nope' });
  assert.equal(response.statusCode, 404);
});
