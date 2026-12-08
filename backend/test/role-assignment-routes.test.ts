import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createRoleAssignmentsRepo } from '../src/accounts/role-assignments-repo.ts';
import { buildApp } from '../src/app.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createDeanGroup } from './support/groups.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createMigratedTestDatabase, type CleanupContext } from './support/test-db.ts';
import { createTestVerification } from './support/test-verification.ts';

const PASSWORD = 'correct-horse-battery';
const ADMIN = 'admin@pk.edu.pl';
const ANNA = 'anna@student.pk.edu.pl';
const BARTEK = 'bartek@student.pk.edu.pl';
const LECTURER = 'nowak@pk.edu.pl';
const STAROSTA = 'stary@student.pk.edu.pl';

type Method = 'GET' | 'POST' | 'DELETE';

async function setup(t: CleanupContext) {
  const { pool } = await createMigratedTestDatabase(t);
  const roleAssignments = createRoleAssignmentsRepo(pool);
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer: createMemoryMailer(),
    verification: createTestVerification(pool),
    roleAssignments,
  });
  t.after(() => app.close());

  const createUser = async (email: string, { verified = true } = {}) => {
    const created = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: PASSWORD } });
    assert.equal(created.statusCode, 201);
    const { rows } = await pool.query<{ id: string }>('SELECT id FROM app_user WHERE email = $1', [email]);
    const id = rows[0]!.id;
    if (verified) await pool.query('UPDATE app_user SET email_verified_at = now() WHERE id = $1', [id]);
    return id;
  };
  const signIn = async (email: string): Promise<string> => {
    const response = await app.inject({ method: 'POST', url: '/auth/sign-in', payload: { email, password: PASSWORD } });
    assert.equal(response.statusCode, 200);
    return response.json().token;
  };
  const call = (method: Method, url: string, token?: string, payload?: unknown) =>
    app.inject({
      method,
      url,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  const meRole = async (token: string) => (await call('GET', '/auth/me', token)).json().role;

  const adminId = await createUser(ADMIN);
  await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [adminId]);
  const admin = await signIn(ADMIN);

  return { pool, roleAssignments, createUser, signIn, call, meRole, adminId, admin };
}

async function starostaRows(pool: Pool) {
  const { rows } = await pool.query<{
    user_id: string;
    student_group_id: string;
    assigned_by: string | null;
    active: boolean;
    revoked_by: string | null;
  }>(
    `SELECT user_id, student_group_id, assigned_by, active, revoked_by
       FROM role_assignment WHERE role = 'starosta' ORDER BY created_at`,
  );
  return rows;
}

async function waitForLockWait(pool: Pool) {
  for (let i = 0; i < 200; i += 1) {
    const { rows } = await pool.query(
      "SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
    );
    if (rows.length > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('no session waited for a lock');
}

test('AC1 an admin assigns a verified student to GL1 and the student is starosta of GL1 only', async (t) => {
  const { pool, roleAssignments, createUser, signIn, call, meRole, adminId, admin } = await setup(t);
  const gl1 = await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL2');
  const annaId = await createUser(ANNA);
  const annaBefore = await signIn(ANNA);
  assert.equal(await meRole(annaBefore), 'student');

  const response = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });

  assert.equal(response.statusCode, 201);
  const body = response.json();
  assert.equal(body.groupId, gl1.groupId);
  assert.equal(body.cohortId, gl1.cohortId);
  assert.equal(body.deanGroup, 'GL1');
  assert.equal(body.starosta.userId, annaId);
  assert.equal(body.starosta.email, ANNA);
  assert.equal(body.starosta.assignedBy, adminId);
  assert.equal(body.starosta.assignedByEmail, ADMIN);
  assert.ok(!Number.isNaN(Date.parse(body.starosta.assignedAt)));
  assert.equal(await meRole(annaBefore), 'starosta');
  assert.equal(await meRole(await signIn(ANNA)), 'starosta');
  assert.deepEqual(await roleAssignments.activeStarostaGroupIds(annaId), [gl1.groupId]);
});

