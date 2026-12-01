import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { loadLocalEnv } from '../src/env.ts';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { parseEmail } from '../src/accounts/email-domains.ts';
import { hashPassword } from '../src/accounts/password.ts';

export const MIN_ADMIN_PASSWORD_LENGTH = 10;
export const MAX_ADMIN_PASSWORD_LENGTH = 256;

export interface SeedAdminInput {
  email: string | undefined;
  password: string | undefined;
}

export interface SeedAdminResult {
  id: string;
  created: boolean;
  assignedNow: boolean;
}

export async function seedAdmin(pool: Pool, input: SeedAdminInput): Promise<SeedAdminResult> {
  if (!input.email) throw new Error('ADMIN_EMAIL is required');
  const parsed = parseEmail(input.email);
  if (!parsed) throw new Error('ADMIN_EMAIL must be an address in a PK domain');
  const password = input.password;
  if (!password) throw new Error('ADMIN_PASSWORD is required');
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters`);
  }
  if (password.length > MAX_ADMIN_PASSWORD_LENGTH) {
    throw new Error(`ADMIN_PASSWORD must be at most ${MAX_ADMIN_PASSWORD_LENGTH} characters`);
  }
  const baseRole = await createAccountsRepo(pool).findDomainRole(parsed.domain);
  if (!baseRole) throw new Error('ADMIN_EMAIL must be an address in a PK domain');
  const email = parsed.email;
  const passwordHash = await hashPassword(password);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO app_user (email, password_hash, base_role, email_verified_at) VALUES ($1, $2, $3, now())
       ON CONFLICT ((lower(email))) DO NOTHING RETURNING id`,
      [email, passwordHash, baseRole],
    );
    const created = inserted.rowCount === 1;
    let id: string;
    if (created) {
      id = inserted.rows[0]!.id;
    } else {
      const existing = await client.query<{ id: string; email_verified_at: Date | null }>(
        'SELECT id, email_verified_at FROM app_user WHERE lower(email) = $1',
        [email],
      );
      const row = existing.rows[0]!;
      if (!row.email_verified_at) {
        throw new Error('account exists but is unverified; remove it or verify it first');
      }
      id = row.id;
    }
    const assigned = await client.query(
      `INSERT INTO role_assignment (user_id, role, scope, assigned_by) VALUES ($1, 'admin', NULL, NULL)
       ON CONFLICT (user_id, role, scope) WHERE active DO NOTHING`,
      [id],
    );
    await client.query('COMMIT');
    return { id, created, assignedNow: assigned.rowCount === 1 };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // keep the original error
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
    const pool = createPool(loadConfig().databaseUrl);
    try {
      const result = await seedAdmin(pool, {
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      });
      console.log(
        result.created || result.assignedNow
          ? `admin ready (account ${result.created ? 'created' : 'existing, password unchanged'})`
          : 'nothing to change',
      );
    } finally {
      await pool.end();
    }
  } catch (error) {
    console.error(`seed:admin failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode = 1;
  }
}
