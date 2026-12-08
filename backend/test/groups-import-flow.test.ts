import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { hashPassword } from '../src/accounts/password.ts';
import { buildApp } from '../src/app.ts';
import { createGroupsRepo } from '../src/groups/groups-repo.ts';
import type { GroupInfo } from '../src/groups/group-rules.ts';
import { createPlanImportRepo } from '../src/imports/import-repo.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'src', 'fixtures', 'plans');
const MISSING_UUID = '99999999-9999-4999-8999-999999999999';

function buildMultipartBody(
  fields: Record<string, string>,
  files: Array<{ field: string; filename: string; contentType: string; data: Buffer }> = [],
) {
  const boundary = '----thegoodplanner-e2e-boundary';
  const chunks: Buffer[] = [];

  for (const [key, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
        'utf8',
      ),
    );
  }

  for (const file of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`,
        'utf8',
      ),
    );
    chunks.push(file.data);
    chunks.push(Buffer.from('\r\n', 'utf8'));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return {
    contentType: `multipart/form-data; boundary=${boundary}`,
    payload: Buffer.concat(chunks),
  };
}

async function seedCohort(
  pool: Pool,
  overrides: {
    fieldName?: string;
    degree?: 'FIRST' | 'SECOND';
    semester?: number;
    specialization?: string | null;
  } = {},
): Promise<string> {
  const fieldName = overrides.fieldName ?? 'Informatyka';
  const degree = overrides.degree ?? 'FIRST';
  const semester = overrides.semester ?? 3;
  const specialization = overrides.specialization ?? null;

  const faculty = await pool.query<{ id: string }>(
    `INSERT INTO faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki')
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
  );
  const field = await pool.query<{ id: string }>(
    `INSERT INTO field_of_study (faculty_id, name, degree, study_mode)
     VALUES ($1, $2, $3, 'FULL_TIME')
     ON CONFLICT (faculty_id, name, degree, study_mode) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [faculty.rows[0].id, fieldName, degree],
  );
  const cohort = await pool.query<{ id: string }>(
    `INSERT INTO cohort (field_of_study_id, academic_year, semester, specialization)
     VALUES ($1, '2026/2027', $2, $3)
     RETURNING id`,
    [field.rows[0].id, semester, specialization],
  );
  return cohort.rows[0].id;
}

async function createUserWithToken(
  pool: Pool,
  email: string,
  baseRole: 'student' | 'lecturer',
  assignmentRole?: 'starosta' | 'admin',
): Promise<{ userId: string; token: string }> {
  const passwordHash = await hashPassword('TestPassword123!');
  const userResult = await pool.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
     VALUES ($1, $2, $3, now())
     RETURNING id`,
    [email, passwordHash, baseRole],
  );
  const userId = userResult.rows[0].id;

  if (assignmentRole) {
    await pool.query(
      `INSERT INTO role_assignment (user_id, role, assigned_by)
       VALUES ($1, $2, $1)`,
      [userId, assignmentRole],
    );
  }

  const sessionStore = createPgSessionStore(pool);
  const token = await sessionStore.issue(userId, { passwordHash });
  if (!token) throw new Error('Failed to issue test session token');
  return { userId, token };
}

function buildFullApp(pool: Pool, t: { after: (fn: () => Promise<void> | void) => void }) {
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    planImports: createPlanImportRepo(pool),
    groups: createGroupsRepo(pool),
    mailer,
    verification,
  });
  t.after(() => app.close());
  return app;
}

async function importFixture(
  app: ReturnType<typeof buildApp>,
  adminToken: string,
  cohortId: string,
  fixtureName: string,
  contentType: string,
) {
  const buffer = fs.readFileSync(path.join(FIXTURES_DIR, fixtureName));
  const form = buildMultipartBody(
    { cohortId },
    [{ field: 'file', filename: fixtureName, contentType, data: buffer }],
  );
  const res = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: {
      authorization: `Bearer ${adminToken}`,
      'content-type': form.contentType,
    },
    payload: form.payload,
  });
  assert.equal(res.statusCode, 201);
  return res.json() as {
    cohortId: string;
    status: string;
    planVersion: number;
    planHash: string;
    newCount: number;
  };
}