test('AC4 a read assignment shows who assigned it and when', async (t) => {
  const { pool, createUser, call, adminId, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL2');
  const annaId = await createUser(ANNA);
  const assigned = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });

  const response = await call('GET', '/admin/starostas', admin);

  assert.equal(response.statusCode, 200);
  const groups = response.json().groups;
  assert.deepEqual(
    groups.map((group: { deanGroup: string }) => group.deanGroup),
    ['GL1', 'GL2'],
  );
  assert.deepEqual(groups[0].starosta, {
    userId: annaId,
    email: ANNA,
    assignedBy: adminId,
    assignedByEmail: ADMIN,
    assignedAt: assigned.json().starosta.assignedAt,
  });
  assert.equal(groups[1].starosta, null);
});

test('an admin revokes a starosta, the row stays inactive with the revoker and the same token is a student again', async (t) => {
  const { pool, createUser, signIn, call, meRole, adminId, admin } = await setup(t);
  const gl1 = await createDeanGroup(pool, 'GL1');
  const annaId = await createUser(ANNA);
  await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });
  const anna = await signIn(ANNA);
  assert.equal(await meRole(anna), 'starosta');

  const response = await call('DELETE', '/admin/starostas/GL1', admin);

  assert.equal(response.statusCode, 200);
  const body = response.json();
  assert.equal(body.groupId, gl1.groupId);
  assert.equal(body.deanGroup, 'GL1');
  assert.equal(body.userId, annaId);
  assert.equal(body.revokedBy, adminId);
  assert.ok(!Number.isNaN(Date.parse(body.revokedAt)));
  assert.equal(await meRole(anna), 'student');
  assert.deepEqual(await starostaRows(pool), [
    { user_id: annaId, student_group_id: gl1.groupId, assigned_by: adminId, active: false, revoked_by: adminId },
  ]);
  const list = await call('GET', '/admin/starostas', admin);
  assert.equal(list.json().groups[0].starosta, null);
});

test('AC2 a student, a starosta and a lecturer get 403 on list, assign and revoke and nothing changes', async (t) => {
  const { pool, createUser, signIn, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL9');
  await createUser(ANNA);
  await createUser(BARTEK);
  await createUser(LECTURER);
  await createUser(STAROSTA);
  await call('POST', '/admin/starostas', admin, { email: STAROSTA, deanGroup: 'GL9' });
  const before = await starostaRows(pool);
  const callers = {
    student: await signIn(ANNA),
    starosta: await signIn(STAROSTA),
    lecturer: await signIn(LECTURER),
  };

  for (const [role, token] of Object.entries(callers)) {
    const requests: [Method, string, unknown?][] = [
      ['GET', '/admin/starostas'],
      ['POST', '/admin/starostas', { email: BARTEK, deanGroup: 'GL1' }],
      ['DELETE', '/admin/starostas/GL9'],
    ];
    for (const [method, url, payload] of requests) {
      const response = await call(method, url, token, payload);
      assert.equal(response.statusCode, 403, `${role} ${method} ${url}`);
      assert.deepEqual(response.json(), { error: 'forbidden' });
    }
  }
  assert.deepEqual(await starostaRows(pool), before);
});

test('AC2 list, assign and revoke without a session or with an unknown token get 401', async (t) => {
  const { pool, call } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const requests: [Method, string, unknown?][] = [
    ['GET', '/admin/starostas'],
    ['POST', '/admin/starostas', { email: ANNA, deanGroup: 'GL1' }],
    ['DELETE', '/admin/starostas/GL1'],
  ];
  for (const [method, url, payload] of requests) {
    for (const token of [undefined, 'not-a-session']) {
      const response = await call(method, url, token, payload);
      assert.equal(response.statusCode, 401, `${method} ${url}`);
      assert.deepEqual(response.json(), { error: 'unauthorized' });
    }
  }
});

test('assign answers 404 no-account for an unknown e-mail', async (t) => {
  const { pool, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const response = await call('POST', '/admin/starostas', admin, { email: 'ghost@student.pk.edu.pl', deanGroup: 'GL1' });
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), { error: 'no-account' });
});

