import assert from 'node:assert/strict';
import test from 'node:test';
import { MIGRATIONS_TABLE, runMigrations, silentMigrationLogger } from '../scripts/migrate.ts';
import { assertResetAllowed, resetDatabase } from '../scripts/reset.ts';
import { seedDatabase } from '../scripts/seed.ts';
import { createMigratedTestDatabase, createThrowawayDatabase } from './support/test-db.ts';

test('runMigrations applies SQL migrations and is idempotent on repeat runs', async (t) => {
  const { pool, databaseUrl } = await createThrowawayDatabase(t);

  const firstRun = await runMigrations(databaseUrl, { logger: silentMigrationLogger });
  assert.deepEqual(
    firstRun.map((migration) => migration.name),
    ['0001_init', '0002_accounts', '0003_session', '0004_university_schedule', '0005_groups'],
  );

  const secondRun = await runMigrations(databaseUrl, { logger: silentMigrationLogger });
  assert.deepEqual(secondRun, []);

  const migrationRows = await pool.query<{ name: string }>(
    `SELECT name FROM public.${MIGRATIONS_TABLE} ORDER BY id`,
  );
  assert.deepEqual(migrationRows.rows, [
    { name: '0001_init' },
    { name: '0002_accounts' },
    { name: '0003_session' },
    { name: '0004_university_schedule' },
    { name: '0005_groups' },
  ]);

  const tableCheck = await pool.query<{ table_name: string | null }>(
    "SELECT to_regclass('public.app_meta') AS table_name",
  );
  assert.equal(tableCheck.rows[0]?.table_name, 'app_meta');
});

test('resetDatabase refuses to run when NODE_ENV is production', async () => {
  assert.throws(() => assertResetAllowed('production'), /NODE_ENV=production/);
  await assert.rejects(
    () =>
      resetDatabase('postgres://planner:secret@127.0.0.1:54330/planner_test', {
        nodeEnv: 'production',
        logger: silentMigrationLogger,
      }),
    /NODE_ENV=production/,
  );
});

test('resetDatabase drops and recreates the public schema and reapplies migrations', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);

  await pool.query('CREATE TABLE public.extra_temp_table (id int PRIMARY KEY)');
  await pool.query("INSERT INTO public.app_meta (key, value) VALUES ('stale_key', 'stale_value')");

  const applied = await resetDatabase(databaseUrl, {
    nodeEnv: 'test',
    logger: silentMigrationLogger,
  });
  assert.deepEqual(
    applied.map((migration) => migration.name),
    ['0001_init', '0002_accounts', '0003_session', '0004_university_schedule', '0005_groups'],
  );

  const extraTable = await pool.query<{ table_name: string | null }>(
    "SELECT to_regclass('public.extra_temp_table') AS table_name",
  );
  assert.equal(extraTable.rows[0]?.table_name, null);

  const metaRows = await pool.query('SELECT key, value FROM public.app_meta');
  assert.deepEqual(metaRows.rows, []);
});

test('seedDatabase fails when migrations have not been applied', async (t) => {
  const { pool } = await createThrowawayDatabase(t);

  await assert.rejects(() => seedDatabase(pool), /db:migrate/);
});

test('seedDatabase inserts initial rows idempotently', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);

  const first = await seedDatabase(pool);
  assert.equal(first.inserted, 1);

  const second = await seedDatabase(pool);
  assert.equal(second.inserted, 0);

  const rows = await pool.query<{ key: string; value: string }>(
    'SELECT key, value FROM public.app_meta ORDER BY key',
  );
  assert.deepEqual(rows.rows, [{ key: 'app_name', value: 'TheGoodPlanner' }]);
});

test('seedDatabase rolls back all writes when a statement fails mid-transaction', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);

  await assert.rejects(() =>
    seedDatabase(pool, [
      ['good_key', 'good_value'],
      ['bad_key', null as unknown as string],
    ]),
  );

  const rows = await pool.query('SELECT key FROM public.app_meta');
  assert.deepEqual(rows.rows, []);
});
