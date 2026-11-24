import type { Pool } from 'pg';
import type { BaseRole } from './email-domains.ts';

export type CreateAccountResult = { ok: true; id: string } | { ok: false; error: 'email-taken' };

export interface AccountsRepo {
  createAccount(input: {
    email: string;
    passwordHash: string;
    baseRole: BaseRole;
  }): Promise<CreateAccountResult>;
}

const UNIQUE_VIOLATION = '23505';

export function createAccountsRepo(pool: Pool): AccountsRepo {
  return {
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
