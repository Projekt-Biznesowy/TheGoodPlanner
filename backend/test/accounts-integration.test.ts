import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { silentMigrationLogger } from '../scripts/migrate.ts';
import { resetDatabase } from '../scripts/reset.ts';
import { DEMO_ACCOUNTS, seedDatabase } from '../scripts/seed.ts';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createThrowawayDatabase, type CleanupContext } from './support/test-db.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createTestVerification } from './support/test-verification.ts';

const DEMO_PASSWORD = 'demo-integration-password-2026';

async function setup(t: CleanupContext) {
  const { pool, databaseUrl } = await createThrowawayDatabase(t);
  await resetDatabase(databaseUrl, {
    nodeEnv: 'test',
    logger: silentMigrationLogger,
  });
  await seedDatabase(pool, {
    demoPassword: DEMO_PASSWORD,
    nodeEnv: 'test',
  });

  const app = buildApp({
    mailer: createMemoryMailer(),
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool), verification: createTestVerification(pool),
  });
  t.after(() => app.close());

  const signIn = (email: string, password = DEMO_PASSWORD) =>
    app.inject({
      method: 'POST',
      url: '/auth/sign-in',
      payload: { email, password },
    });

  const me = (token: string) =>
    app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });

  return { pool, app, signIn, me };
}

