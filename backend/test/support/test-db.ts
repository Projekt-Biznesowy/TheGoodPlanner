import { randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { loadConfig } from '../../src/config.ts';
import { createPool } from '../../src/db.ts';
import { runMigrations } from '../../scripts/migrate.ts';

const env = {
  PGHOST: process.env.PGHOST ?? '127.0.0.1',
  PGPORT: process.env.PGPORT ?? '54330',
  PGUSER: process.env.PGUSER ?? 'planner',
  PGPASSWORD: process.env.PGPASSWORD ?? 'planner-dev-only',
  PGDATABASE: 'postgres',
};

type Cleanup = { after: (fn: () => Promise<void>) => void };

export async function createThrowawayDatabase(t: Cleanup): Promise<Pool> {
  const admin = createPool(loadConfig(env).db);
  const name = `planner_test_${randomBytes(6).toString('hex')}`;
  try {
    await admin.query(`CREATE DATABASE ${name}`);
  } catch (error) {
    await admin.end();
    throw error;
  }
  const pool = createPool({ ...loadConfig(env).db, database: name });
  const disconnected: Promise<void>[] = [];
  pool.on('connect', (client) => {
    disconnected.push(new Promise((resolve) => client.once('end', () => resolve())));
  });
  t.after(async () => {
    try {
      await pool.end();
      await Promise.all(disconnected);
    } finally {
      try {
        await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      } finally {
        await admin.end();
      }
    }
  });
  return pool;
}

export async function createMigratedTestDatabase(t: Cleanup): Promise<Pool> {
  const pool = await createThrowawayDatabase(t);
  await runMigrations(pool);
  return pool;
}
