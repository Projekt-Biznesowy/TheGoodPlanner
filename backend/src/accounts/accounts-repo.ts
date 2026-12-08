import type { Pool, PoolClient } from 'pg';
import { normalizeEmail, type BaseRole } from './email-domains.ts';
import type { CodeCheckResult } from './verification-code.ts';

export type CreateAccountResult = { ok: true; id: string } | { ok: false; error: 'email-taken' };

export interface PrincipalRecord {
  id: string;
  email: string;
  baseRole: BaseRole;
  verifiedAt: Date | null;
  assignmentRoles: string[];
}

export type PendingAccountInput = { email: string; passwordHash: string; baseRole: BaseRole };

export interface AccountRecord extends PrincipalRecord {
  passwordHash: string;
}

export interface AccountsRepo {
  findByEmail(email: string): Promise<AccountRecord | undefined>;
  findByPkEmail(email: { email: string; domain: string }): Promise<AccountRecord | undefined>;
  findPrincipalById(id: string): Promise<PrincipalRecord | undefined>;
  findDomainRole(domain: string): Promise<BaseRole | undefined>;
  inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T>;
  registerPending(
    input: PendingAccountInput,
    afterWrite: (id: string, client: PoolClient) => Promise<void>,
  ): Promise<CreateAccountResult>;
  verifyPendingEmail(
    userId: string,
    passwordHash: string,
    check: (client: PoolClient) => Promise<CodeCheckResult>,
  ): Promise<CodeCheckResult>;
  resetPassword(
    userId: string,
    passwordHash: string,
    check: (client: PoolClient) => Promise<CodeCheckResult>,
    afterUpdate: (client: PoolClient) => Promise<void>,
  ): Promise<CodeCheckResult>;
}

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
  async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    let broken: Error | undefined;
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch((rollbackError) => {
        broken = rollbackError as Error;
      });
      throw error;
    } finally {
      client.release(broken);
    }
  }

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
    async findByPkEmail({ email, domain }) {
      const { rows } = await pool.query<AccountRow>(
        `${SELECT_ACCOUNT}
          WHERE lower(u.email) = $1
            AND EXISTS (SELECT 1 FROM email_domain_role d WHERE d.domain = $2)
          GROUP BY u.id`,
        [email, domain],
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
    inTransaction,
    async registerPending({ email, passwordHash, baseRole }, afterWrite) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('BEGIN');
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, $2, $3)
           ON CONFLICT ((lower(email))) DO NOTHING
           RETURNING id`,
          [email, passwordHash, baseRole],
        );
        const id = rows[0]?.id;
        if (!id) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'email-taken' };
        }
        await afterWrite(id, client);
        await client.query('COMMIT');
        return { ok: true, id };
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError) => {
          broken = rollbackError as Error;
        });
        throw error;
      } finally {
        client.release(broken);
      }
    },
    async resetPassword(userId, passwordHash, check, afterUpdate) {
      return inTransaction(async (client) => {
        const result = await check(client);
        if (result !== 'ok') return result;
        const { rowCount } = await client.query(
          'UPDATE app_user SET password_hash = $2, email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1',
          [userId, passwordHash],
        );
        if (rowCount !== 1) throw new Error('account vanished during password reset');
        await afterUpdate(client);
        return result;
      });
    },
    async verifyPendingEmail(userId, passwordHash, check) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('BEGIN');
        const result = await check(client);
        if (result === 'ok') {
          const { rowCount } = await client.query(
            'UPDATE app_user SET email_verified_at = now() WHERE id = $1 AND email_verified_at IS NULL AND password_hash = $2',
            [userId, passwordHash],
          );
          if (rowCount !== 1) {
            await client.query('ROLLBACK');
            return 'invalid-code';
          }
        }
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK').catch((rollbackError) => {
          broken = rollbackError as Error;
        });
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}