test('resetDatabase and seedDatabase create all five accounts tables and four verified demo role accounts', async (t) => {
  const { pool } = await setup(t);

  const tables = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('app_user', 'email_domain_role', 'email_verification', 'role_assignment', 'session')
     ORDER BY table_name`,
  );
  assert.deepEqual(
    tables.rows.map((row) => row.table_name),
    ['app_user', 'email_domain_role', 'email_verification', 'role_assignment', 'session'],
  );

  const domains = await pool.query<{ domain: string; role: string }>(
    'SELECT domain, role FROM public.email_domain_role ORDER BY domain',
  );
  assert.deepEqual(domains.rows, [
    { domain: 'doktorant.pk.edu.pl', role: 'student' },
    { domain: 'pk.edu.pl', role: 'lecturer' },
    { domain: 'student.pk.edu.pl', role: 'student' },
  ]);

  const users = await pool.query<{
    email: string;
    base_role: string;
    email_verified_at: Date | null;
  }>('SELECT email, base_role, email_verified_at FROM public.app_user ORDER BY email');
  assert.equal(users.rowCount, 4);
  for (const demo of DEMO_ACCOUNTS) {
    const row = users.rows.find((user) => user.email === demo.email);
    assert.ok(row);
    assert.equal(row.base_role, demo.baseRole);
    assert.ok(row.email_verified_at instanceof Date);
  }

  const assignments = await pool.query<{
    email: string;
    role: string;
    group_code: string | null;
    active: boolean;
  }>(
    `SELECT u.email, a.role, g.code AS group_code, a.active
     FROM public.role_assignment a
     JOIN public.app_user u ON u.id = a.user_id
     LEFT JOIN public.student_group g ON g.id = a.student_group_id
     ORDER BY a.role`,
  );
  assert.deepEqual(assignments.rows, [
    { email: 'admin.demo@pk.edu.pl', role: 'admin', group_code: null, active: true },
    { email: 'starosta.demo@student.pk.edu.pl', role: 'starosta', group_code: 'GL1', active: true },
  ]);
});

test('database stores only argon2id password hashes and 32-byte sha-256 session token hashes', async (t) => {
  const { pool, signIn } = await setup(t);

  const users = await pool.query<{ email: string; password_hash: string }>(
    'SELECT email, password_hash FROM public.app_user',
  );
  assert.equal(users.rowCount, 4);
  for (const user of users.rows) {
    assert.match(user.password_hash, /^\$argon2id\$/);
    assert.equal(user.password_hash.includes(DEMO_PASSWORD), false);
  }

  const issuedTokens: string[] = [];
  for (const demo of DEMO_ACCOUNTS) {
    const response = await signIn(demo.email);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.includes(DEMO_PASSWORD), false);
    assert.equal(response.body.includes('argon2id'), false);
    const body = response.json() as { token: string };
    issuedTokens.push(body.token);
  }

  const sessions = await pool.query<{ token_hash: Buffer; row: string }>(
    'SELECT token_hash, row_to_json(session)::text AS row FROM public.session',
  );
  assert.equal(sessions.rowCount, 4);

  const expectedHashes = new Set(
    issuedTokens.map((token) => createHash('sha256').update(token).digest().toString('hex')),
  );
  assert.equal(expectedHashes.size, 4);

  for (const session of sessions.rows) {
    assert.equal(session.token_hash.length, 32);
    assert.equal(expectedHashes.has(session.token_hash.toString('hex')), true);
    for (const token of issuedTokens) {
      assert.equal(session.row.includes(token), false);
    }
  }
});

test('duplicate and uppercase e-mail inserts are rejected by postgres and sign-up', async (t) => {
  const { pool, app } = await setup(t);

  await assert.rejects(
    pool.query(
      'INSERT INTO public.app_user (email, password_hash, base_role) VALUES ($1, $2, $3)',
      ['student.demo@student.pk.edu.pl', '$argon2id$v=19$m=19456,t=2,p=1$stub$stub', 'student'],
    ),
    (error: { code?: string }) => error.code === '23505',
  );

  for (const badEmail of ['Upper.User@student.pk.edu.pl', 'student.demo@STUDENT.pk.edu.pl']) {
    await assert.rejects(
      pool.query(
        'INSERT INTO public.app_user (email, password_hash, base_role) VALUES ($1, $2, $3)',
        [badEmail, '$argon2id$v=19$m=19456,t=2,p=1$stub$stub', 'student'],
      ),
      (error: { code?: string }) => error.code === '23514',
    );
  }

  const duplicateSignUp = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: 'Student.Demo@Student.PK.edu.pl', password: DEMO_PASSWORD },
  });
  assert.equal(duplicateSignUp.statusCode, 409);
  assert.deepEqual(duplicateSignUp.json(), { error: 'email-taken' });

  const count = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM public.app_user');
  assert.equal(count.rows[0]?.n, 4);

  const accountsRepo = createAccountsRepo(pool);
  const foundMixedCase = await accountsRepo.findByEmail(' Student.Demo@Student.PK.edu.pl ');
  assert.equal(foundMixedCase?.email, 'student.demo@student.pk.edu.pl');
  assert.equal(await accountsRepo.findByEmail('   '), undefined);
});

test('seeded demo accounts sign in with their expected roles and wrong passwords create no session', async (t) => {
  const { pool, signIn, me } = await setup(t);

  const wrongPassword = await signIn('student.demo@student.pk.edu.pl', 'wrong-password-123');
  assert.equal(wrongPassword.statusCode, 401);
  assert.deepEqual(wrongPassword.json(), { error: 'invalid-credentials' });

  const sessionsAfterFailure = await pool.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM public.session',
  );
  assert.equal(sessionsAfterFailure.rows[0]?.n, 0);

  for (const demo of DEMO_ACCOUNTS) {
    const response = await signIn(demo.email);
    assert.equal(response.statusCode, 200);
    const body = response.json() as {
      token: string;
      user: { id: string; email: string; role: string };
    };
    assert.equal(typeof body.token, 'string');
    assert.ok(body.token.length > 0);
    assert.equal(body.user.email, demo.email);
    assert.equal(body.user.role, demo.role);

    const meResponse = await me(body.token);
    assert.equal(meResponse.statusCode, 200);
    assert.deepEqual(meResponse.json(), body.user);
  }
});

test('student tokens are forbidden on admin endpoints and sign-out revokes the session in postgres', async (t) => {
  const { pool, app, signIn, me } = await setup(t);

  const studentSignIn = await signIn('student.demo@student.pk.edu.pl');
  const lecturerSignIn = await signIn('lecturer.demo@pk.edu.pl');
  const adminSignIn = await signIn('admin.demo@pk.edu.pl');
  assert.equal(studentSignIn.statusCode, 200);
  assert.equal(lecturerSignIn.statusCode, 200);
  assert.equal(adminSignIn.statusCode, 200);

  const student = studentSignIn.json() as { token: string; user: { id: string } };
  const lecturer = lecturerSignIn.json() as { token: string; user: { id: string } };
  const admin = adminSignIn.json() as { token: string; user: { id: string } };

  const forbiddenAdminAction = await app.inject({
    method: 'POST',
    url: `/admin/users/${lecturer.user.id}/sign-out`,
    headers: { authorization: `Bearer ${student.token}` },
  });
  assert.equal(forbiddenAdminAction.statusCode, 403);
  assert.deepEqual(forbiddenAdminAction.json(), { error: 'forbidden' });
  assert.equal((await me(lecturer.token)).statusCode, 200);

  const signOutResponse = await app.inject({
    method: 'POST',
    url: '/auth/sign-out',
    headers: { authorization: `Bearer ${student.token}` },
  });
  assert.equal(signOutResponse.statusCode, 204);
  assert.equal(signOutResponse.body, '');

  const studentHash = createHash('sha256').update(student.token).digest();
  const revokedRow = await pool.query<{ revoked_at: Date | null }>(
    'SELECT revoked_at FROM public.session WHERE token_hash = $1',
    [studentHash],
  );
  assert.equal(revokedRow.rowCount, 1);
  assert.ok(revokedRow.rows[0]?.revoked_at instanceof Date);

  const meAfterSignOut = await me(student.token);
  assert.equal(meAfterSignOut.statusCode, 401);
  assert.deepEqual(meAfterSignOut.json(), { error: 'unauthorized' });

  const adminSignOutLecturer = await app.inject({
    method: 'POST',
    url: `/admin/users/${lecturer.user.id}/sign-out`,
    headers: { authorization: `Bearer ${admin.token}` },
  });
  assert.equal(adminSignOutLecturer.statusCode, 204);
  assert.equal((await me(lecturer.token)).statusCode, 401);
});

test('findByPkEmail returns an account only while its domain is in email_domain_role', async (t) => {
  const { pool } = await setup(t);
  const accountsRepo = createAccountsRepo(pool);
  const email = 'student.demo@student.pk.edu.pl';

  const found = await accountsRepo.findByPkEmail({ email, domain: 'student.pk.edu.pl' });
  assert.equal(found?.email, email);
  assert.equal(found?.baseRole, 'student');
  assert.ok(found?.passwordHash.startsWith('$argon2id$'));
  assert.equal(await accountsRepo.findByPkEmail({ email, domain: 'gmail.com' }), undefined);
  assert.equal(await accountsRepo.findByPkEmail({ email: 'nobody@student.pk.edu.pl', domain: 'student.pk.edu.pl' }), undefined);

  await pool.query("DELETE FROM email_domain_role WHERE domain = 'student.pk.edu.pl'");
  assert.equal(await accountsRepo.findByPkEmail({ email, domain: 'student.pk.edu.pl' }), undefined);
});
