import type { PoolClient } from 'pg';

export type SessionDb = Pick<PoolClient, 'query'>;

export interface SessionStore {
  issue(userId: string, credential: { passwordHash: string }): Promise<string | undefined>;
  resolve(token: string): Promise<string | undefined>;
  revoke(token: string): Promise<void>;
  revokeAll(userId: string, db?: SessionDb): Promise<void>;
}
