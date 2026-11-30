export interface SessionStore {
  issue(userId: string): Promise<string>;
  resolve(token: string): Promise<string | undefined>;
  revoke(token: string): Promise<void>;
  revokeAll(userId: string): Promise<void>;
}
