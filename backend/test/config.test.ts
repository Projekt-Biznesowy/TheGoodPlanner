import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { buildApp } from '../src/app.ts';
import { loadConfig, loadTestDatabaseUrl } from '../src/config.ts';
import { checkDatabaseConnection } from '../src/db.ts';
import { loadLocalEnv } from '../src/env.ts';
import { stubAccountDeps } from './support/app-stubs.ts';

test('loadConfig uses DATABASE_URL and defaults PORT to 3000', () => {
  const config = loadConfig({
    DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner',
  });

  assert.deepEqual(config, {
    port: 3000,
    databaseUrl: 'postgres://planner:secret@127.0.0.1:54330/planner',
    corsOrigins: [],
  });
});

test('loadConfig accepts custom PORT and postgresql:// scheme', () => {
  const config = loadConfig({
    PORT: '4000',
    DATABASE_URL: 'postgresql://planner:secret@localhost:5432/planner',
  });

  assert.deepEqual(config, {
    port: 4000,
    databaseUrl: 'postgresql://planner:secret@localhost:5432/planner',
    corsOrigins: [],
  });
});

test('loadConfig falls back to PG* variables when DATABASE_URL is absent', () => {
  const config = loadConfig({
    PGHOST: '127.0.0.1',
    PGPORT: '54330',
    PGUSER: 'planner',
    PGPASSWORD: 'secret value',
    PGDATABASE: 'planner',
  });

  assert.equal(config.port, 3000);
  const parsed = new URL(config.databaseUrl);
  assert.equal(parsed.hostname, '127.0.0.1');
  assert.equal(parsed.port, '54330');
  assert.equal(parsed.username, 'planner');
  assert.equal(decodeURIComponent(parsed.password), 'secret value');
  assert.equal(parsed.pathname, '/planner');
});

test('loadConfig throws when neither DATABASE_URL nor PG* variables are set', () => {
  assert.throws(() => loadConfig({}), /DATABASE_URL/);
});

test('loadConfig throws when PG* fallback is incomplete', () => {
  assert.throws(
    () =>
      loadConfig({
        PGHOST: '127.0.0.1',
        PGPORT: '54330',
      }),
    /PGUSER, PGPASSWORD, PGDATABASE/,
  );
});

test('loadConfig throws on invalid DATABASE_URL or PORT', () => {
  assert.throws(() => loadConfig({ DATABASE_URL: 'http://localhost:5432/planner' }), /postgres/);
  assert.throws(() => loadConfig({ DATABASE_URL: 'postgres://localhost:5432' }), /database name/);
  assert.throws(() => loadConfig({ DATABASE_URL: 'not-a-url' }), /valid PostgreSQL/);
  assert.throws(
    () =>
      loadConfig({
        PORT: 'abc',
        DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner',
      }),
    /PORT/,
  );
  assert.throws(
    () =>
      loadConfig({
        PORT: '70000',
        DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner',
      }),
    /PORT/,
  );
});

test('loadTestDatabaseUrl returns TEST_DATABASE_URL when distinct from DATABASE_URL', () => {
  const url = loadTestDatabaseUrl({
    DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner',
    TEST_DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner_test',
  });

  assert.equal(url, 'postgres://planner:secret@127.0.0.1:54330/planner_test');
});

test('loadTestDatabaseUrl throws when TEST_DATABASE_URL is missing or invalid', () => {
  assert.throws(() => loadTestDatabaseUrl({}), /TEST_DATABASE_URL/);
  assert.throws(
    () => loadTestDatabaseUrl({ TEST_DATABASE_URL: 'mysql://localhost/test' }),
    /postgres/,
  );
});

test('loadTestDatabaseUrl refuses to match DATABASE_URL or PG* target', () => {
  assert.throws(
    () =>
      loadTestDatabaseUrl({
        DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner',
        TEST_DATABASE_URL: 'postgresql://other:pw@127.0.0.1:54330/planner',
      }),
    /different database/,
  );

  assert.throws(
    () =>
      loadTestDatabaseUrl({
        PGHOST: '127.0.0.1',
        PGPORT: '54330',
        PGUSER: 'planner',
        PGPASSWORD: 'secret',
        PGDATABASE: 'planner',
        TEST_DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner',
      }),
    /different database/,
  );
});

