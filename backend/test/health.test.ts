import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../src/app.ts';
import { createPool } from '../src/db.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createMigratedTestDatabase, createThrowawayDatabase } from './support/test-db.ts';

test('GET /health returns 200 and reports database ok against PostgreSQL', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildApp({ db: pool, ...stubAccountDeps() });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok', database: 'ok' });
});

test('GET /health answers over HTTP when listening on an ephemeral port', async (t) => {
  const { pool } = await createThrowawayDatabase(t);
  const app = buildApp({ db: pool, ...stubAccountDeps() });
  t.after(() => app.close());

  const address = await app.listen({ port: 0, host: '127.0.0.1' });
  const response = await fetch(`${address}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok', database: 'ok' });
});

test('GET /health returns 503 when the PostgreSQL pool is closed', async (t) => {
  const { databaseUrl } = await createThrowawayDatabase(t);
  const closedPool = createPool(databaseUrl);
  await closedPool.end();

  const app = buildApp({ db: closedPool, ...stubAccountDeps() });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { status: 'error', database: 'unreachable' });
});
