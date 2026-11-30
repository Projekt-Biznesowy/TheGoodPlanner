import { randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { runMigrations, silentMigrationLogger } from '../../scripts/migrate.ts';
import { loadTestDatabaseUrl } from '../../src/config.ts';
import { createPool } from '../../src/db.ts';
import { loadLocalEnv } from '../../src/env.ts';

export interface CleanupContext {
  after: (fn: () => Promise<void> | void) => void;
}

export interface ThrowawayDatabase {
  pool: Pool;
  databaseUrl: string;
  databaseName: string;
}

function buildAdminDatabaseUrl(testDatabaseUrl: string): string {
  const url = new URL(testDatabaseUrl);
  url.pathname = '/postgres';
  return url.toString();
}

function buildThrowawayDatabaseName(testDatabaseUrl: string): string {
  const url = new URL(testDatabaseUrl);
  const rawBase = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  const sanitized = rawBase.replace(/[^a-zA-Z0-9_]/g, '_') || 'planner_test';
  const prefix = sanitized.slice(0, 40);
  return `${prefix}_${randomBytes(6).toString('hex')}`;
}

function buildThrowawayDatabaseUrl(testDatabaseUrl: string, databaseName: string): string {
  const url = new URL(testDatabaseUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

export async function createThrowawayDatabase(t: CleanupContext): Promise<ThrowawayDatabase> {
  loadLocalEnv();
  const baseTestUrl = loadTestDatabaseUrl();
  const adminUrl = buildAdminDatabaseUrl(baseTestUrl);
  const databaseName = buildThrowawayDatabaseName(baseTestUrl);
  const databaseUrl = buildThrowawayDatabaseUrl(baseTestUrl, databaseName);

  const adminPool = createPool(adminUrl);
  try {
    await adminPool.query(`CREATE DATABASE "${databaseName}"`);
  } catch (error) {
    await adminPool.end();
    throw error;
  }

  const pool = createPool(databaseUrl);
  const disconnected: Promise<void>[] = [];
  pool.on('connect', (client) => {
    disconnected.push(new Promise((resolve) => client.once('end', () => resolve())));
  });

  t.after(async () => {
    try {
      if (!pool.ended) {
        await pool.end();
      }
      await Promise.all(disconnected);
    } finally {
      try {
        await adminPool.query(`DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`);
      } finally {
        await adminPool.end();
      }
    }
  });

  return { pool, databaseUrl, databaseName };
}

export async function createMigratedTestDatabase(t: CleanupContext): Promise<ThrowawayDatabase> {
  const db = await createThrowawayDatabase(t);
  await runMigrations(db.databaseUrl, { logger: silentMigrationLogger });
  return db;
}
