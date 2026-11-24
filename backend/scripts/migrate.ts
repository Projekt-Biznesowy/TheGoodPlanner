import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';

export const defaultMigrationsDir = fileURLToPath(new URL('../migrations/', import.meta.url));

const LOCK_KEY = 42042;

export async function runMigrations(pool: Pool, dir: string = defaultMigrationsDir): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    for (const name of files) {
      const done = await client.query('SELECT 1 FROM schema_migration WHERE name = $1', [name]);
      if (done.rowCount !== 0) continue;
      const sql = await readFile(`${dir}/${name}`, 'utf8');
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO schema_migration (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
        applied.push(name);
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // keep the original error
        }
        throw error;
      }
    }
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
    } finally {
      client.release();
    }
  }
  return applied;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = createPool(loadConfig().db);
  try {
    const applied = await runMigrations(pool);
    console.log(applied.length > 0 ? `applied: ${applied.join(', ')}` : 'nothing to apply');
  } finally {
    await pool.end();
  }
}
