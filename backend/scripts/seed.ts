import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { loadLocalEnv } from '../src/env.ts';
import { MIGRATIONS_TABLE } from './migrate.ts';

export interface SeedResult {
  inserted: number;
}

const DEFAULT_SEED_ENTRIES: ReadonlyArray<readonly [string, string]> = [
  ['app_name', 'TheGoodPlanner'],
];

async function assertMigrationsExist(client: PoolClient): Promise<void> {
  const tableCheck = await client.query<{ table_name: string | null }>(
    'SELECT to_regclass($1) AS table_name',
    [`public.${MIGRATIONS_TABLE}`],
  );
  if (!tableCheck.rows[0]?.table_name) {
    throw new Error(
      `Migrations table public.${MIGRATIONS_TABLE} does not exist. Run npm run db:migrate first.`,
    );
  }

  const appliedCheck = await client.query(`SELECT 1 FROM public.${MIGRATIONS_TABLE} LIMIT 1`);
  if (appliedCheck.rowCount === 0) {
    throw new Error('No migrations have been applied yet. Run npm run db:migrate first.');
  }
}

export async function seedDatabase(
  pool: Pool,
  entries: ReadonlyArray<readonly [string, string]> = DEFAULT_SEED_ENTRIES,
): Promise<SeedResult> {
  const client = await pool.connect();
  try {
    await assertMigrationsExist(client);

    await client.query('BEGIN');
    let inserted = 0;
    for (const [key, value] of entries) {
      const result = await client.query(
        `INSERT INTO public.app_meta (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO NOTHING`,
        [key, value],
      );
      inserted += result.rowCount ?? 0;
    }
    await client.query('COMMIT');
    return { inserted };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // preserve original failure
    }
    throw error;
  } finally {
    client.release();
  }
}

function isExecutedDirectly(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isExecutedDirectly()) {
  loadLocalEnv();
  try {
    const config = loadConfig();
    const pool = createPool(config.databaseUrl);
    try {
      const result = await seedDatabase(pool);
      console.log(
        result.inserted > 0
          ? `Seed complete (${result.inserted} row(s) inserted).`
          : 'Seed complete (nothing to insert).',
      );
    } finally {
      await pool.end();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`db:seed failed: ${message}`);
    process.exit(1);
  }
}
