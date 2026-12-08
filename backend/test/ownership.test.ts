import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FastifyRequest } from 'fastify';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createTestVerification } from './support/test-verification.ts';
import { buildApp, type AppDeps } from '../src/app.ts';
import type { Access } from '../src/auth/guard.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const FORBIDDEN = { error: 'forbidden' };
const ACTION = 'submit-change-notice';

interface Options {
  callerFacts?: AppDeps['callerFacts'];
  loader?: (request: FastifyRequest) => Promise<{ class: { lecturerId?: string } } | undefined>;
}

async function setup(t: Ctx, options: Options = {}) {
  const { pool } = await createMigratedTestDatabase(t);
  const sessionStore = createMemorySessionStore();
  const lecturerIds = new Map<string, string>();
  const classes = new Map<string, { lecturerId?: string }>([
    ['c1', { lecturerId: 'L1' }],
    ['c2', { lecturerId: 'L2' }],
    ['c3', {}],
  ]);
  const counts = { loader: 0, handler: 0 };
  const loader =
    options.loader ??
    (async (request: FastifyRequest) => {
      counts.loader += 1;
      const found = classes.get((request.params as { classId: string }).classId);
      return found ? { class: found } : undefined;
    });
  const callerFacts =
    'callerFacts' in options
      ? options.callerFacts
      : async (principal: { id: string }) => ({ lecturerId: lecturerIds.get(principal.id) });
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore,
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
    ...(callerFacts ? { callerFacts } : {}),
  });
  const access = { action: ACTION, resource: loader } as Access;
  app.get(
    '/test/classes/:classId',
    {
      config: { access },
      schema: {
        params: {
          type: 'object',
          required: ['classId'],
          properties: { classId: { type: 'string', pattern: '^c[0-9]+$' } },
        },
      },
    },
    async () => {
      counts.handler += 1;
      return { ok: true };
    },
  );
  await app.ready();
  t.after(() => app.close());

  async function tokenFor(
    email: string,
    role: 'student' | 'starosta' | 'lecturer' | 'admin',
    lecturerId?: string,
  ) {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
       VALUES ($1, 'not-a-real-hash', $2, now()) RETURNING id`,
      [email, role === 'lecturer' ? 'lecturer' : 'student'],
    );
    const id = rows[0]!.id;
    if (role === 'starosta' || role === 'admin') {
      await pool.query('INSERT INTO role_assignment (user_id, role) VALUES ($1, $2)', [id, role]);
    }
    if (lecturerId) lecturerIds.set(id, lecturerId);
    return (await sessionStore.issue(id, { passwordHash: 'not-a-real-hash' }))!;
  }
  const get = (url: string, token?: string) =>
    app.inject({ method: 'GET', url, ...(token ? { headers: { authorization: `Bearer ${token}` } } : {}) });
  return { app, pool, access, counts, tokenFor, get };
}

test('a lecturer gets 200 on their own class', async (t) => {
  const { get, tokenFor, counts } = await setup(t);
  const response = await get('/test/classes/c1', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 200);
  assert.equal(counts.handler, 1);
});

test('a lecturer gets 403 on another lecturer class without calling the handler', async (t) => {
  const { get, tokenFor, counts } = await setup(t);
  const response = await get('/test/classes/c2', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), FORBIDDEN);
  assert.equal(counts.handler, 0);
});

test('a class that does not exist gets the same 403 body as another lecturer class', async (t) => {
  const { get, tokenFor, counts } = await setup(t);
  const token = await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1');
  const foreign = await get('/test/classes/c2', token);
  const missing = await get('/test/classes/c99', token);
  assert.equal(missing.statusCode, 403);
  assert.equal(missing.body, foreign.body);
  assert.equal(counts.handler, 0);
});

test('a loader that throws a not-found error gets the same 403 body', async (t) => {
  const { get, tokenFor, counts } = await setup(t, {
    loader: async () => {
      throw Object.assign(new Error('no such class'), { statusCode: 404 });
    },
  });
  const response = await get('/test/classes/c1', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), FORBIDDEN);
  assert.equal(counts.handler, 0);
});

test('a loader that throws any other error answers 500 and does not call the handler', async (t) => {
  const { get, tokenFor, counts } = await setup(t, {
    loader: async () => {
      throw new Error('database down');
    },
  });
  const response = await get('/test/classes/c1', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
  assert.equal(counts.handler, 0);
});

test('the loader runs after schema validation and not for an invalid id', async (t) => {
  const { get, tokenFor, counts } = await setup(t);
  const response = await get('/test/classes/not-an-id', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 400);
  assert.equal(counts.loader, 0);
  assert.equal(counts.handler, 0);
});

test('the loader is not called for a role whose cell is deny', async (t) => {
  const { get, tokenFor, counts } = await setup(t);
  for (const role of ['student', 'starosta', 'admin'] as const) {
    const response = await get('/test/classes/c1', await tokenFor(`${role}@pk.edu.pl`, role));
    assert.equal(response.statusCode, 403, role);
    assert.deepEqual(response.json(), FORBIDDEN);
  }
  assert.equal(counts.loader, 0);
  assert.equal(counts.handler, 0);
});

test('the loader is not called without a token', async (t) => {
  const { get, counts } = await setup(t);
  const response = await get('/test/classes/c1');
  assert.equal(response.statusCode, 401);
  assert.equal(counts.loader, 0);
  assert.equal(counts.handler, 0);
});

async function unstarted(t: Ctx) {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({ mailer: createMemoryMailer(), db: pool, sessionStore: createMemorySessionStore(), accounts: createAccountsRepo(pool), verification: createTestVerification(pool) });
  t.after(() => app.close());
  return app;
}

test('a route with an allow-if-owner action and no loader fails at registration', async (t) => {
  const app = await unstarted(t);
  assert.throws(
    () => app.get('/test/no-loader', { config: { access: { action: ACTION } as Access } }, async () => ({})),
    /needs a resource loader/,
  );
});

test('a route whose loader is not a function fails at registration', async (t) => {
  const app = await unstarted(t);
  const access = { action: ACTION, resource: 'x' } as unknown as Access;
  assert.throws(() => app.get('/test/bad-loader', { config: { access } }, async () => ({})), /declares no access/);
});

test('an inherited action does not make an access declaration valid', async (t) => {
  const app = await unstarted(t);
  const inherited = Object.create({ action: ACTION, resource: async () => ({}) }) as Access;
  assert.throws(
    () => app.get('/test/inherited', { config: { access: inherited } }, async () => ({})),
    /declares no access/,
  );
});

test('a lecturer without a lecturer id gets 403 on a class with no lecturer', async (t) => {
  const { get, tokenFor, counts } = await setup(t, { callerFacts: undefined });
  const token = await tokenFor('l1@pk.edu.pl', 'lecturer');
  const orphan = await get('/test/classes/c3', token);
  assert.equal(orphan.statusCode, 403);
  const owned = await get('/test/classes/c1', token);
  assert.equal(owned.statusCode, 403);
  assert.equal(counts.handler, 0);
});

test('caller facts that return userId and role cannot change the decision', async (t) => {
  const { get, tokenFor, counts } = await setup(t, {
    callerFacts: async () =>
      ({ userId: 'someone-else', role: 'admin', lecturerId: 'L1' }) as Awaited<
        ReturnType<NonNullable<AppDeps['callerFacts']>>
      >,
  });
  const student = await get('/test/classes/c1', await tokenFor('s@pk.edu.pl', 'student'));
  assert.equal(student.statusCode, 403);
  const owner = await get('/test/classes/c1', await tokenFor('l1@pk.edu.pl', 'lecturer'));
  assert.equal(owner.statusCode, 200);
  assert.equal(counts.handler, 1);
});

test('an ownership route in an encapsulated plugin gets 403 for a non-owner and 200 for the owner', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const sessionStore = createMemorySessionStore();
  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore,
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
    callerFacts: async () => ({ lecturerId: 'L1' }),
  });
  const access = {
    action: ACTION,
    resource: async (request: FastifyRequest) => ({
      class: { lecturerId: (request.params as { classId: string }).classId === 'c1' ? 'L1' : 'L2' },
    }),
  } as Access;
  await app.register(async (child) => {
    child.get('/nested/classes/:classId', { config: { access } }, async () => ({ ok: true }));
  });
  await app.ready();
  t.after(() => app.close());
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
     VALUES ('n@pk.edu.pl', 'not-a-real-hash', 'lecturer', now()) RETURNING id`,
  );
  const headers = { authorization: `Bearer ${(await sessionStore.issue(rows[0]!.id, { passwordHash: 'not-a-real-hash' }))!}` };
  const own = await app.inject({ method: 'GET', url: '/nested/classes/c1', headers });
  const foreign = await app.inject({ method: 'GET', url: '/nested/classes/c2', headers });
  assert.equal(own.statusCode, 200);
  assert.equal(foreign.statusCode, 403);
  assert.deepEqual(foreign.json(), FORBIDDEN);
});

