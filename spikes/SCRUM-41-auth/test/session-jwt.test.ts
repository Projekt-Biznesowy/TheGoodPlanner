import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { SignJWT } from 'jose';
import { buildApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { seed } from '../src/seed.js';
import { createJwtSessions } from '../src/session-jwt.js';

const PASSWORD = process.env.SEED_PASSWORD ?? 'spike-only-seed-pw';
const secret = crypto.getRandomValues(new Uint8Array(32));
const pool = createPool();
const app = buildApp(pool, createJwtSessions(pool, secret, 3600));

async function login(email: string, password = PASSWORD) {
  return app.inject({ method: 'POST', url: '/login', payload: { email, password } });
}

async function tokenFor(email: string): Promise<string> {
  return login(email).then((r) => r.json().token);
}

function get(url: string, token?: string) {
  return app.inject({ method: 'GET', url, headers: token ? { authorization: `Bearer ${token}` } : {} });
}

describe('jwt session login', () => {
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

  it('returns the same 401 body for a wrong password and an unknown e-mail', async () => {
    const wrongPassword = await login('admin@pk.edu.pl', 'wrong-password');
    const unknownEmail = await login('nobody@pk.edu.pl');
    assert.equal(wrongPassword.statusCode, 401);
    assert.equal(unknownEmail.statusCode, 401);
    assert.equal(wrongPassword.body, unknownEmail.body);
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
    assert.equal((await get('/admin/ping')).statusCode, 401);
  });

  it('rejects a token with a tampered signature', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    const signatureStart = token.lastIndexOf('.') + 1;
    const flipped = token[signatureStart] === 'A' ? 'B' : 'A';
    const tampered = token.slice(0, signatureStart) + flipped + token.slice(signatureStart + 1);
    assert.equal((await get('/admin/ping', tampered)).statusCode, 401);
  });

  it('rejects a token signed with a different secret', async () => {
    const forged = await new SignJWT({ roles: ['admin'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('00000000-0000-0000-0000-000000000000')
      .setExpirationTime('1h')
      .sign(crypto.getRandomValues(new Uint8Array(32)));
    assert.equal((await get('/admin/ping', forged)).statusCode, 401);
  });

  it('rejects an expired token', async () => {
    const expired = await new SignJWT({ roles: ['admin'] })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('00000000-0000-0000-0000-000000000000')
      .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(secret);
    assert.equal((await get('/admin/ping', expired)).statusCode, 401);
  });

  it('keeps accepting an admin token after the admin role is revoked until it expires', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    await pool.query("UPDATE role_assignment SET active = false WHERE role = 'admin'");
    assert.equal((await get('/admin/ping', token)).statusCode, 200);
  });

  it('keeps accepting a token after logout until it expires', async () => {
    const token = await tokenFor('admin@pk.edu.pl');
    const out = await app.inject({ method: 'POST', url: '/logout', headers: { authorization: `Bearer ${token}` } });
    assert.equal(out.statusCode, 204);
    assert.equal((await get('/admin/ping', token)).statusCode, 200);
  });

  it('leaves the session table empty after login', async () => {
    await tokenFor('admin@pk.edu.pl');
    const { rows } = await pool.query('SELECT 1 FROM session');
    assert.equal(rows.length, 0);
  });
});
