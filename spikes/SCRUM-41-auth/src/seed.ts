import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import type pg from 'pg';
import { applySchema, createPool } from './db.js';

const DEFAULT_SEED_PASSWORD = 'spike-only-seed-pw';

const USERS = [
  { email: 'student@student.pk.edu.pl', role: 'student' },
  { email: 'admin@pk.edu.pl', role: 'admin' },
] as const;

export async function seed(pool: pg.Pool): Promise<void> {
  await applySchema(pool);
  const password = process.env.SEED_PASSWORD ?? DEFAULT_SEED_PASSWORD;
  for (const { email, role } of USERS) {
    const hash = await argon2.hash(password, { type: argon2.argon2id });
    const { rows } = await pool.query<{ id: string }>(
      'INSERT INTO app_user (email, password_hash) VALUES ($1, $2) RETURNING id',
      [email, hash],
    );
    await pool.query('INSERT INTO role_assignment (user_id, role) VALUES ($1, $2)', [rows[0].id, role]);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const pool = createPool();
  try {
    await seed(pool);
    console.log(`Seeded ${USERS.length} users.`);
  } finally {
    await pool.end();
  }
}
