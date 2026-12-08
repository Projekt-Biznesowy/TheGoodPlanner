import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import {
  createRoleAssignmentsRepo,
  createStarostaCallerFacts,
} from '../src/accounts/role-assignments-repo.ts';
import { createDeanGroup } from './support/groups.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

type Ctx = { after: (fn: () => Promise<void> | void) => void };

async function createUser(
  pool: Pool,
  email: string,
  { baseRole = 'student', verified = true }: { baseRole?: 'student' | 'lecturer'; verified?: boolean } = {},
) {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
     VALUES ($1, 'h', $2, CASE WHEN $3 THEN now() END) RETURNING id`,
    [email, baseRole, verified],
  );
  return rows[0]!.id;
}

async function setup(t: Ctx) {
  const { pool } = await createMigratedTestDatabase(t);
  const repo = createRoleAssignmentsRepo(pool);
  const adminId = await createUser(pool, 'admin@pk.edu.pl', { baseRole: 'lecturer' });
  await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [adminId]);
  return { pool, repo, adminId };
}

async function starostaRows(pool: Pool) {
  const { rows } = await pool.query<{
    user_id: string;
    student_group_id: string;
    assigned_by: string | null;
    active: boolean;
    revoked_by: string | null;
    revoked_at: Date | null;
  }>(
    `SELECT user_id, student_group_id, assigned_by, active, revoked_by, revoked_at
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

async function assignRacingWithUncommittedInsert(
  pool: Pool,
  repo: ReturnType<typeof createRoleAssignmentsRepo>,
  race: { userId: string; groupId: string },
  input: { email: string; deanGroup: string; assignedBy: string },
) {
  const other = await pool.connect();
  try {
    await other.query('BEGIN');
    await other.query(
      "INSERT INTO role_assignment (user_id, role, student_group_id) VALUES ($1, 'starosta', $2)",
      [race.userId, race.groupId],
    );
    const pending = repo.assign(input);
    await waitForLockWait(pool);
    await other.query('COMMIT');
    return await pending;
  } finally {
    other.release();
  }
}

test('list returns every dean group without a starosta when none is assigned', async (t) => {
  const { pool, repo } = await setup(t);
  const gl1 = await createDeanGroup(pool, 'GL1');
  const gl2 = await createDeanGroup(pool, 'GL2');
  const list = await repo.list();
  assert.deepEqual(list, [
    { groupId: gl1.groupId, cohortId: gl1.cohortId, deanGroup: 'GL1', starosta: null },
    { groupId: gl2.groupId, cohortId: gl2.cohortId, deanGroup: 'GL2', starosta: null },
  ]);
});

test('list leaves out groups that are not dean groups', async (t) => {
  const { pool, repo } = await setup(t);
  const { cohortId } = await createDeanGroup(pool, 'GL1');
  await pool.query("INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'L01', 'LAB')", [cohortId]);
  const list = await repo.list();
  assert.deepEqual(
    list.map((row) => row.deanGroup),
    ['GL1'],
  );
});

test('list shows the active starosta with who assigned them and when', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const studentId = await createUser(pool, 'anna@student.pk.edu.pl');
  const assigned = await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  assert.equal(assigned.ok, true);
  const [row] = await repo.list();
  assert.equal(row!.starosta!.userId, studentId);
  assert.equal(row!.starosta!.email, 'anna@student.pk.edu.pl');
  assert.equal(row!.starosta!.assignedBy, adminId);
  assert.equal(row!.starosta!.assignedByEmail, 'admin@pk.edu.pl');
  assert.ok(row!.starosta!.assignedAt instanceof Date);
});

test('list does not show a revoked starosta', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'anna@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId });
  const [row] = await repo.list();
  assert.equal(row!.starosta, null);
});

test('assign makes a verified student the starosta of the group and records the admin', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  const { groupId, cohortId } = await createDeanGroup(pool, 'GL1');
  const studentId = await createUser(pool, 'anna@student.pk.edu.pl');
  const result = await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.value.groupId, groupId);
  assert.equal(result.value.cohortId, cohortId);
  assert.equal(result.value.deanGroup, 'GL1');
  assert.equal(result.value.starosta?.userId, studentId);
  assert.equal(result.value.starosta?.assignedBy, adminId);
  assert.equal(result.value.starosta?.assignedByEmail, 'admin@pk.edu.pl');
  const rows = await starostaRows(pool);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.user_id, studentId);
  assert.equal(rows[0]!.student_group_id, groupId);
  assert.equal(rows[0]!.assigned_by, adminId);
  assert.equal(rows[0]!.active, true);
});

test('assign finds the student by e-mail in any letter case and with surrounding spaces', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'anna@student.pk.edu.pl');
  const result = await repo.assign({ email: '  Anna@Student.PK.edu.pl ', deanGroup: ' GL1 ', assignedBy: adminId });
  assert.equal(result.ok, true);
});

test('assign refuses an unknown e-mail with no-account', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  assert.deepEqual(await repo.assign({ email: 'ghost@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'no-account',
  });
  assert.deepEqual(await repo.assign({ email: '   ', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'no-account',
  });
});

test('assign refuses a lecturer with not-verified-student', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'kowalski@pk.edu.pl', { baseRole: 'lecturer' });
  assert.deepEqual(await repo.assign({ email: 'kowalski@pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'not-verified-student',
  });
});

