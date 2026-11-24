import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { buildApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { seed } from '../src/seed.js';
import { createServerSessions, hashToken } from '../src/session-server.js';

const PASSWORD = process.env.SEED_PASSWORD ?? 'spike-only-seed-pw';
const pool = createPool();
const app = buildApp(pool, createServerSessions(pool, 3600));

async function login(email: string, password = PASSWORD) {
  return app.inject({ method: 'POST', url: '/login', payload: { email, password } });
}

async function tokenFor(email: string): Promise<string> {
  return login(email).then((r) => r.json().token);
}

function get(url: string, token?: string) {
  return app.inject({ method: 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {} });
}

describe('server-side session login', () => {
  beforeEach(async () => {
    await seed(pool);
  });

  after(async () => {
    await app.close();
    await pool.end();
  });

  it('returns a token and the role for correct credentials', async () => {
    const res = await login('student@student.pk.edu.pl');
    assert.equal(res.statusCode, 200);
    assert.ok(res.json().token.length > 0);
    assert.deepEqual(res.json().roles, ['student']);
  });

  it('accepts an e-mail in different letter case', async () => {
    const res = await login('Admin@PK.edu.pl');
    assert.equal(res.statusCode, 200);
  });

  it('returns the same 401 body for a wrong password and an unknown e-mail', async () => {
    const wrongPassword = await login('admin@pk.edu.pl', 'wrong-password');
    const unknownEmail = await login('nobody@pk.edu.pl');
    assert.equal(wrongPassword.statusCode, 401);
    assert.equal(unknownEmail.statusCode, 401);
    assert.equal(wrongPassword.body, unknownEmail.body);
    assert.deepEqual(wrongPassword.json(), { error: 'invalid-credentials' });
  });

  it('rejects a login body without a password', async () => {
    const res = await app.inject({ method: 'POST', url: '/login', payload: { email: 'admin@pk.edu.pl' } });
    assert.equal(res.statusCode, 400);
  });

  it('lets an admin token reach the admin endpoint', async () => {
    const res = await get('/admin/ping', await tokenFor('admin@pk.edu.pl'));
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), { ok: true });
  });

  it('forbids a student token on the admin endpoint', async () => {
    const res = await get('/admin/ping', await tokenFor('student@student.pk.edu.pl'));
    assert.equal(res.statusCode, 403);
  });

  it('rejects a request without a token', async () => {
    const res = await get('/admin/ping');
    assert.equal(res.statusCode, 401);
  });

  it('rejects a made-up token', async () => {
    const res = await get('/admin/ping', 'not-a-real-token');
    assert.equal(res.statusCode, 401);
  });

  it('rejects the same token after logout', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    const out = await app.inject({ method: 'POST', url: '/logout', headers: { authorization: `Bearer ${token}` } });
    assert.equal(out.statusCode, 204);
    assert.equal((await get('/admin/ping', token)).statusCode, 401);
  });

  it('rejects an expired session', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    await pool.query("UPDATE session SET expires_at = now() - interval '1 second'");
    assert.equal((await get('/admin/ping', token)).statusCode, 401);
  });

  it('forbids the same token on the next request after the admin role is revoked', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    assert.equal((await get('/admin/ping', token)).statusCode, 200);
    await pool.query("UPDATE role_assignment SET active = false WHERE role = 'admin'");
    assert.equal((await get('/admin/ping', token)).statusCode, 403);
  });

  it('stores a hash of the token and never the raw token', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    const { rows } = await pool.query<{ token_hash: string }>('SELECT token_hash FROM session');
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].token_hash, token);
    assert.equal(rows[0].token_hash, hashToken(token));
  });
});
