import pg from 'pg';
import type { Config } from './config.ts';

export function createPool(db: Config['db']): pg.Pool {
  return new pg.Pool({
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    database: db.database,
  });
}