test('assign refuses a verified student who holds an active admin role with target-is-admin and writes no row', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const otherAdminId = await createUser(pool, 'root@student.pk.edu.pl');
  await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [otherAdminId]);
  assert.deepEqual(await repo.assign({ email: 'root@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'target-is-admin',
  });
  assert.deepEqual(await starostaRows(pool), []);
});

test('assign refuses an admin assigning themselves with target-is-admin and writes no row', async (t) => {
  const { pool, repo } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const selfId = await createUser(pool, 'self@student.pk.edu.pl');
  await pool.query("INSERT INTO role_assignment (user_id, role) VALUES ($1, 'admin')", [selfId]);
  assert.deepEqual(await repo.assign({ email: 'self@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: selfId }), {
    ok: false,
    error: 'target-is-admin',
  });
  assert.deepEqual(await starostaRows(pool), []);
});

test('assign refuses an unverified student with not-verified-student', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'new@student.pk.edu.pl', { verified: false });
  assert.deepEqual(await repo.assign({ email: 'new@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'not-verified-student',
  });
});

test('assign refuses a group code that does not exist with unknown-group', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'anna@student.pk.edu.pl');
  for (const deanGroup of ['GL9', '', "GL1' OR '1'='1"]) {
    assert.deepEqual(await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup, assignedBy: adminId }), {
      ok: false,
      error: 'unknown-group',
    });
  }
  assert.equal((await starostaRows(pool)).length, 0);
});

test('assign refuses a code that names dean groups in two cohorts with ambiguous-group', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'anna@student.pk.edu.pl');
  assert.deepEqual(await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'ambiguous-group',
  });
  assert.equal((await starostaRows(pool)).length, 0);
});

test('assign refuses a code that names only a non-dean group with not-dean-group', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  const { cohortId } = await createDeanGroup(pool, 'GL1');
  await pool.query("INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'L01', 'LAB')", [cohortId]);
  await createUser(pool, 'anna@student.pk.edu.pl');
  assert.deepEqual(await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'L01', assignedBy: adminId }), {
    ok: false,
    error: 'not-dean-group',
  });
});

test('assign refuses a group that already has an active starosta with group-taken and keeps the first', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const firstId = await createUser(pool, 'anna@student.pk.edu.pl');
  await createUser(pool, 'bartek@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  assert.deepEqual(await repo.assign({ email: 'bartek@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }), {
    ok: false,
    error: 'group-taken',
  });
  const rows = await starostaRows(pool);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.user_id, firstId);
});

test('assign refuses a student who is starosta of another group with already-starosta and names that group', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL2');
  await createUser(pool, 'anna@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  assert.deepEqual(await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL2', assignedBy: adminId }), {
    ok: false,
    error: 'already-starosta',
    otherGroup: 'GL1',
  });
  assert.equal((await starostaRows(pool)).length, 1);
});

test('two concurrent assignments to one group give one success and one group-taken', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'anna@student.pk.edu.pl');
  await createUser(pool, 'bartek@student.pk.edu.pl');
  const results = await Promise.all([
    repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }),
    repo.assign({ email: 'bartek@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }),
  ]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.deepEqual(
    results.filter((result) => !result.ok).map((result) => !result.ok && result.error),
    ['group-taken'],
  );
  assert.equal((await starostaRows(pool)).length, 1);
});

test('two concurrent assignments of one student to two groups give one success and one already-starosta', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL2');
  await createUser(pool, 'anna@student.pk.edu.pl');
  const results = await Promise.all([
    repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId }),
    repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL2', assignedBy: adminId }),
  ]);
  assert.equal(results.filter((result) => result.ok).length, 1);
  assert.deepEqual(
    results.filter((result) => !result.ok).map((result) => !result.ok && result.error),
    ['already-starosta'],
  );
  assert.equal((await starostaRows(pool)).length, 1);
});

test('a group taken by a transaction that commits during the assignment gives group-taken', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  const { groupId } = await createDeanGroup(pool, 'GL1');
  const firstId = await createUser(pool, 'anna@student.pk.edu.pl');
  await createUser(pool, 'bartek@student.pk.edu.pl');
  const result = await assignRacingWithUncommittedInsert(
    pool,
    repo,
    { userId: firstId, groupId },
    { email: 'bartek@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId },
  );
  assert.deepEqual(result, { ok: false, error: 'group-taken' });
  assert.equal((await starostaRows(pool)).length, 1);
});

test('a student made starosta elsewhere by a transaction that commits during the assignment gives already-starosta', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const gl2 = await createDeanGroup(pool, 'GL2');
  const studentId = await createUser(pool, 'anna@student.pk.edu.pl');
  const result = await assignRacingWithUncommittedInsert(
    pool,
    repo,
    { userId: studentId, groupId: gl2.groupId },
    { email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId },
  );
  assert.deepEqual(result, { ok: false, error: 'already-starosta' });
  assert.equal((await starostaRows(pool)).length, 1);
});

