import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { loadLocalEnv } from '../src/env.ts';
import { runMigrations, type AppliedMigration, type MigrationLogger } from './migrate.ts';

export interface ResetDatabaseOptions {
  nodeEnv?: string;
  migrationsDir?: string;
  logger?: MigrationLogger;
}

export function assertResetAllowed(nodeEnv: string | undefined = process.env.NODE_ENV): void {
  if (nodeEnv?.trim().toLowerCase() === 'production') {
    throw new Error('Refusing to reset database when NODE_ENV=production');
  }
}

export async function resetDatabase(
  databaseUrl: string,
  options: ResetDatabaseOptions = {},
): Promise<AppliedMigration[]> {
  assertResetAllowed(options.nodeEnv);

  const pool = createPool(databaseUrl);
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DROP SCHEMA IF EXISTS public CASCADE');
      await client.query('CREATE SCHEMA public');
      await client.query('COMMIT');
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
  } finally {
    await pool.end();
  }

  return runMigrations(databaseUrl, {
    dir: options.migrationsDir,
    logger: options.logger,
  });
}

function isExecutedDirectly(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isExecutedDirectly()) {
  loadLocalEnv();
  try {
    assertResetAllowed();
    const config = loadConfig();
    const applied = await resetDatabase(config.databaseUrl);
    console.log(
      applied.length > 0
        ? `Database reset complete; applied: ${applied.map((m) => m.name).join(', ')}`
        : 'Database reset complete.',
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`db:reset failed: ${message}`);
    process.exit(1);
  }
}
