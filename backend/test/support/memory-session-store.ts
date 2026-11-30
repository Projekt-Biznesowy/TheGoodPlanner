import { randomBytes } from 'node:crypto';
import type { SessionStore } from '../../src/session/session-store.ts';

export function createMemorySessionStore(): SessionStore {
  const sessions = new Map<string, string>();
  return {
    async issue(userId) {
      const token = randomBytes(32).toString('base64url');
      sessions.set(token, userId);
      return token;
    },
    async resolve(token) {
      return sessions.get(token);
    },
    async revoke(token) {
      sessions.delete(token);
    },
    async revokeAll(userId) {
      for (const [token, owner] of sessions) if (owner === userId) sessions.delete(token);
    },
  };
}
