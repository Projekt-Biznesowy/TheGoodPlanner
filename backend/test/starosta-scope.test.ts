import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { createRoleAssignmentsRepo } from '../src/accounts/role-assignments-repo.ts';
import { buildApp } from '../src/app.ts';
import type { Access } from '../src/auth/guard.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createDeanGroup } from './support/groups.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';
import { createTestVerification } from './support/test-verification.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

const FORBIDDEN = { error: 'forbidden' };

async function createUser(pool: Pool, email: string, baseRole: 'student' | 'lecturer' = 'student') {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
     VALUES ($1, 'not-a-real-hash', $2, now()) RETURNING id`,
    [email, baseRole],
  );
  return rows[0]!.id;
}

async function setup(t: Ctx) {
  const { pool } = await createMigratedTestDatabase(t);
  const sessionStore = createPgSessionStore(pool);
  const roleAssignments = createRoleAssignmentsRepo(pool);
  const app = buildApp({
    db: pool,
    sessionStore,
    accounts: createAccountsRepo(pool),
    mailer: createMemoryMailer(),
    verification: createTestVerification(pool),
    roleAssignments,
  });

  const counts = { handler: 0 };
  const access = {
    action: 'propose-room-change',
    resource: async (request: FastifyRequest) => {
      const { code } = request.params as { code: string };
      const { rows } = await pool.query<{ id: string; cohort_id: string }>(
        "SELECT id, cohort_id FROM student_group WHERE code = $1 AND kind = 'DEAN'",
        [code],
      );
      const group = rows[0];
      return group ? { class: { groups: [{ groupId: group.id, cohortId: group.cohort_id }] } } : undefined;
    },
  } as Access;
  app.get('/test/groups/:code/room-proposals', { config: { access } }, async () => {
    counts.handler += 1;
    return { ok: true };
  });
  await app.ready();
  t.after(() => app.close());

  const { cohortId } = await createDeanGroup(pool, 'GL1');
  await pool.query("INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL2', 'DEAN')", [cohortId]);

  const adminId = await createUser(pool, 'admin@pk.edu.pl', 'lecturer');
  await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [adminId]);

  async function signedInStudent(email: string) {
    const id = await createUser(pool, email);
    return { id, token: (await sessionStore.issue(id, { passwordHash: 'not-a-real-hash' }))! };
  }
  async function assign(email: string, deanGroup: string) {
    const result = await roleAssignments.assign({ email, deanGroup, assignedBy: adminId });
    assert.equal(result.ok, true);
  }
  async function revoke(deanGroup: string) {
    const result = await roleAssignments.revoke({ deanGroup, revokedBy: adminId });
    assert.equal(result.ok, true);
  }
  const propose = (code: string, token: string) =>
    app.inject({
      method: 'GET',
      url: `/test/groups/${code}/room-proposals`,
      headers: { authorization: `Bearer ${token}` },
    });

  return { counts, signedInStudent, assign, revoke, propose };
}

test('the GL1 starosta is allowed on GL1 and denied on GL2 of the same cohort', async (t) => {
  const { counts, signedInStudent, assign, propose } = await setup(t);
  const { token } = await signedInStudent('s1@student.pk.edu.pl');
  await assign('s1@student.pk.edu.pl', 'GL1');

  assert.equal((await propose('GL1', token)).statusCode, 200);
  const other = await propose('GL2', token);
  assert.equal(other.statusCode, 403);
  assert.deepEqual(other.json(), FORBIDDEN);
  assert.equal(counts.handler, 1);
});

test('after revocation the same session token gets 403 on GL1 without signing in again', async (t) => {
  const { counts, signedInStudent, assign, revoke, propose } = await setup(t);
  const { token } = await signedInStudent('s1@student.pk.edu.pl');
  await assign('s1@student.pk.edu.pl', 'GL1');
  assert.equal((await propose('GL1', token)).statusCode, 200);

  await revoke('GL1');

  const after = await propose('GL1', token);
  assert.equal(after.statusCode, 403);
  assert.deepEqual(after.json(), FORBIDDEN);
  assert.equal(counts.handler, 1);
});

test('a student with no starosta assignment is denied on every group', async (t) => {
  const { counts, signedInStudent, propose } = await setup(t);
  const { token } = await signedInStudent('s1@student.pk.edu.pl');

  assert.equal((await propose('GL1', token)).statusCode, 403);
  assert.equal((await propose('GL2', token)).statusCode, 403);
  assert.equal(counts.handler, 0);
});

test('reassigning GL1 to another student moves the right to that student', async (t) => {
  const { counts, signedInStudent, assign, revoke, propose } = await setup(t);
  const first = await signedInStudent('s1@student.pk.edu.pl');
  const second = await signedInStudent('s2@student.pk.edu.pl');
  await assign('s1@student.pk.edu.pl', 'GL1');
  assert.equal((await propose('GL1', second.token)).statusCode, 403);

  await revoke('GL1');
  await assign('s2@student.pk.edu.pl', 'GL1');

  assert.equal((await propose('GL1', first.token)).statusCode, 403);
  assert.equal((await propose('GL1', second.token)).statusCode, 200);
  assert.equal(counts.handler, 1);
});

test('a starosta moved from GL1 to GL2 is allowed only on GL2 with the same session token', async (t) => {
  const { counts, signedInStudent, assign, revoke, propose } = await setup(t);
  const { token } = await signedInStudent('s1@student.pk.edu.pl');
  await assign('s1@student.pk.edu.pl', 'GL1');
  assert.equal((await propose('GL1', token)).statusCode, 200);

  await revoke('GL1');
  await assign('s1@student.pk.edu.pl', 'GL2');

  assert.equal((await propose('GL1', token)).statusCode, 403);
  assert.equal((await propose('GL2', token)).statusCode, 200);
  assert.equal(counts.handler, 2);
});
