import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { stubAccountDeps } from './support/app-stubs.ts';

type Ctx = { after: (fn: () => Promise<void>) => void };

const LISTED = 'http://localhost:8081';
const OTHER = 'https://evil.example';

function build(t: Ctx, corsOrigins?: string[]) {
  const sessionStore = createMemorySessionStore();
  const accounts: AccountsRepo = {
    findByEmail: async () => undefined,
    findByPkEmail: async () => undefined,
    findDomainRole: async () => undefined,
    findPrincipalById: async (id) => ({
      id,
      email: 'a@student.pk.edu.pl',
      baseRole: 'student',
      assignmentRoles: [],
      verifiedAt: new Date(),
    }),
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
  const app = buildApp({ mailer: createMemoryMailer(), db: { query: async () => ({}) }, sessionStore, accounts, verification: stubAccountDeps().verification, corsOrigins });
  let handlerCalls = 0;
  app.get('/test/protected', { config: { access: ['student'] } }, async () => {
    handlerCalls += 1;
    return { ok: true };
  });
  t.after(() => app.close());
  return { app, sessionStore, handlerCalls: () => handlerCalls };
}

const preflight = (origin: string, url = '/auth/me') => ({
  method: 'OPTIONS' as const,
  url,
  headers: {
    origin,
    'access-control-request-method': 'GET',
    'access-control-request-headers': 'authorization, content-type',
  },
});

test('a preflight from a listed origin to a protected route succeeds without a token', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject(preflight(LISTED));
  assert.equal(response.statusCode, 204);
  assert.equal(response.headers['access-control-allow-origin'], LISTED);
  assert.match(String(response.headers['access-control-allow-headers']), /authorization/i);
  assert.match(String(response.headers['access-control-allow-methods']), /GET/);
});

test('a preflight never reaches the handler of a protected route', async (t) => {
  const { app, handlerCalls } = build(t, [LISTED]);
  const response = await app.inject(preflight(LISTED, '/test/protected'));
  assert.equal(response.statusCode, 204);
  assert.equal(handlerCalls(), 0);
});

test('a preflight from an unlisted origin gets no allow-origin header', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject(preflight(OTHER));
  assert.equal(response.headers['access-control-allow-origin'], undefined);
});

test('a preflight gets no allow-origin header when no origins are configured', async (t) => {
  const { app } = build(t);
  const response = await app.inject(preflight(LISTED));
  assert.equal(response.headers['access-control-allow-origin'], undefined);
});

test('a normal request from a listed origin echoes that origin and varies on Origin', async (t) => {
  const { app } = build(t, [LISTED, 'https://app.example.pl']);
  const response = await app.inject({ method: 'GET', url: '/health', headers: { origin: 'https://app.example.pl' } });
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['access-control-allow-origin'], 'https://app.example.pl');
  assert.match(String(response.headers.vary), /origin/i);
});

test('a normal request from an unlisted origin gets no allow-origin header', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject({ method: 'GET', url: '/health', headers: { origin: OTHER } });
  assert.equal(response.headers['access-control-allow-origin'], undefined);
});

test('credentials are never allowed', async (t) => {
  const { app } = build(t, [LISTED]);
  const pre = await app.inject(preflight(LISTED));
  const normal = await app.inject({ method: 'GET', url: '/health', headers: { origin: LISTED } });
  assert.equal(pre.headers['access-control-allow-credentials'], undefined);
  assert.equal(normal.headers['access-control-allow-credentials'], undefined);
});

test('a request without Origin behaves as before', async (t) => {
  const { app } = build(t, [LISTED]);
  const health = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(health.statusCode, 200);
  assert.equal(health.headers['access-control-allow-origin'], undefined);
  const me = await app.inject({ method: 'GET', url: '/auth/me' });
  assert.equal(me.statusCode, 401);
});

test('a protected route still demands a token for a listed origin', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject({ method: 'GET', url: '/auth/me', headers: { origin: LISTED } });
  assert.equal(response.statusCode, 401);
  assert.equal(response.headers['access-control-allow-origin'], LISTED);
});

test('a protected route works with a token from a listed origin', async (t) => {
  const { app, sessionStore, handlerCalls } = build(t, [LISTED]);
  const token = (await sessionStore.issue('11111111-1111-1111-1111-111111111111', { passwordHash: 'h' }))!;
  const response = await app.inject({
    method: 'GET',
    url: '/test/protected',
    headers: { origin: LISTED, authorization: `Bearer ${token}` },
  });
  assert.equal(response.statusCode, 200);
  assert.equal(handlerCalls(), 1);
});

test('an OPTIONS request without Origin is rejected without CORS headers', async (t) => {
  const { app, handlerCalls } = build(t, [LISTED]);
  const response = await app.inject({ method: 'OPTIONS', url: '/test/protected' });
  assert.equal(response.statusCode, 404);
  assert.equal(response.headers['access-control-allow-origin'], undefined);
  assert.equal(handlerCalls(), 0);
});

test('a preflight from an unlisted origin gets no CORS headers at all and never reaches a handler', async (t) => {
  const { app, handlerCalls } = build(t, [LISTED]);
  const response = await app.inject(preflight(OTHER, '/test/protected'));
  assert.equal(response.statusCode, 404);
  for (const name of [
    'access-control-allow-origin',
    'access-control-allow-methods',
    'access-control-allow-headers',
    'access-control-max-age',
  ]) {
    assert.equal(response.headers[name], undefined, name);
  }
  assert.equal(handlerCalls(), 0);
});

test('a preflight from the null origin gets no CORS headers', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject(preflight('null'));
  assert.equal(response.headers['access-control-allow-origin'], undefined);
  assert.equal(response.headers['access-control-allow-methods'], undefined);
});

test('a listed preflight sets a ten-minute max age', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject(preflight(LISTED));
  assert.equal(response.headers['access-control-max-age'], '600');
});

test('a listed-origin response exposes retry-after, etag, and plan version headers and preflight allows if-none-match', async (t) => {
  const { app } = build(t, [LISTED]);
  const response = await app.inject({ method: 'GET', url: '/health', headers: { origin: LISTED } });
  const exposed = String(response.headers['access-control-expose-headers']);
  assert.match(exposed, /retry-after/i);
  assert.match(exposed, /x-plan-version/i);
  assert.match(exposed, /x-plan-hash/i);
  assert.match(exposed, /etag/i);

  const pre = await app.inject({
    method: 'OPTIONS',
    url: '/plans/my',
    headers: {
      origin: LISTED,
      'access-control-request-method': 'GET',
      'access-control-request-headers': 'authorization, if-none-match',
    },
  });
  assert.equal(pre.statusCode, 204);
  assert.match(String(pre.headers['access-control-allow-headers']), /if-none-match/i);
});

test('a user-defined OPTIONS wildcard route without an access declaration still fails registration', (t) => {
  const { app } = build(t, [LISTED]);
  assert.throws(() => app.options('*', async () => ({ leaked: true })), /declares no access/);
});

test('security headers are present on preflight and on cross-origin replies', async (t) => {
  const { app } = build(t, [LISTED]);
  const pre = await app.inject(preflight(LISTED));
  const normal = await app.inject({ method: 'GET', url: '/auth/me', headers: { origin: LISTED } });
  for (const response of [pre, normal]) {
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['content-security-policy'], "default-src 'none'; frame-ancestors 'none'");
    assert.equal(response.headers['referrer-policy'], 'no-referrer');
    assert.equal(response.headers['strict-transport-security'], 'max-age=31536000');
    assert.equal(response.headers['cache-control'], 'no-store');
  }
});
