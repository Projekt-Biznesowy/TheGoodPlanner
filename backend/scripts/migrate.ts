import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import { loadConfig } from '../src/config.ts';
import { loadLocalEnv } from '../src/env.ts';

export type AppliedMigration = Awaited<ReturnType<typeof runner>>[number];

export const DEFAULT_MIGRATIONS_DIR = path.resolve(import.meta.dirname, '..', 'migrations');
export const MIGRATIONS_TABLE = 'pgmigrations';

export interface MigrationLogger {
  info: (msg: string) => void;
  warn: (msg: string) => void;
  error: (msg: string) => void;
}

export const silentMigrationLogger: MigrationLogger = {
  info: () => {},
  warn: () => {},
  error: () => {},
};

export interface RunMigrationsOptions {
  dir?: string;
  logger?: MigrationLogger;
}

export async function runMigrations(
  databaseUrl: string,
  options: RunMigrationsOptions = {},
): Promise<AppliedMigration[]> {
  return runner({
    databaseUrl,
    dir: options.dir ?? DEFAULT_MIGRATIONS_DIR,
    migrationsTable: MIGRATIONS_TABLE,
    direction: 'up',
    checkOrder: true,
    singleTransaction: true,
    ignorePattern: '(?!.*\\.sql$).*',
    logger: options.logger ?? console,
  });
}

function isExecutedDirectly(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isExecutedDirectly()) {
  loadLocalEnv();
  try {
    const config = loadConfig();
    const applied = await runMigrations(config.databaseUrl);
    console.log(
      applied.length > 0
        ? `Applied migrations: ${applied.map((m) => m.name).join(', ')}`
        : 'No pending migrations.',
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`db:migrate failed: ${message}`);
    process.exit(1);
  }
}