test('assign answers 422 not-verified-student for a lecturer and for an unverified student', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(LECTURER);
  await createUser(ANNA, { verified: false });
  for (const email of [LECTURER, ANNA]) {
    const response = await call('POST', '/admin/starostas', admin, { email, deanGroup: 'GL1' });
    assert.equal(response.statusCode, 422, email);
    assert.deepEqual(response.json(), { error: 'not-verified-student' });
  }
  assert.deepEqual(await starostaRows(pool), []);
});

test('assign answers 422 target-is-admin when an admin with a student e-mail assigns themselves', async (t) => {
  const { pool, createUser, signIn, call } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const rootId = await createUser(ANNA);
  await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [rootId]);
  const root = await signIn(ANNA);
  const response = await call('POST', '/admin/starostas', root, { email: ANNA, deanGroup: 'GL1' });
  assert.equal(response.statusCode, 422);
  assert.deepEqual(response.json(), { error: 'target-is-admin' });
  assert.deepEqual(await starostaRows(pool), []);
});

test('assign and revoke answer 404 unknown-group for a code with no group', async (t) => {
  const { createUser, call, admin } = await setup(t);
  await createUser(ANNA);
  const assign = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL404' });
  assert.equal(assign.statusCode, 404);
  assert.deepEqual(assign.json(), { error: 'unknown-group' });
  const revoke = await call('DELETE', '/admin/starostas/GL404', admin);
  assert.equal(revoke.statusCode, 404);
  assert.deepEqual(revoke.json(), { error: 'unknown-group' });
});

test('assign and revoke answer 422 ambiguous-group for a code used by dean groups of two cohorts', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL1');
  await createUser(ANNA);
  const assign = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });
  assert.equal(assign.statusCode, 422);
  assert.deepEqual(assign.json(), { error: 'ambiguous-group' });
  const revoke = await call('DELETE', '/admin/starostas/GL1', admin);
  assert.equal(revoke.statusCode, 422);
  assert.deepEqual(revoke.json(), { error: 'ambiguous-group' });
});

test('assign and revoke with a groupId reach one of two dean groups that share a code', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const { groupId } = await createDeanGroup(pool, 'GL1');
  const annaId = await createUser(ANNA);
  const assign = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1', groupId });
  assert.equal(assign.statusCode, 201);
  assert.equal(assign.json().groupId, groupId);
  const revoke = await call('DELETE', `/admin/starostas/GL1?groupId=${groupId.toUpperCase()}`, admin);
  assert.equal(revoke.statusCode, 200);
  assert.equal(revoke.json().groupId, groupId);
  assert.equal(revoke.json().userId, annaId);
});

test('assign and revoke answer 404 unknown-group when the groupId belongs to another code', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const { groupId } = await createDeanGroup(pool, 'GL2');
  await createUser(ANNA);
  const assign = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1', groupId });
  assert.equal(assign.statusCode, 404);
  assert.deepEqual(assign.json(), { error: 'unknown-group' });
  const revoke = await call('DELETE', `/admin/starostas/GL1?groupId=${groupId}`, admin);
  assert.equal(revoke.statusCode, 404);
  assert.deepEqual(revoke.json(), { error: 'unknown-group' });
  assert.deepEqual(await starostaRows(pool), []);
});

test('assign and revoke reject a groupId that is not a uuid with 400 invalid-input', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(ANNA);
  const assign = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1', groupId: 'not-a-uuid' });
  assert.equal(assign.statusCode, 400);
  assert.deepEqual(assign.json(), { error: 'invalid-input' });
  const revoke = await call('DELETE', '/admin/starostas/GL1?groupId=not-a-uuid', admin);
  assert.equal(revoke.statusCode, 400);
  assert.deepEqual(revoke.json(), { error: 'invalid-input' });
});

test('assign and revoke answer 422 not-dean-group for a code that names only a lab group', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  const { cohortId } = await createDeanGroup(pool, 'GL1');
  await pool.query("INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'L01', 'LAB')", [cohortId]);
  await createUser(ANNA);
  const assign = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'L01' });
  assert.equal(assign.statusCode, 422);
  assert.deepEqual(assign.json(), { error: 'not-dean-group' });
  const revoke = await call('DELETE', '/admin/starostas/L01', admin);
  assert.equal(revoke.statusCode, 422);
  assert.deepEqual(revoke.json(), { error: 'not-dean-group' });
});

