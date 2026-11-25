import { createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';
import type { SessionStrategy } from './app.js';

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createServerSessions(pool: pg.Pool, ttlSeconds: number): SessionStrategy {
  return {
    async issue(userId) {
      const token = randomBytes(32).toString('base64url');
      await pool.query(
        `INSERT INTO session (user_id, token_hash, expires_at)
         VALUES ($1, $2, now() + make_interval(secs => $3))`,
        [userId, hashToken(token), ttlSeconds],
      );
      return token;
    },
    async authenticate(token) {
      const { rows } = await pool.query<{ user_id: string; roles: string[] }>(
        `SELECT s.user_id,
                COALESCE(array_agg(r.role) FILTER (WHERE r.role IS NOT NULL), '{}') AS roles
         FROM session s
         LEFT JOIN role_assignment r ON r.user_id = s.user_id AND r.active
         WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()
         GROUP BY s.user_id`,
        [hashToken(token)],
      );
      return rows[0] ? { userId: rows[0].user_id, roles: rows[0].roles } : null;
    },
    async revoke(token) {
      await pool.query('UPDATE session SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [
        hashToken(token),
      ]);
    },
  };
}