test('end-to-end import, group listing, one-time save, plan filtering, re-import preservation, and repeat-save conflict', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildFullApp(pool, t);

  const sem3CohortId = await seedCohort(pool, {
    fieldName: 'Informatyka',
    degree: 'FIRST',
    semester: 3,
    specialization: null,
  });
  const cyCohortId = await seedCohort(pool, {
    fieldName: 'Informatyka',
    degree: 'SECOND',
    semester: 2,
    specialization: 'CY',
  });

  const admin = await createUserWithToken(pool, 'admin@pk.edu.pl', 'lecturer', 'admin');
  const student1 = await createUserWithToken(pool, 'student1@student.pk.edu.pl', 'student');
  const student2 = await createUserWithToken(pool, 'student2@student.pk.edu.pl', 'student');
  const starosta = await createUserWithToken(pool, 'starosta@student.pk.edu.pl', 'student', 'starosta');

  const infContentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const sem3Import = await importFixture(app, admin.token, sem3CohortId, 'inf-zima-2026-2027.xlsx', infContentType);
  const cyImport = await importFixture(app, admin.token, cyCohortId, 'inf-zima-2026-2027.xlsx', infContentType);

  assert.equal(sem3Import.status, 'COMPLETED');
  assert.equal(sem3Import.planVersion, 1);
  assert.ok(sem3Import.planHash.startsWith('sha256:'));
  assert.equal(cyImport.status, 'COMPLETED');
  assert.equal(cyImport.planVersion, 1);

  const beforeChoiceFallback = await app.inject({
    method: 'GET',
    url: '/groups',
    headers: { authorization: `Bearer ${student1.token}` },
  });
  assert.equal(beforeChoiceFallback.statusCode, 400);
  assert.deepEqual(beforeChoiceFallback.json(), { error: 'invalid-input' });

  const sem3GroupsRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${sem3CohortId}`,
    headers: { authorization: `Bearer ${student1.token}` },
  });
  assert.equal(sem3GroupsRes.statusCode, 200);
  const sem3GroupsBody = sem3GroupsRes.json() as { cohortId: string; groups: GroupInfo[] };
  assert.equal(sem3GroupsBody.cohortId, sem3CohortId);

  const gl1 = sem3GroupsBody.groups.find((g) => g.code === 'GL1' && g.kind === 'DEAN');
  const c1 = sem3GroupsBody.groups.find((g) => g.code === 'C1 (GL1+GL2)' && g.kind === 'EXERCISE');
  const j5 = sem3GroupsBody.groups.find((g) => g.code === 'grupa językowa J5 (mieszana)' && g.kind === 'LANGUAGE');
  assert.ok(gl1);
  assert.ok(c1);
  assert.ok(j5);
  assert.equal(gl1.name, 'Grupa dziekańska GL1');
  assert.equal(c1.name, 'Ćwiczenia C1 (GL1+GL2)');
  assert.equal(j5.name, 'Grupa językowa J5 (mieszana)');
  assert.equal(gl1.size, 0);
  assert.equal(gl1.capacity, null);
  assert.equal(gl1.full, false);

  const sem3DeansRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${sem3CohortId}&kind=DEAN`,
    headers: { authorization: `Bearer ${student1.token}` },
  });
  assert.equal(sem3DeansRes.statusCode, 200);
  const sem3Deans = (sem3DeansRes.json() as { groups: GroupInfo[] }).groups;
  assert.ok(sem3Deans.length >= 6);
  assert.ok(sem3Deans.every((g) => g.kind === 'DEAN'));

  const cyGroupsRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${cyCohortId}`,
    headers: { authorization: `Bearer ${starosta.token}` },
  });
  assert.equal(cyGroupsRes.statusCode, 200);
  const cyGroups = (cyGroupsRes.json() as { groups: GroupInfo[] }).groups;
  const cyGl1 = cyGroups.find((g) => g.code === 'CY_GL1' && g.kind === 'DEAN');
  const cyLab12 = cyGroups.find((g) => g.code === 'CY_GL1 + CY_GL2' && g.kind === 'LAB');
  const cyC1 = cyGroups.find((g) => g.code === 'CY_C1' && g.kind === 'EXERCISE');
  assert.ok(cyGl1);
  assert.ok(cyLab12);
  assert.ok(cyC1);
  assert.equal(cyC1.parentGroupId, cyGl1.id);
  assert.equal(cyC1.parentCode, 'CY_GL1');

  const cyByParentRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${cyCohortId}&parentGroupId=${cyGl1.id}`,
    headers: { authorization: `Bearer ${starosta.token}` },
  });
  assert.equal(cyByParentRes.statusCode, 200);
  assert.deepEqual(
    (cyByParentRes.json() as { groups: GroupInfo[] }).groups.map((g) => g.code),
    ['CY_C1'],
  );

  const saveStudent1Res = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student1.token}` },
    payload: {
      cohortId: sem3CohortId,
      deanGroupId: gl1.id,
      labGroupId: null,
      exerciseGroupId: c1.id,
      languageGroupId: j5.id,
    },
  });
  assert.equal(saveStudent1Res.statusCode, 200);
  assert.deepEqual(saveStudent1Res.json(), {
    choice: {
      deanGroup: 'GL1',
      labGroup: null,
      exerciseGroup: 'C1 (GL1+GL2)',
      languageGroup: 'grupa językowa J5 (mieszana)',
    },
    planVersion: sem3Import.planVersion,
    planHash: sem3Import.planHash,
  });

  const student1FallbackGroups = await app.inject({
    method: 'GET',
    url: '/groups',
    headers: { authorization: `Bearer ${student1.token}` },
  });
  assert.equal(student1FallbackGroups.statusCode, 200);
  const fallbackBody = student1FallbackGroups.json() as { cohortId: string; groups: GroupInfo[] };
  assert.equal(fallbackBody.cohortId, sem3CohortId);
  assert.equal(fallbackBody.groups.find((g) => g.id === gl1.id)?.size, 1);
  assert.equal(fallbackBody.groups.find((g) => g.id === c1.id)?.size, 1);
  assert.equal(fallbackBody.groups.find((g) => g.id === j5.id)?.size, 1);
  assert.equal(fallbackBody.groups.find((g) => g.code === 'GL2')?.size, 0);

  const student1MatchedSeries = await pool.query<{
    id: string;
    group_code: string | null;
  }>(
    `SELECT cs.id, sg.code AS group_code
     FROM class_series cs
     LEFT JOIN student_group sg ON sg.id = cs.student_group_id
     WHERE cs.cohort_id = $1
       AND (
         cs.student_group_id IS NULL
         OR cs.student_group_id IN (
           SELECT gm.student_group_id
           FROM group_membership gm
           WHERE gm.user_id = $2
             AND gm.cohort_id = cs.cohort_id
         )
       )`,
    [sem3CohortId, student1.userId],
  );
  const student1ExpectedSeries = await pool.query<{ id: string }>(
    `SELECT id
     FROM class_series
     WHERE cohort_id = $1
       AND (student_group_id IS NULL OR student_group_id = ANY($2::uuid[]))`,
    [sem3CohortId, [gl1.id, c1.id, j5.id]],
  );
  assert.equal(student1MatchedSeries.rows.length, student1ExpectedSeries.rows.length);
  assert.ok(student1MatchedSeries.rows.some((r) => r.group_code === null));
  assert.ok(student1MatchedSeries.rows.some((r) => r.group_code === 'GL1'));
  assert.ok(student1MatchedSeries.rows.some((r) => r.group_code === 'C1 (GL1+GL2)'));
  assert.ok(student1MatchedSeries.rows.some((r) => r.group_code === 'grupa językowa J5 (mieszana)'));
  assert.ok(
    student1MatchedSeries.rows.every((r) =>
      [null, 'GL1', 'C1 (GL1+GL2)', 'grupa językowa J5 (mieszana)'].includes(r.group_code),
    ),
  );

  const student1Occurrences = await pool.query<{ count: string }>(
    `SELECT count(*)
     FROM class_occurrence co
     JOIN class_series cs ON cs.id = co.class_series_id
     WHERE cs.cohort_id = $1
       AND (
         cs.student_group_id IS NULL
         OR cs.student_group_id IN (
           SELECT gm.student_group_id
           FROM group_membership gm
           WHERE gm.user_id = $2
             AND gm.cohort_id = cs.cohort_id
         )
       )`,
    [sem3CohortId, student1.userId],
  );
  assert.ok(Number(student1Occurrences.rows[0].count) > student1MatchedSeries.rows.length);

  const saveStarostaRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${starosta.token}` },
    payload: {
      cohortId: cyCohortId,
      deanGroupId: cyGl1.id,
      labGroupId: cyLab12.id,
      exerciseGroupId: cyC1.id,
      languageGroupId: null,
    },
  });
  assert.equal(saveStarostaRes.statusCode, 200);
  assert.deepEqual(saveStarostaRes.json(), {
    choice: {
      deanGroup: 'CY_GL1',
      labGroup: 'CY_GL1 + CY_GL2',
      exerciseGroup: 'CY_C1',
      languageGroup: null,
    },
    planVersion: cyImport.planVersion,
    planHash: cyImport.planHash,
  });

  const starostaMatchedSeries = await pool.query<{ group_code: string | null }>(
    `SELECT sg.code AS group_code
     FROM class_series cs
     LEFT JOIN student_group sg ON sg.id = cs.student_group_id
     WHERE cs.cohort_id = $1
       AND (
         cs.student_group_id IS NULL
         OR cs.student_group_id IN (
           SELECT gm.student_group_id
           FROM group_membership gm
           WHERE gm.user_id = $2
             AND gm.cohort_id = cs.cohort_id
         )
       )`,
    [cyCohortId, starosta.userId],
  );
  assert.ok(starostaMatchedSeries.rows.some((r) => r.group_code === 'CY_GL1'));
  assert.ok(starostaMatchedSeries.rows.some((r) => r.group_code === 'CY_GL1 + CY_GL2'));
  assert.ok(starostaMatchedSeries.rows.some((r) => r.group_code === 'CY_C1'));
  assert.ok(
    starostaMatchedSeries.rows.every((r) =>
      [null, 'CY_GL1', 'CY_GL1 + CY_GL2', 'CY_C1'].includes(r.group_code),
    ),
  );

  const repeatSameCohortRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student1.token}` },
    payload: {
      cohortId: sem3CohortId,
      deanGroupId: gl1.id,
    },
  });
  assert.equal(repeatSameCohortRes.statusCode, 409);
  assert.deepEqual(repeatSameCohortRes.json(), { error: 'already-chosen' });

  const repeatOtherCohortRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student1.token}` },
    payload: {
      cohortId: cyCohortId,
      deanGroupId: cyGl1.id,
    },
  });
  assert.equal(repeatOtherCohortRes.statusCode, 409);
  assert.deepEqual(repeatOtherCohortRes.json(), { error: 'already-chosen' });

  const repeatStarostaRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${starosta.token}` },
    payload: {
      cohortId: cyCohortId,
      deanGroupId: cyGl1.id,
    },
  });
  assert.equal(repeatStarostaRes.statusCode, 409);
  assert.deepEqual(repeatStarostaRes.json(), { error: 'already-chosen' });

  const sem3Reimport = await importFixture(app, admin.token, sem3CohortId, 'inf-zima-2026-2027.xlsx', infContentType);
  assert.equal(sem3Reimport.planVersion, 2);

  const afterReimportGroups = await app.inject({
    method: 'GET',
    url: '/groups',
    headers: { authorization: `Bearer ${student1.token}` },
  });
  assert.equal(afterReimportGroups.statusCode, 200);
  const afterReimportBody = afterReimportGroups.json() as { groups: GroupInfo[] };
  assert.equal(afterReimportBody.groups.find((g) => g.id === gl1.id)?.size, 1);

  const repeatAfterReimport = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student1.token}` },
    payload: { cohortId: sem3CohortId, deanGroupId: gl1.id },
  });
  assert.equal(repeatAfterReimport.statusCode, 409);
  assert.deepEqual(repeatAfterReimport.json(), { error: 'already-chosen' });

  const saveStudent2Res = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student2.token}` },
    payload: {
      cohortId: sem3CohortId,
      deanGroupId: gl1.id,
    },
  });
  assert.equal(saveStudent2Res.statusCode, 200);
  assert.equal(saveStudent2Res.json().planVersion, 2);
  assert.equal(saveStudent2Res.json().planHash, sem3Reimport.planHash);
});

test('end-to-end validation, Matematyka XLS groups, concurrent save race, missing ids, and role restrictions', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const app = buildFullApp(pool, t);

  const sem3CohortId = await seedCohort(pool, {
    fieldName: 'Informatyka',
    degree: 'FIRST',
    semester: 3,
    specialization: null,
  });
  const cyCohortId = await seedCohort(pool, {
    fieldName: 'Informatyka',
    degree: 'SECOND',
    semester: 2,
    specialization: 'CY',
  });
  const matCohortId = await seedCohort(pool, {
    fieldName: 'Matematyka',
    degree: 'FIRST',
    semester: 3,
    specialization: null,
  });

  const admin = await createUserWithToken(pool, 'admin2@pk.edu.pl', 'lecturer', 'admin');
  const lecturer = await createUserWithToken(pool, 'lecturer@pk.edu.pl', 'lecturer');
  const student = await createUserWithToken(pool, 'student-edge@student.pk.edu.pl', 'student');
  const racer = await createUserWithToken(pool, 'student-race@student.pk.edu.pl', 'student');

  const infContentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  await importFixture(app, admin.token, sem3CohortId, 'inf-zima-2026-2027.xlsx', infContentType);
  await importFixture(app, admin.token, cyCohortId, 'inf-zima-2026-2027.xlsx', infContentType);
  await importFixture(app, admin.token, matCohortId, 'mat-zima-2026-2027.xls', 'application/vnd.ms-excel');

  const matGroupsRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${matCohortId}`,
    headers: { authorization: `Bearer ${lecturer.token}` },
  });
  assert.equal(matGroupsRes.statusCode, 200);
  const matGroups = (matGroupsRes.json() as { groups: GroupInfo[] }).groups;
  assert.ok(matGroups.length >= 1);
  assert.ok(matGroups.every((g) => g.kind === 'DEAN'));

  const lecturerNoCohortRes = await app.inject({
    method: 'GET',
    url: '/groups',
    headers: { authorization: `Bearer ${lecturer.token}` },
  });
  assert.equal(lecturerNoCohortRes.statusCode, 400);
  assert.deepEqual(lecturerNoCohortRes.json(), { error: 'invalid-input' });

  const missingCohortRes = await app.inject({
    method: 'GET',
    url: `/groups?cohortId=${MISSING_UUID}`,
    headers: { authorization: `Bearer ${student.token}` },
  });
  assert.equal(missingCohortRes.statusCode, 404);
  assert.deepEqual(missingCohortRes.json(), { error: 'not-found' });

  const sem3Groups = (
    (
      await app.inject({
        method: 'GET',
        url: `/groups?cohortId=${sem3CohortId}`,
        headers: { authorization: `Bearer ${student.token}` },
      })
    ).json() as { groups: GroupInfo[] }
  ).groups;
  const cyGroups = (
    (
      await app.inject({
        method: 'GET',
        url: `/groups?cohortId=${cyCohortId}`,
        headers: { authorization: `Bearer ${student.token}` },
      })
    ).json() as { groups: GroupInfo[] }
  ).groups;

  const sem3Gl1 = sem3Groups.find((g) => g.code === 'GL1' && g.kind === 'DEAN')!;
  const sem3C1 = sem3Groups.find((g) => g.code === 'C1 (GL1+GL2)' && g.kind === 'EXERCISE')!;
  const cyGl1 = cyGroups.find((g) => g.code === 'CY_GL1' && g.kind === 'DEAN')!;
  const cyLab12 = cyGroups.find((g) => g.code === 'CY_GL1 + CY_GL2' && g.kind === 'LAB')!;
  const cyC1 = cyGroups.find((g) => g.code === 'CY_C1' && g.kind === 'EXERCISE')!;
  const cyC2 = cyGroups.find((g) => g.code === 'CY_C2' && g.kind === 'EXERCISE')!;

  const invalidCases: Array<{ label: string; payload: Record<string, unknown> }> = [
    {
      label: 'cross-cohort dean group',
      payload: { cohortId: cyCohortId, deanGroupId: sem3Gl1.id },
    },
    {
      label: 'cross-cohort exercise subgroup',
      payload: { cohortId: cyCohortId, deanGroupId: cyGl1.id, exerciseGroupId: sem3C1.id },
    },
    {
      label: 'wrong kind for labGroupId',
      payload: { cohortId: cyCohortId, deanGroupId: cyGl1.id, labGroupId: cyC1.id },
    },
    {
      label: 'wrong kind for deanGroupId',
      payload: { cohortId: cyCohortId, deanGroupId: cyC1.id },
    },
    {
      label: 'wrong parent dean group for exerciseGroupId',
      payload: { cohortId: cyCohortId, deanGroupId: cyGl1.id, exerciseGroupId: cyC2.id },
    },
  ];

  for (const testCase of invalidCases) {
    const res = await app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${student.token}` },
      payload: testCase.payload,
    });
    assert.equal(res.statusCode, 400, testCase.label);
    assert.deepEqual(res.json(), { error: 'invalid-input' }, testCase.label);
  }

  const missingGroupRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student.token}` },
    payload: {
      cohortId: cyCohortId,
      deanGroupId: cyGl1.id,
      labGroupId: MISSING_UUID,
    },
  });
  assert.equal(missingGroupRes.statusCode, 404);
  assert.deepEqual(missingGroupRes.json(), { error: 'not-found' });

  const missingCohortSaveRes = await app.inject({
    method: 'PUT',
    url: '/users/me/groups',
    headers: { authorization: `Bearer ${student.token}` },
    payload: {
      cohortId: MISSING_UUID,
      deanGroupId: cyGl1.id,
    },
  });
  assert.equal(missingCohortSaveRes.statusCode, 404);
  assert.deepEqual(missingCohortSaveRes.json(), { error: 'not-found' });

  for (const token of [lecturer.token, admin.token]) {
    const forbiddenRes = await app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${token}` },
      payload: {
        cohortId: cyCohortId,
        deanGroupId: cyGl1.id,
      },
    });
    assert.equal(forbiddenRes.statusCode, 403);
    assert.deepEqual(forbiddenRes.json(), { error: 'forbidden' });
  }

  const { rowCount: failedMemberships } = await pool.query(
    'SELECT 1 FROM group_membership WHERE user_id = $1',
    [student.userId],
  );
  assert.equal(failedMemberships, 0);

  const [raceA, raceB] = await Promise.all([
    app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${racer.token}` },
      payload: {
        cohortId: cyCohortId,
        deanGroupId: cyGl1.id,
        labGroupId: cyLab12.id,
        exerciseGroupId: cyC1.id,
      },
    }),
    app.inject({
      method: 'PUT',
      url: '/users/me/groups',
      headers: { authorization: `Bearer ${racer.token}` },
      payload: {
        cohortId: sem3CohortId,
        deanGroupId: sem3Gl1.id,
      },
    }),
  ]);

  const raceStatuses = [raceA.statusCode, raceB.statusCode].sort((a, b) => a - b);
  assert.deepEqual(raceStatuses, [200, 409]);
  const conflictRes = raceA.statusCode === 409 ? raceA : raceB;
  assert.deepEqual(conflictRes.json(), { error: 'already-chosen' });
});
