import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';
import type { EffectiveRole } from '../src/accounts/effective-role.ts';
import type { BaseRole } from '../src/accounts/email-domains.ts';
import { hashPassword } from '../src/accounts/password.ts';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { loadLocalEnv } from '../src/env.ts';
import { MIGRATIONS_TABLE } from './migrate.ts';

export const MIN_DEMO_PASSWORD_LENGTH = 10;
export const MAX_DEMO_PASSWORD_LENGTH = 256;

export interface DemoAccountSeed {
  email: string;
  baseRole: BaseRole;
  role: EffectiveRole;
  assignmentRole: 'starosta' | 'admin' | null;
  assignmentScope: string | null;
}

export interface SeedDatabaseOptions {
  demoPassword?: string;
  nodeEnv?: string;
  metaEntries?: ReadonlyArray<readonly [string, string]>;
}

export interface SeedResult {
  inserted: number;
  metaInserted: number;
  domainRolesInserted: number;
  usersInserted: number;
  roleAssignmentsInserted: number;
}

export const DEFAULT_META_ENTRIES: ReadonlyArray<readonly [string, string]> = [
  ['app_name', 'TheGoodPlanner'],
];

export const BASELINE_DOMAIN_ROLES: ReadonlyArray<readonly [string, BaseRole]> = [
  ['student.pk.edu.pl', 'student'],
  ['doktorant.pk.edu.pl', 'student'],
  ['pk.edu.pl', 'lecturer'],
];

export const DEMO_ACCOUNTS: readonly DemoAccountSeed[] = [
  {
    email: 'student.demo@student.pk.edu.pl',
    baseRole: 'student',
    role: 'student',
    assignmentRole: null,
    assignmentScope: null,
  },
  {
    email: 'starosta.demo@student.pk.edu.pl',
    baseRole: 'student',
    role: 'starosta',
    assignmentRole: 'starosta',
    assignmentScope: 'demo-group',
  },
  {
    email: 'lecturer.demo@pk.edu.pl',
    baseRole: 'lecturer',
    role: 'lecturer',
    assignmentRole: null,
    assignmentScope: null,
  },
  {
    email: 'admin.demo@pk.edu.pl',
    baseRole: 'lecturer',
    role: 'admin',
    assignmentRole: 'admin',
    assignmentScope: null,
  },
];

export function assertSeedAllowed(nodeEnv: string | undefined = process.env.NODE_ENV): void {
  if (nodeEnv?.trim().toLowerCase() === 'production') {
    throw new Error('Refusing to seed demo database when NODE_ENV=production');
  }
}

function validateDemoPassword(password: string | undefined): string {
  if (!password) {
    throw new Error('SEED_DEMO_PASSWORD is required');
  }
  if (password.length < MIN_DEMO_PASSWORD_LENGTH) {
    throw new Error(`SEED_DEMO_PASSWORD must be at least ${MIN_DEMO_PASSWORD_LENGTH} characters`);
  }
  if (password.length > MAX_DEMO_PASSWORD_LENGTH) {
    throw new Error(`SEED_DEMO_PASSWORD must be at most ${MAX_DEMO_PASSWORD_LENGTH} characters`);
  }
  return password;
}

async function assertMigrationsExist(client: PoolClient): Promise<void> {
  const tableCheck = await client.query<{ table_name: string | null }>(
    'SELECT to_regclass($1) AS table_name',
    [`public.${MIGRATIONS_TABLE}`],
  );
  if (!tableCheck.rows[0]?.table_name) {
    throw new Error(
      `Migrations table public.${MIGRATIONS_TABLE} does not exist. Run npm run db:migrate first.`,
    );
  }

  const appliedCheck = await client.query(`SELECT 1 FROM public.${MIGRATIONS_TABLE} LIMIT 1`);
  if (appliedCheck.rowCount === 0) {
    throw new Error('No migrations have been applied yet. Run npm run db:migrate first.');
  }
}

