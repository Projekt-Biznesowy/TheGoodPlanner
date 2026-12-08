import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import test from 'node:test';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { effectiveRole } from '../src/accounts/effective-role.ts';
import { verifyPassword } from '../src/accounts/password.ts';
import { MIGRATIONS_TABLE, runMigrations, silentMigrationLogger } from '../scripts/migrate.ts';
import { assertResetAllowed, resetDatabase } from '../scripts/reset.ts';
import {
  assertSeedAllowed,
  BASELINE_DOMAIN_ROLES,
  DEMO_ACCOUNTS,
  seedDatabase,
} from '../scripts/seed.ts';
import { seedPlan } from '../scripts/seed-plan.ts';
import { createMigratedTestDatabase, createThrowawayDatabase } from './support/test-db.ts';

const DEMO_PASSWORD = 'demo-seed-password-1';
const SEED_SCRIPT = fileURLToPath(new URL('../scripts/seed.ts', import.meta.url));
const run = promisify(execFile);

function cliEnv(databaseUrl: string, extra: Record<string, string>) {
  return { ...process.env, DATABASE_URL: databaseUrl, ...extra };
}

test('runMigrations applies SQL migrations and is idempotent on repeat runs', async (t) => {
  const { pool, databaseUrl } = await createThrowawayDatabase(t);

  const firstRun = await runMigrations(databaseUrl, { logger: silentMigrationLogger });
  assert.deepEqual(
    firstRun.map((migration) => migration.name),
    ['0001_init', '0002_accounts', '0003_session', '0004_users_schema_completion', '0005_university_schedule', '0006_groups', '0007_email_verification_live_code', '0008_changes_notifications', '0009_semester_calendar', '0010_starosta_assignment_scope'],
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
    { name: '0004_users_schema_completion' },
    { name: '0005_university_schedule' },
    { name: '0006_groups' },
    { name: '0007_email_verification_live_code' },
    { name: '0008_changes_notifications' },
    { name: '0009_semester_calendar' },
    { name: '0010_starosta_assignment_scope' },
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
    ['0001_init', '0002_accounts', '0003_session', '0004_users_schema_completion', '0005_university_schedule', '0006_groups', '0007_email_verification_live_code', '0008_changes_notifications', '0009_semester_calendar', '0010_starosta_assignment_scope'],
  );

  const extraTable = await pool.query<{ table_name: string | null }>(
    "SELECT to_regclass('public.extra_temp_table') AS table_name",
  );
  assert.equal(extraTable.rows[0]?.table_name, null);

  const metaRows = await pool.query('SELECT key, value FROM public.app_meta');
  assert.deepEqual(metaRows.rows, []);
});

test('seedDatabase refuses to run when NODE_ENV is production', async (t) => {
  assert.throws(() => assertSeedAllowed('production'), /NODE_ENV=production/);
  assert.throws(() => assertSeedAllowed(' Production '), /NODE_ENV=production/);

  const { pool } = await createMigratedTestDatabase(t);
  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'production' }),
    (error: Error) => {
      assert.match(error.message, /NODE_ENV=production/);
      assert.equal(error.message.includes(DEMO_PASSWORD), false);
      return true;
    },
  );

  const users = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.app_user');
  assert.equal(users.rows[0]?.n, 0);
});

test('seedDatabase requires SEED_DEMO_PASSWORD within 10 to 256 characters without leaking it', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);

  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: undefined, nodeEnv: 'test' }),
    /SEED_DEMO_PASSWORD is required/,
  );
  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: '', nodeEnv: 'test' }),
    /SEED_DEMO_PASSWORD is required/,
  );

  const shortPassword = 'x'.repeat(9);
  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: shortPassword, nodeEnv: 'test' }),
    (error: Error) => {
      assert.match(error.message, /at least 10/);
      assert.equal(error.message.includes(shortPassword), false);
      return true;
    },
  );

  const longPassword = 'x'.repeat(257);
  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: longPassword, nodeEnv: 'test' }),
    (error: Error) => {
      assert.match(error.message, /at most 256/);
      assert.equal(error.message.includes(longPassword), false);
      return true;
    },
  );

  const users = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.app_user');
  assert.equal(users.rows[0]?.n, 0);

  const exactMin = await seedDatabase(pool, { demoPassword: 'x'.repeat(10), nodeEnv: 'test' });
  assert.equal(exactMin.usersInserted, 4);
});

test('seedDatabase fails when migrations have not been applied', async (t) => {
  const { pool } = await createThrowawayDatabase(t);

  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' }),
    /db:migrate/,
  );
});