test('a HEAD request on an ownership GET route gets 403 for a non-owner', async (t) => {
  const { app, tokenFor, counts } = await setup(t);
  const token = await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1');
  const response = await app.inject({
    method: 'HEAD',
    url: '/test/classes/c2',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.statusCode, 403);
  assert.equal(counts.handler, 0);
});

test('a loader that throws a 410 error gets the same 403 body as not found', async (t) => {
  const { get, tokenFor, counts } = await setup(t, {
    loader: async () => {
      throw Object.assign(new Error('class c1 was deleted'), { statusCode: 410 });
    },
  });
  const response = await get('/test/classes/c1', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 403);
  assert.deepEqual(response.json(), FORBIDDEN);
  assert.equal(counts.handler, 0);
});

test('a loader that throws a 500-status error answers 500', async (t) => {
  const { get, tokenFor, counts } = await setup(t, {
    loader: async () => {
      throw Object.assign(new Error('broken'), { statusCode: 500 });
    },
  });
  const response = await get('/test/classes/c1', await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1'));
  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.json(), { error: 'internal' });
  assert.equal(counts.handler, 0);
});

test('an inherited resource loader does not satisfy an allow-if-owner action', async (t) => {
  const app = await unstarted(t);
  const access = Object.assign(Object.create({ resource: async () => ({}) }), { action: ACTION }) as Access;
  assert.throws(
    () => app.get('/test/inherited-resource', { config: { access } }, async () => ({})),
    /needs a resource loader/,
  );
});

test('mutating the declared access object after startup does not change the outcome', async (t) => {
  const { get, tokenFor, access, counts } = await setup(t);
  const owner = await tokenFor('l1@pk.edu.pl', 'lecturer', 'L1');
  const student = await tokenFor('s@pk.edu.pl', 'student');
  const mutable = access as unknown as { action: string; resource: unknown };
  mutable.action = 'import-plan';
  mutable.resource = async () => ({ class: { lecturerId: 'L2' } });
  assert.equal((await get('/test/classes/c1', owner)).statusCode, 200);
  assert.equal((await get('/test/classes/c2', owner)).statusCode, 403);
  assert.equal((await get('/test/classes/c1', student)).statusCode, 403);
  assert.equal(counts.handler, 1);
});
