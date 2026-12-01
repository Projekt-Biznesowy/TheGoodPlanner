import type { Pool } from 'pg';
import { normalizeEmail, type BaseRole } from './email-domains.ts';

export type CreateAccountResult = { ok: true; id: string } | { ok: false; error: 'email-taken' };

export interface PrincipalRecord {
  id: string;
  email: string;
  baseRole: BaseRole;
  verifiedAt: Date | null;
  assignmentRoles: string[];
}

export interface AccountRecord extends PrincipalRecord {
  passwordHash: string;
}

export interface AccountsRepo {
  findByEmail(email: string): Promise<AccountRecord | undefined>;
  findPrincipalById(id: string): Promise<PrincipalRecord | undefined>;
  findDomainRole(domain: string): Promise<BaseRole | undefined>;
  createAccount(input: {
    email: string;
    passwordHash: string;
    baseRole: BaseRole;
  }): Promise<CreateAccountResult>;
}

const UNIQUE_VIOLATION = '23505';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AccountRow {
  id: string;
  email: string;
  password_hash: string;
  base_role: BaseRole;
  email_verified_at: Date | null;
  assignment_roles: string[];
}

const SELECT_ACCOUNT = `SELECT u.id, u.email, u.password_hash, u.base_role, u.email_verified_at,
                COALESCE(array_agg(a.role) FILTER (WHERE a.id IS NOT NULL), '{}') AS assignment_roles
           FROM app_user u
           LEFT JOIN role_assignment a ON a.user_id = u.id AND a.active`;

function toPrincipal(row: AccountRow): PrincipalRecord {
  return {
    id: row.id,
    email: row.email,
    baseRole: row.base_role,
    verifiedAt: row.email_verified_at,
    assignmentRoles: row.assignment_roles,
  };
}

export function createAccountsRepo(pool: Pool): AccountsRepo {
  return {
    async findByEmail(email) {
      const normalized = normalizeEmail(email);
      if (!normalized) return undefined;
      const { rows } = await pool.query<AccountRow>(
        `${SELECT_ACCOUNT}
          WHERE lower(u.email) = $1
          GROUP BY u.id`,
        [normalized],
      );
      const row = rows[0];
      if (!row) return undefined;
      return { ...toPrincipal(row), passwordHash: row.password_hash };
    },
    async findPrincipalById(id) {
      if (!UUID.test(id)) return undefined;
      const { rows } = await pool.query<AccountRow>(
        `${SELECT_ACCOUNT}
          WHERE u.id = $1
          GROUP BY u.id`,
        [id],
      );
      const row = rows[0];
      return row ? toPrincipal(row) : undefined;
    },
    async findDomainRole(domain) {
      const normalized = domain.trim().toLowerCase();
      if (!normalized) return undefined;
      const { rows } = await pool.query<{ role: BaseRole }>(
        'SELECT role FROM email_domain_role WHERE domain = $1',
        [normalized],
      );
      return rows[0]?.role;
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
