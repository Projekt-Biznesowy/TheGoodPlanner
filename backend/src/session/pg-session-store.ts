import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import type { SessionStore } from './session-store.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_SLIDING_MS = 30 * DAY_MS;
export const SESSION_MAX_MS = 90 * DAY_MS;
export const SESSION_TOUCH_INTERVAL_MS = DAY_MS;

const hashToken = (token: string) => createHash('sha256').update(token).digest();

function expiry(createdAt: Date, usedAt: Date): Date {
  return new Date(Math.min(usedAt.getTime() + SESSION_SLIDING_MS, createdAt.getTime() + SESSION_MAX_MS));
}

export function createPgSessionStore(pool: Pool, options: { now?: () => Date } = {}): SessionStore {
  const now = options.now ?? (() => new Date());
  return {
    async issue(userId) {
      const token = randomBytes(32).toString('base64url');
      const at = now();
      await pool.query(
        `INSERT INTO session (token_hash, user_id, created_at, last_used_at, expires_at)
         VALUES ($1, $2, $3, $3, $4)`,
        [hashToken(token), userId, at, expiry(at, at)],
      );
      return token;
    },
    async resolve(token) {
      const at = now();
      const { rows } = await pool.query<{ id: string; user_id: string; created_at: Date; last_used_at: Date }>(
        `SELECT id, user_id, created_at, last_used_at FROM session
          WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > $2`,
        [hashToken(token), at],
      );
      const session = rows[0];
      if (!session) return undefined;
      if (at.getTime() - session.last_used_at.getTime() >= SESSION_TOUCH_INTERVAL_MS) {
        await pool.query('UPDATE session SET last_used_at = $2, expires_at = $3 WHERE id = $1', [
          session.id,
          at,
          expiry(session.created_at, at),
        ]);
      }
      return session.user_id;
    },
    async revoke(token) {
      await pool.query('UPDATE session SET revoked_at = $2 WHERE token_hash = $1 AND revoked_at IS NULL', [
        hashToken(token),
        now(),
      ]);
    },
    async revokeAll(userId) {
      await pool.query('UPDATE session SET revoked_at = $2 WHERE user_id = $1 AND revoked_at IS NULL', [
        userId,
        now(),
      ]);
    },
  };
}