test('revoke ends the active assignment, records who revoked it and when, and keeps the row', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  const { groupId } = await createDeanGroup(pool, 'GL1');
  const studentId = await createUser(pool, 'anna@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  const result = await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId });
  assert.ok(result.ok);
  assert.equal(result.value.groupId, groupId);
  assert.equal(result.value.deanGroup, 'GL1');
  assert.equal(result.value.userId, studentId);
  assert.equal(result.value.revokedBy, adminId);
  assert.ok(result.value.revokedAt instanceof Date);
  const rows = await starostaRows(pool);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.active, false);
  assert.equal(rows[0]!.revoked_by, adminId);
  assert.ok(rows[0]!.revoked_at instanceof Date);
});

test('revoke refuses a group without an active starosta with no-active-starosta', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createUser(pool, 'anna@student.pk.edu.pl');
  assert.deepEqual(await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId }), {
    ok: false,
    error: 'no-active-starosta',
  });
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId });
  assert.deepEqual(await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId }), {
    ok: false,
    error: 'no-active-starosta',
  });
});

test('revoke refuses unknown, ambiguous and non-dean group codes with their own ids', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  const { cohortId } = await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL1');
  await pool.query("INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'L01', 'LAB')", [cohortId]);
  assert.deepEqual(await repo.revoke({ deanGroup: 'GL9', revokedBy: adminId }), { ok: false, error: 'unknown-group' });
  assert.deepEqual(await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId }), {
    ok: false,
    error: 'ambiguous-group',
  });
  assert.deepEqual(await repo.revoke({ deanGroup: 'L01', revokedBy: adminId }), {
    ok: false,
    error: 'not-dean-group',
  });
});

test('revoke with a groupId of a non-dean group that shares the code refuses with not-dean-group', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const { groupId } = await createDeanGroup(pool, 'GL1');
  await pool.query("UPDATE student_group SET kind = 'LAB' WHERE id = $1", [groupId]);
  assert.deepEqual(await repo.revoke({ deanGroup: 'GL1', groupId, revokedBy: adminId }), {
    ok: false,
    error: 'not-dean-group',
  });
});

test('after a revoke the group takes a new starosta and the former one can lead another group', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  await createDeanGroup(pool, 'GL2');
  await createUser(pool, 'anna@student.pk.edu.pl');
  await createUser(pool, 'bartek@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId });
  assert.equal(
    (await repo.assign({ email: 'bartek@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId })).ok,
    true,
  );
  assert.equal(
    (await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL2', assignedBy: adminId })).ok,
    true,
  );
});

test('activeStarostaGroupIds returns only the groups of active starosta assignments', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  const gl1 = await createDeanGroup(pool, 'GL1');
  const gl2 = await createDeanGroup(pool, 'GL2');
  const studentId = await createUser(pool, 'anna@student.pk.edu.pl');
  const otherId = await createUser(pool, 'bartek@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  assert.deepEqual(await repo.activeStarostaGroupIds(studentId), [gl1.groupId]);
  await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId });
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL2', assignedBy: adminId });
  assert.deepEqual(await repo.activeStarostaGroupIds(studentId), [gl2.groupId]);
  assert.deepEqual(await repo.activeStarostaGroupIds(otherId), []);
  assert.deepEqual(await repo.activeStarostaGroupIds(adminId), []);
});

test('the caller facts loader gives a starosta the group scope of their assignments in one lookup', async () => {
  const calls: string[] = [];
  const loader = createStarostaCallerFacts({
    activeStarostaGroupIds: async (userId) => {
      calls.push(userId);
      return ['g1'];
    },
  });
  const facts = await loader({ id: 'u1', email: 'anna@student.pk.edu.pl', role: 'starosta' });
  assert.deepEqual(facts, { scopeGroupIds: ['g1'], scopeCohortIds: [] });
  assert.deepEqual(calls, ['u1']);
});

test('the caller facts loader gives other roles no scope and runs no lookup', async () => {
  const calls: string[] = [];
  const loader = createStarostaCallerFacts({
    activeStarostaGroupIds: async (userId) => {
      calls.push(userId);
      return ['g1'];
    },
  });
  for (const role of ['student', 'lecturer', 'admin'] as const) {
    assert.deepEqual(await loader({ id: 'u1', email: 'x@pk.edu.pl', role }), {});
  }
  assert.deepEqual(calls, []);
});

test('the caller facts loader gives a starosta whose assignment was revoked an empty scope', async (t) => {
  const { pool, repo, adminId } = await setup(t);
  await createDeanGroup(pool, 'GL1');
  const studentId = await createUser(pool, 'anna@student.pk.edu.pl');
  await repo.assign({ email: 'anna@student.pk.edu.pl', deanGroup: 'GL1', assignedBy: adminId });
  await repo.revoke({ deanGroup: 'GL1', revokedBy: adminId });
  const loader = createStarostaCallerFacts(repo);
  assert.deepEqual(await loader({ id: studentId, email: 'anna@student.pk.edu.pl', role: 'starosta' }), {
    scopeGroupIds: [],
    scopeCohortIds: [],
  });
});