export async function seedDatabase(
  pool: Pool,
  options: SeedDatabaseOptions = {},
): Promise<SeedResult> {
  const nodeEnv = 'nodeEnv' in options ? options.nodeEnv : process.env.NODE_ENV;
  assertSeedAllowed(nodeEnv);

  const rawPassword = 'demoPassword' in options ? options.demoPassword : process.env.SEED_DEMO_PASSWORD;
  const demoPassword = validateDemoPassword(rawPassword);
  const metaEntries = options.metaEntries ?? DEFAULT_META_ENTRIES;

  const client = await pool.connect();
  try {
    await assertMigrationsExist(client);

    await client.query('BEGIN');
    let metaInserted = 0;
    for (const [key, value] of metaEntries) {
      const result = await client.query(
        `INSERT INTO public.app_meta (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO NOTHING`,
        [key, value],
      );
      metaInserted += result.rowCount ?? 0;
    }

    let domainRolesInserted = 0;
    for (const [domain, role] of BASELINE_DOMAIN_ROLES) {
      const result = await client.query(
        `INSERT INTO public.email_domain_role (domain, role)
         VALUES ($1, $2)
         ON CONFLICT (domain) DO NOTHING`,
        [domain, role],
      );
      domainRolesInserted += result.rowCount ?? 0;
    }

    const existingUsers = await client.query<{
      id: string;
      email: string;
      email_verified_at: Date | null;
    }>(
      'SELECT id, lower(email) AS email, email_verified_at FROM public.app_user WHERE lower(email) = ANY($1)',
      [DEMO_ACCOUNTS.map((account) => account.email)],
    );
    const existingByEmail = new Map(existingUsers.rows.map((row) => [row.email, row]));

    let usersInserted = 0;
    let roleAssignmentsInserted = 0;
    for (const account of DEMO_ACCOUNTS) {
      let userId: string;
      const existing = existingByEmail.get(account.email);
      if (existing) {
        if (!existing.email_verified_at) {
          throw new Error(`Demo account ${account.email} exists but is unverified`);
        }
        userId = existing.id;
      } else {
        const passwordHash = await hashPassword(demoPassword);
        const userInsert = await client.query<{ id: string }>(
          `INSERT INTO public.app_user (email, password_hash, base_role, email_verified_at)
           VALUES ($1, $2, $3, now())
           ON CONFLICT ((lower(email))) DO NOTHING
           RETURNING id`,
          [account.email, passwordHash, account.baseRole],
        );

        if (userInsert.rowCount === 1) {
          usersInserted += 1;
          userId = userInsert.rows[0]!.id;
        } else {
          const raced = await client.query<{ id: string; email_verified_at: Date | null }>(
            'SELECT id, email_verified_at FROM public.app_user WHERE lower(email) = $1',
            [account.email],
          );
          const row = raced.rows[0]!;
          if (!row.email_verified_at) {
            throw new Error(`Demo account ${account.email} exists but is unverified`);
          }
          userId = row.id;
        }
      }

      if (account.assignmentRole) {
        const roleInsert = await client.query(
          `INSERT INTO public.role_assignment (user_id, role, scope, assigned_by)
           VALUES ($1, $2, $3, NULL)
           ON CONFLICT (user_id, role, scope) WHERE active DO NOTHING`,
          [userId, account.assignmentRole, account.assignmentScope],
        );
        roleAssignmentsInserted += roleInsert.rowCount ?? 0;
      }
    }

    await client.query('COMMIT');
    const inserted = metaInserted + domainRolesInserted + usersInserted + roleAssignmentsInserted;
    return {
      inserted,
      metaInserted,
      domainRolesInserted,
      usersInserted,
      roleAssignmentsInserted,
    };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // preserve original failure
    }
    throw error;
  } finally {
    client.release();
  }
}

function isExecutedDirectly(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isExecutedDirectly()) {
  loadLocalEnv();
  try {
    assertSeedAllowed();
    const config = loadConfig();
    const pool = createPool(config.databaseUrl);
    try {
      const result = await seedDatabase(pool);
      console.log(
        result.inserted > 0
          ? `Seed complete (${result.inserted} row(s) inserted: ${result.usersInserted} user(s), ${result.roleAssignmentsInserted} role assignment(s), ${result.domainRolesInserted} domain role(s), ${result.metaInserted} meta row(s)).`
          : 'Seed complete (nothing to insert).',
      );
    } finally {
      await pool.end();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error';
    console.error(`db:seed failed: ${message}`);
    process.exit(1);
  }
}
