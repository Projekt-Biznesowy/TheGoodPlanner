import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';
import type { AccountsRepo } from '../src/accounts/accounts-repo.ts';

const stubAccounts: AccountsRepo = {
  findPrincipalById: async () => {
    throw new Error('not used');
  },
  findByEmail: async () => {
    throw new Error('not used');
  },
  createAccount: async () => {
    throw new Error('not used');
  },
};

const fullEnv = {
  PGHOST: 'localhost',
  PGPORT: '54330',
  PGUSER: 'u',
  PGPASSWORD: 'p',
  PGDATABASE: 'd',
};

test('GET /health answers 200 with status ok', async (t) => {
  const app = buildApp({ sessionStore: createMemorySessionStore(), accounts: stubAccounts });
  t.after(() => app.close());
  const response = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: 'ok' });
});

test('buildApp does not open a port', async (t) => {
  const app = buildApp({ sessionStore: createMemorySessionStore(), accounts: stubAccounts });
  t.after(() => app.close());
  assert.equal(app.server.listening, false);
});

test('loadConfig reads connection settings from the environment', () => {
  const config = loadConfig(fullEnv);
  assert.equal(config.port, 3000);
  assert.deepEqual(config.db, {
    host: 'localhost',
    port: 54330,
    user: 'u',
    password: 'p',
    database: 'd',
  });
});

test('loadConfig fails and names every missing variable', () => {
  assert.throws(
    () => loadConfig({ PGHOST: 'localhost' }),
    /PGPORT, PGUSER, PGPASSWORD, PGDATABASE/,
  );
});

test('loadConfig fails when the port is not a number', () => {
  assert.throws(() => loadConfig({ ...fullEnv, PGPORT: 'abc' }), /PGPORT/);
});

test('loadConfig reads PORT when it is set', () => {
  assert.equal(loadConfig({ ...fullEnv, PORT: '8080' }).port, 8080);
});

test('loadConfig fails when PORT is not a valid port number', () => {
  assert.throws(() => loadConfig({ ...fullEnv, PORT: '70000' }), /PORT/);
});
