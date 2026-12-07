import pg from 'pg';

export interface Queryable {
  query(sql: string, values?: unknown[]): Promise<unknown>;
}

export const CONNECTION_TIMEOUT_MS = 5000;

export function createPool(databaseUrl: string): pg.Pool {
  return new pg.Pool({ connectionString: databaseUrl, connectionTimeoutMillis: CONNECTION_TIMEOUT_MS });
}

export async function checkDatabaseConnection(db: Queryable): Promise<boolean> {
  try {
    await db.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