test('assign answers 409 group-taken when the group already has a starosta', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(ANNA);
  await createUser(BARTEK);
  await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });
  const response = await call('POST', '/admin/starostas', admin, { email: BARTEK, deanGroup: 'GL1' });
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.json(), { error: 'group-taken' });
});

test('assign answers 409 already-starosta with the other group when the student leads another group', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL2');
  await createUser(ANNA);
  await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });
  const response = await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL2' });
  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.json(), { error: 'already-starosta', otherGroup: 'GL1' });
});

test('revoke answers 404 no-active-starosta for a group without a starosta', async (t) => {
  const { pool, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const response = await call('DELETE', '/admin/starostas/GL1', admin);
  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), { error: 'no-active-starosta' });
});

test('assign answers 409 group-taken when another assignment of the group commits during the request', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  const { groupId } = await createDeanGroup(pool, 'GL1');
  const bartekId = await createUser(BARTEK);
  await createUser(ANNA);
  const other = await pool.connect();
  try {
    await other.query('BEGIN');
    await other.query(
      "INSERT INTO role_assignment (user_id, role, student_group_id) VALUES ($1, 'starosta', $2)",
      [bartekId, groupId],
    );
    const pending = call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL1' });
    await waitForLockWait(pool);
    await other.query('COMMIT');
    const response = await pending;
    assert.equal(response.statusCode, 409);
    assert.deepEqual(response.json(), { error: 'group-taken' });
  } finally {
    other.release();
  }
});

test('assign records the signed-in admin as assigner and ignores assignedBy and role in the body', async (t) => {
  const { pool, createUser, signIn, call, meRole, adminId, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const annaId = await createUser(ANNA);
  const response = await call('POST', '/admin/starostas', admin, {
    email: ANNA,
    deanGroup: 'GL1',
    assignedBy: annaId,
    role: 'admin',
  });
  assert.equal(response.statusCode, 201);
  assert.equal(response.json().starosta.assignedBy, adminId);
  const rows = await starostaRows(pool);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.assigned_by, adminId);
  const { rows: admins } = await pool.query("SELECT 1 FROM role_assignment WHERE user_id = $1 AND role = 'admin'", [annaId]);
  assert.equal(admins.length, 0);
  assert.equal(await meRole(await signIn(ANNA)), 'starosta');
});

test('assign rejects a missing, empty, non-string or too long field with 400 invalid-input', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(ANNA);
  const bodies = [
    {},
    { email: ANNA },
    { deanGroup: 'GL1' },
    { email: '', deanGroup: 'GL1' },
    { email: ANNA, deanGroup: '' },
    { email: ANNA, deanGroup: 1 },
    { email: ['a'], deanGroup: 'GL1' },
    { email: ANNA, deanGroup: 'G'.repeat(65) },
    { email: `${'a'.repeat(250)}@student.pk.edu.pl`, deanGroup: 'GL1' },
  ];
  for (const body of bodies) {
    const response = await call('POST', '/admin/starostas', admin, body);
    assert.equal(response.statusCode, 400, JSON.stringify(body));
    assert.deepEqual(response.json(), { error: 'invalid-input' });
  }
  assert.deepEqual(await starostaRows(pool), []);
});

test('revoke rejects a too long dean group with 400 invalid-input', async (t) => {
  const { call, admin } = await setup(t);
  const response = await call('DELETE', `/admin/starostas/${'G'.repeat(65)}`, admin);
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: 'invalid-input' });
});

test('revoke resolves an url-encoded dean group code', async (t) => {
  const { pool, createUser, call, admin } = await setup(t);
  await createDeanGroup(pool, 'GL 1');
  await createUser(ANNA);
  await call('POST', '/admin/starostas', admin, { email: ANNA, deanGroup: 'GL 1' });
  const response = await call('DELETE', `/admin/starostas/${encodeURIComponent('GL 1')}`, admin);
  assert.equal(response.statusCode, 200);
  assert.equal(response.json().deanGroup, 'GL 1');
});
