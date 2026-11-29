import { jwtVerify, SignJWT } from 'jose';
import type pg from 'pg';
import type { SessionStrategy } from './app.js';

export function createJwtSessions(pool: pg.Pool, secret: Uint8Array, ttlSeconds: number): SessionStrategy {
  return {
    async issue(userId) {
      const { rows } = await pool.query<{ role: string }>(
        'SELECT role FROM role_assignment WHERE user_id = $1 AND active',
        [userId],
      );
      const now = Math.floor(Date.now() / 1000);
      return new SignJWT({ roles: rows.map((r) => r.role) })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuedAt(now)
        .setExpirationTime(now + ttlSeconds)
        .sign(secret);
    },
    async authenticate(token) {
      try {
        const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
        if (typeof payload.sub !== 'string' || !Array.isArray(payload.roles)) return null;
        return { userId: payload.sub, roles: payload.roles as string[] };
      } catch {
        return null;
      }
    },
    async revoke() {
      // stateless: a JWT cannot be revoked without a denylist (which needs a DB read)
    },
  };
}
