import type { Pool, PoolClient } from 'pg';
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  checkCode,
  generateCode,
  hashCode,
  type CodeCheckResult,
  type CodePurpose,
} from './verification-code.ts';

export type ContractPurpose = 'email-verify' | 'password-reset';

export interface VerificationRepo {
  issue(
    userId: string,
    purpose: ContractPurpose,
    db?: PoolClient,
  ): Promise<{ code: string; expiresAt: Date }>;
  attempt(
    userId: string,
    purpose: ContractPurpose,
    input: string,
    db?: PoolClient,
  ): Promise<CodeCheckResult>;
  lastIssuedAt(userId: string, purpose: ContractPurpose): Promise<Date | undefined>;
  invalidateLive(userId: string, purpose: ContractPurpose, db?: PoolClient): Promise<void>;
}

const TABLE_PURPOSE: Record<ContractPurpose, CodePurpose> = {
  'email-verify': 'email_verify',
  'password-reset': 'password_reset',
};

interface LiveRow {
  id: string;
  code_hash: Buffer;
  attempts: number;
  max_attempts: number;
  expires_at: Date;
}

export function createVerificationRepo(
  pool: Pool,
  options: { key: Buffer; now?: () => Date },
): VerificationRepo {
  const { key } = options;
  const now = options.now ?? (() => new Date());

  async function inTransaction<T>(
    db: PoolClient | undefined,
    work: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    if (db) return work(db);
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
    async issue(userId, contractPurpose, db) {
      const purpose = TABLE_PURPOSE[contractPurpose];
      const at = now();
      const code = generateCode();
      const expiresAt = new Date(at.getTime() + CODE_TTL_MS);
      await inTransaction(db, async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
          `${userId}:${purpose}`,
        ]);
        await client.query(
          'UPDATE email_verification SET used_at = $3 WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL',
          [userId, purpose, at],
        );
        await client.query(
          `INSERT INTO email_verification (user_id, purpose, code_hash, max_attempts, expires_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [userId, purpose, hashCode(code, purpose, userId, key), CODE_MAX_ATTEMPTS, expiresAt, at],
        );
      });
      return { code, expiresAt };
    },

    async attempt(userId, contractPurpose, input, db) {
      const purpose = TABLE_PURPOSE[contractPurpose];
      const at = now();
      return inTransaction(db, async (client) => {
        const { rows } = await client.query<LiveRow>(
          `SELECT id, code_hash, attempts, max_attempts, expires_at FROM email_verification
            WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL
            ORDER BY created_at DESC LIMIT 1
            FOR UPDATE`,
          [userId, purpose],
        );
        const row = rows[0];
        if (!row) return 'invalid-code';
        const result = checkCode(
          {
            userId,
            purpose,
            codeHash: row.code_hash,
            attempts: row.attempts,
            maxAttempts: row.max_attempts,
            expiresAt: row.expires_at,
            usedAt: null,
          },
          input,
          at,
          key,
        );
        if (result === 'ok') {
          await client.query('UPDATE email_verification SET used_at = $2 WHERE id = $1', [row.id, at]);
        } else if (result === 'invalid-code') {
          await client.query('UPDATE email_verification SET attempts = attempts + 1 WHERE id = $1', [
            row.id,
          ]);
        }
        return result;
      });
    },

    async invalidateLive(userId, contractPurpose, db) {
      const at = now();
      await inTransaction(db, async (client) => {
        await client.query(
          'UPDATE email_verification SET used_at = $3 WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL',
          [userId, TABLE_PURPOSE[contractPurpose], at],
        );
      });
    },

    async lastIssuedAt(userId, contractPurpose) {
      const { rows } = await pool.query<{ created_at: Date }>(
        `SELECT created_at FROM email_verification
          WHERE user_id = $1 AND purpose = $2
          ORDER BY created_at DESC LIMIT 1`,
        [userId, TABLE_PURPOSE[contractPurpose]],
      );
      return rows[0]?.created_at;
    },
  };
}