test('loadLocalEnv returns false when file does not exist and preserves existing env vars', () => {
  const missingPath = path.join(os.tmpdir(), `tgp-missing-${Date.now()}.env`);
  assert.equal(loadLocalEnv(missingPath), false);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tgp-env-'));
  const envPath = path.join(tmpDir, '.env');
  const existingKey = `TGP_TEST_EXISTING_${Date.now()}`;
  const loadedKey = `TGP_TEST_LOADED_${Date.now()}`;
  process.env[existingKey] = 'from-host';
  fs.writeFileSync(envPath, `${existingKey}=from-file\n${loadedKey}=from-file\n`, 'utf8');

  try {
    assert.equal(loadLocalEnv(envPath), true);
    assert.equal(process.env[existingKey], 'from-host');
    assert.equal(process.env[loadedKey], 'from-file');
  } finally {
    delete process.env[existingKey];
    delete process.env[loadedKey];
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('checkDatabaseConnection runs SELECT 1 and returns boolean availability', async () => {
  const queries: string[] = [];
  const ok = await checkDatabaseConnection({
    async query(sql: string) {
      queries.push(sql);
      return { rows: [] };
    },
  });
  assert.equal(ok, true);
  assert.deepEqual(queries, ['SELECT 1']);

  const unreachable = await checkDatabaseConnection({
    async query() {
      throw new Error('connection refused');
    },
  });
  assert.equal(unreachable, false);
});

test('GET /health returns 200 when database responds and 503 when unreachable', async (t) => {
  const healthyApp = buildApp({
    ...stubAccountDeps(),
    db: {
      async query() {
        return { rows: [{ '?column?': 1 }] };
      },
    },
  });
  t.after(() => healthyApp.close());

  const okRes = await healthyApp.inject({ method: 'GET', url: '/health' });
  assert.equal(okRes.statusCode, 200);
  assert.deepEqual(okRes.json(), { status: 'ok', database: 'ok' });

  const brokenApp = buildApp({
    ...stubAccountDeps(),
    db: {
      async query() {
        throw new Error('db down');
      },
    },
  });
  t.after(() => brokenApp.close());

  const errRes = await brokenApp.inject({ method: 'GET', url: '/health' });
  assert.equal(errRes.statusCode, 503);
  assert.deepEqual(errRes.json(), { status: 'error', database: 'unreachable' });
});

const DB = { DATABASE_URL: 'postgres://planner:secret@127.0.0.1:54330/planner' };

test('loadConfig parses comma-separated CORS_ORIGINS into exact origins', () => {
  const config = loadConfig({
    ...DB,
    CORS_ORIGINS: ' http://localhost:8081 , https://app.example.pl,http://localhost:8081',
  });
  assert.deepEqual(config.corsOrigins, ['http://localhost:8081', 'https://app.example.pl']);
});

test('loadConfig allows no origin when CORS_ORIGINS is empty or unset', () => {
  assert.deepEqual(loadConfig({ ...DB, CORS_ORIGINS: '' }).corsOrigins, []);
  assert.deepEqual(loadConfig({ ...DB, CORS_ORIGINS: ' , ' }).corsOrigins, []);
  assert.deepEqual(loadConfig(DB).corsOrigins, []);
});

test('loadConfig refuses a wildcard in CORS_ORIGINS', () => {
  assert.throws(() => loadConfig({ ...DB, CORS_ORIGINS: '*' }), /wildcard/);
  assert.throws(() => loadConfig({ ...DB, CORS_ORIGINS: 'https://*.example.pl' }), /wildcard/);
  assert.throws(() => loadConfig({ ...DB, CORS_ORIGINS: 'http://localhost:8081,*' }), /wildcard/);
});

test('loadConfig refuses CORS_ORIGINS entries that are not bare origins', () => {
  const bad = [
    'localhost:8081',
    'example.pl',
    'http://localhost:8081/',
    'http://localhost:8081/app',
    'ftp://example.pl',
    'http://localhost:8081?x=1',
    'null',
  ];
  for (const entry of bad) {
    assert.throws(() => loadConfig({ ...DB, CORS_ORIGINS: entry }), /CORS_ORIGINS/, entry);
  }
});

test('loadConfig names the normalized origin when an entry differs only in form', () => {
  assert.throws(
    () => loadConfig({ ...DB, CORS_ORIGINS: 'HTTP://LOCALHOST:8081' }),
    /did you mean http:\/\/localhost:8081\?/,
  );
  assert.throws(
    () => loadConfig({ ...DB, CORS_ORIGINS: 'http://localhost:80' }),
    /did you mean http:\/\/localhost\?/,
  );
});
