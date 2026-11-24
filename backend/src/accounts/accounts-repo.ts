import type { Pool } from 'pg';
import type { BaseRole } from './email-domains.ts';

export type CreateAccountResult = { ok: true; id: string } | { ok: false; error: 'email-taken' };

export interface AccountRecord {
  id: string;
  email: string;
  passwordHash: string;
  baseRole: BaseRole;
  verifiedAt: Date | null;
  assignmentRoles: string[];
}

export interface AccountsRepo {
  findByEmail(email: string): Promise<AccountRecord | undefined>;
  createAccount(input: {
    email: string;
    passwordHash: string;
    baseRole: BaseRole;
  }): Promise<CreateAccountResult>;
}

const UNIQUE_VIOLATION = '23505';

export function createAccountsRepo(pool: Pool): AccountsRepo {
  return {
    async findByEmail(email) {
      const { rows } = await pool.query<{
        id: string;
        email: string;
        password_hash: string;
        base_role: BaseRole;
        verified_at: Date | null;
        assignment_roles: string[];
      }>(
        `SELECT u.id, u.email, u.password_hash, u.base_role, u.verified_at,
                COALESCE(array_agg(a.role) FILTER (WHERE a.id IS NOT NULL), '{}') AS assignment_roles
           FROM app_user u
           LEFT JOIN role_assignment a ON a.user_id = u.id AND a.active
          WHERE lower(u.email) = $1
          GROUP BY u.id`,
        [email],
      );
      const row = rows[0];
      if (!row) return undefined;
      return {
        id: row.id,
        email: row.email,
        passwordHash: row.password_hash,
        baseRole: row.base_role,
        verifiedAt: row.verified_at,
        assignmentRoles: row.assignment_roles,
      };
    },
    async createAccount({ email, passwordHash, baseRole }) {
      try {
        const { rows } = await pool.query<{ id: string }>(
          'INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, $2, $3) RETURNING id',
          [email, passwordHash, baseRole],
        );
        return { ok: true, id: rows[0]!.id };
      } catch (error) {
        if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
          return { ok: false, error: 'email-taken' };
        }
        throw error;
      }
    },
  };
}
