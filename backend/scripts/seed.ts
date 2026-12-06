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
  assignmentGroupCode: string | null;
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
  demoGroupRowsInserted: number;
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

export const DEMO_DEAN_GROUP_CODE = 'GL1';

export const DEMO_ACCOUNTS: readonly DemoAccountSeed[] = [
  {
    email: 'student.demo@student.pk.edu.pl',
    baseRole: 'student',
    role: 'student',
    assignmentRole: null,
    assignmentGroupCode: null,
  },
  {
    email: 'starosta.demo@student.pk.edu.pl',
    baseRole: 'student',
    role: 'starosta',
    assignmentRole: 'starosta',
    assignmentGroupCode: DEMO_DEAN_GROUP_CODE,
  },
  {
    email: 'lecturer.demo@pk.edu.pl',
    baseRole: 'lecturer',
    role: 'lecturer',
    assignmentRole: null,
    assignmentGroupCode: null,
  },
  {
    email: 'admin.demo@pk.edu.pl',
    baseRole: 'lecturer',
    role: 'admin',
    assignmentRole: 'admin',
    assignmentGroupCode: null,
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

async function ensureDemoDeanGroup(
  client: PoolClient,
  code: string,
): Promise<{ groupId: string; rowsInserted: number }> {
  let rowsInserted = 0;
  const faculty = await client.query(
    `INSERT INTO public.faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki')
     ON CONFLICT (code) DO NOTHING`,
  );
  rowsInserted += faculty.rowCount ?? 0;
  const field = await client.query(
    `INSERT INTO public.field_of_study (faculty_id, name, degree, study_mode)
     SELECT id, 'Informatyka', 'FIRST', 'FULL_TIME' FROM public.faculty WHERE code = 'WIiM'
     ON CONFLICT (faculty_id, name, degree, study_mode) DO NOTHING`,
  );
  rowsInserted += field.rowCount ?? 0;
  const cohort = await client.query(
    `INSERT INTO public.cohort (field_of_study_id, academic_year, semester, specialization)
     SELECT f.id, '2026/2027', 3, NULL
     FROM public.field_of_study f JOIN public.faculty fa ON fa.id = f.faculty_id
     WHERE fa.code = 'WIiM' AND f.name = 'Informatyka' AND f.degree = 'FIRST' AND f.study_mode = 'FULL_TIME'
     ON CONFLICT (field_of_study_id, academic_year, semester, specialization) DO NOTHING`,
  );
  rowsInserted += cohort.rowCount ?? 0;
  const cohortIdQuery = `SELECT c.id FROM public.cohort c
     JOIN public.field_of_study f ON f.id = c.field_of_study_id
     JOIN public.faculty fa ON fa.id = f.faculty_id
     WHERE fa.code = 'WIiM' AND f.name = 'Informatyka' AND f.degree = 'FIRST' AND f.study_mode = 'FULL_TIME'
       AND c.academic_year = '2026/2027' AND c.semester = 3 AND c.specialization IS NULL`;
  const group = await client.query(
    `INSERT INTO public.student_group (cohort_id, code, kind)
     SELECT id, $1, 'DEAN' FROM (${cohortIdQuery}) c
     ON CONFLICT (cohort_id, code) DO NOTHING`,
    [code],
  );
  rowsInserted += group.rowCount ?? 0;
  const found = await client.query<{ id: string }>(
    `SELECT g.id FROM public.student_group g
     WHERE g.code = $1 AND g.kind = 'DEAN' AND g.cohort_id = (${cohortIdQuery})`,
    [code],
  );
  const groupId = found.rows[0]?.id;
  if (!groupId) {
    throw new Error(`Demo group ${code} exists in the demo cohort but is not a dean group`);
  }
  return { groupId, rowsInserted };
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
    let demoGroupRowsInserted = 0;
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

      if (account.assignmentRole === 'admin') {
        const roleInsert = await client.query(
          `INSERT INTO public.role_assignment (user_id, role, assigned_by)
           VALUES ($1, 'admin', NULL)
           ON CONFLICT (user_id) WHERE active AND role = 'admin' DO NOTHING`,
          [userId],
        );
        roleAssignmentsInserted += roleInsert.rowCount ?? 0;
      } else if (account.assignmentRole === 'starosta' && account.assignmentGroupCode) {
        const demoGroup = await ensureDemoDeanGroup(client, account.assignmentGroupCode);
        demoGroupRowsInserted += demoGroup.rowsInserted;
        const roleInsert = await client.query(
          `INSERT INTO public.role_assignment (user_id, role, student_group_id, assigned_by)
           VALUES ($1, 'starosta', $2, NULL)
           ON CONFLICT (user_id) WHERE active AND role = 'starosta' DO NOTHING`,
          [userId, demoGroup.groupId],
        );
        roleAssignmentsInserted += roleInsert.rowCount ?? 0;
      }
    }

    await client.query('COMMIT');
    const inserted =
      metaInserted + domainRolesInserted + usersInserted + demoGroupRowsInserted + roleAssignmentsInserted;
    return {
      inserted,
      metaInserted,
      domainRolesInserted,
      usersInserted,
      demoGroupRowsInserted,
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
          ? `Seed complete (${result.inserted} row(s) inserted: ${result.usersInserted} user(s), ${result.roleAssignmentsInserted} role assignment(s), ${result.demoGroupRowsInserted} demo group row(s), ${result.domainRolesInserted} domain role(s), ${result.metaInserted} meta row(s)).`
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
