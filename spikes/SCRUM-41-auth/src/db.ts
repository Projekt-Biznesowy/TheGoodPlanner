import { readFile } from 'node:fs/promises';
import pg from 'pg';

const DEFAULT_URL = 'postgres://spike:spike-only-pw@localhost:54329/auth_spike';

export function createPool(): pg.Pool {
  return new pg.Pool({ connectionString: process.env.DATABASE_URL ?? DEFAULT_URL });
}

export async function applySchema(pool: pg.Pool): Promise<void> {
  const sql = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}