test('resetDatabase plus seedDatabase creates all five accounts tables and four verified demo role accounts', async (t) => {
  const { pool, databaseUrl } = await createThrowawayDatabase(t);

  await resetDatabase(databaseUrl, {
    nodeEnv: 'test',
    logger: silentMigrationLogger,
  });

  const seeded = await seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' });
  assert.equal(seeded.metaInserted, 1);
  assert.equal(seeded.domainRolesInserted, 0);
  assert.equal(seeded.usersInserted, 4);
  assert.equal(seeded.demoGroupRowsInserted, 4);
  assert.equal(seeded.roleAssignmentsInserted, 2);
  assert.equal(seeded.inserted, 11);

  const tables = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('app_user', 'email_domain_role', 'email_verification', 'session', 'role_assignment')
     ORDER BY table_name`,
  );
  assert.deepEqual(
    tables.rows.map((row) => row.table_name),
    ['app_user', 'email_domain_role', 'email_verification', 'role_assignment', 'session'],
  );

  const metaRows = await pool.query<{ key: string; value: string }>(
    'SELECT key, value FROM public.app_meta ORDER BY key',
  );
  assert.deepEqual(metaRows.rows, [{ key: 'app_name', value: 'TheGoodPlanner' }]);

  const domainRows = await pool.query<{ domain: string; role: string }>(
    'SELECT domain, role FROM public.email_domain_role ORDER BY domain',
  );
  assert.deepEqual(
    domainRows.rows,
    [...BASELINE_DOMAIN_ROLES]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([domain, role]) => ({ domain, role })),
  );

  const users = await pool.query<{
    id: string;
    email: string;
    password_hash: string;
    base_role: string;
    email_verified_at: Date | null;
  }>('SELECT id, email, password_hash, base_role, email_verified_at FROM public.app_user ORDER BY email');
  assert.equal(users.rowCount, 4);

  for (const user of users.rows) {
    assert.notEqual(user.email_verified_at, null);
    assert.match(user.password_hash, /^\$argon2id\$/);
    assert.equal(user.password_hash.includes(DEMO_PASSWORD), false);
    assert.equal(await verifyPassword({ storedHash: user.password_hash, password: DEMO_PASSWORD }), true);
  }

  const assignments = await pool.query<{
    email: string;
    role: string;
    group_code: string | null;
    assigned_by: string | null;
    active: boolean;
  }>(
    `SELECT u.email, a.role, g.code AS group_code, a.assigned_by, a.active
     FROM public.role_assignment a
     JOIN public.app_user u ON u.id = a.user_id
     LEFT JOIN public.student_group g ON g.id = a.student_group_id
     ORDER BY a.role`,
  );
  assert.deepEqual(assignments.rows, [
    {
      email: 'admin.demo@pk.edu.pl',
      role: 'admin',
      group_code: null,
      assigned_by: null,
      active: true,
    },
    {
      email: 'starosta.demo@student.pk.edu.pl',
      role: 'starosta',
      group_code: 'GL1',
      assigned_by: null,
      active: true,
    },
  ]);

  const accountsRepo = createAccountsRepo(pool);
  for (const demo of DEMO_ACCOUNTS) {
    const account = await accountsRepo.findByEmail(demo.email);
    assert.ok(account);
    assert.equal(effectiveRole(account.baseRole, account.assignmentRoles), demo.role);
  }
});

test('seedDatabase and seedPlan share one GL1 dean group that the demo starosta is assigned to', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' });
  await seedPlan(pool);

  const groups = await pool.query<{ id: string }>(
    "SELECT id FROM public.student_group WHERE code = 'GL1' AND kind = 'DEAN'",
  );
  assert.equal(groups.rowCount, 1);
  const starosta = await pool.query<{ student_group_id: string }>(
    `SELECT a.student_group_id FROM public.role_assignment a
     JOIN public.app_user u ON u.id = a.user_id
     WHERE u.email = 'starosta.demo@student.pk.edu.pl' AND a.active`,
  );
  assert.deepEqual(starosta.rows, [{ student_group_id: groups.rows[0]!.id }]);
});

test('seedDatabase restores missing baseline email_domain_role rows idempotently', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await pool.query("DELETE FROM public.email_domain_role WHERE domain = 'doktorant.pk.edu.pl'");

  const seeded = await seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' });
  assert.equal(seeded.domainRolesInserted, 1);

  const domains = await pool.query<{ domain: string; role: string }>(
    'SELECT domain, role FROM public.email_domain_role ORDER BY domain',
  );
  assert.equal(domains.rowCount, 3);
});

test('seedDatabase is idempotent on repeat runs and keeps password hashes unchanged', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);

  const first = await seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' });
  assert.equal(first.usersInserted, 4);
  assert.equal(first.roleAssignmentsInserted, 2);
  assert.equal(first.metaInserted, 1);

  const usersBefore = await pool.query('SELECT * FROM public.app_user ORDER BY id');
  const assignmentsBefore = await pool.query('SELECT * FROM public.role_assignment ORDER BY id');

  const second = await seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' });
  assert.deepEqual(second, {
    inserted: 0,
    metaInserted: 0,
    domainRolesInserted: 0,
    usersInserted: 0,
    demoGroupRowsInserted: 0,
    roleAssignmentsInserted: 0,
  });

  const usersAfter = await pool.query('SELECT * FROM public.app_user ORDER BY id');
  const assignmentsAfter = await pool.query('SELECT * FROM public.role_assignment ORDER BY id');
  assert.deepEqual(usersAfter.rows, usersBefore.rows);
  assert.deepEqual(assignmentsAfter.rows, assignmentsBefore.rows);
});

test('seedDatabase rolls back all writes when a statement fails mid-transaction', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);

  await assert.rejects(() =>
    seedDatabase(pool, {
      demoPassword: DEMO_PASSWORD,
      nodeEnv: 'test',
      metaEntries: [
        ['good_key', 'good_value'],
        ['bad_key', null as unknown as string],
      ],
    }),
  );

  assert.deepEqual((await pool.query('SELECT key FROM public.app_meta')).rows, []);
  assert.deepEqual((await pool.query('SELECT id FROM public.app_user')).rows, []);
  assert.deepEqual((await pool.query('SELECT id FROM public.role_assignment')).rows, []);

  await pool.query('ALTER TABLE public.role_assignment ADD CONSTRAINT always_fails CHECK (false)');
  await assert.rejects(() =>
    seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' }),
  );

  assert.deepEqual((await pool.query('SELECT key FROM public.app_meta')).rows, []);
  assert.deepEqual((await pool.query('SELECT id FROM public.app_user')).rows, []);
  assert.deepEqual((await pool.query('SELECT id FROM public.role_assignment')).rows, []);
});

test('seedDatabase refuses an existing unverified demo account and rolls back all writes', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await pool.query(
    "INSERT INTO public.app_user (email, password_hash, base_role) VALUES ('student.demo@student.pk.edu.pl', 'existing-hash', 'student')",
  );

  await assert.rejects(
    () => seedDatabase(pool, { demoPassword: DEMO_PASSWORD, nodeEnv: 'test' }),
    /exists but is unverified/,
  );

  const users = await pool.query<{
    email: string;
    password_hash: string;
    email_verified_at: Date | null;
  }>('SELECT email, password_hash, email_verified_at FROM public.app_user');
  assert.deepEqual(users.rows, [
    {
      email: 'student.demo@student.pk.edu.pl',
      password_hash: 'existing-hash',
      email_verified_at: null,
    },
  ]);
  assert.deepEqual((await pool.query('SELECT key FROM public.app_meta')).rows, []);
  assert.deepEqual((await pool.query('SELECT id FROM public.role_assignment')).rows, []);
});

test('db:seed CLI reads SEED_DEMO_PASSWORD, is idempotent, and never prints the password', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);
  const env = cliEnv(databaseUrl, { SEED_DEMO_PASSWORD: DEMO_PASSWORD, NODE_ENV: 'test' });

  const first = await run(process.execPath, ['--import', 'tsx', SEED_SCRIPT], { env });
  const second = await run(process.execPath, ['--import', 'tsx', SEED_SCRIPT], { env });

  for (const out of [first.stdout, first.stderr, second.stdout, second.stderr]) {
    assert.equal(out.includes(DEMO_PASSWORD), false);
  }
  assert.match(first.stdout, /Seed complete/);
  assert.match(second.stdout, /nothing to insert/);

  const users = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.app_user');
  assert.equal(users.rows[0]?.n, 4);
});

test('db:seed CLI exits with code 1 on missing/short password or production without leaking the password', async (t) => {
  const { pool, databaseUrl } = await createMigratedTestDatabase(t);

  for (const [extra, expectedError] of [
    [{ SEED_DEMO_PASSWORD: '', NODE_ENV: 'test' }, /SEED_DEMO_PASSWORD is required/],
    [{ SEED_DEMO_PASSWORD: 'too-short', NODE_ENV: 'test' }, /at least 10/],
    [{ SEED_DEMO_PASSWORD: DEMO_PASSWORD, NODE_ENV: 'production' }, /NODE_ENV=production/],
  ] as const) {
    await assert.rejects(
      run(process.execPath, ['--import', 'tsx', SEED_SCRIPT], { env: cliEnv(databaseUrl, extra) }),
      (error: { code?: number; stdout: string; stderr: string }) => {
        assert.equal(error.code, 1);
        assert.equal(`${error.stdout}${error.stderr}`.includes('too-short'), false);
        assert.equal(`${error.stdout}${error.stderr}`.includes(DEMO_PASSWORD), false);
        assert.match(error.stderr, expectedError);
        return true;
      },
    );
  }

  const users = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.app_user');
  assert.equal(users.rows[0]?.n, 0);
});
