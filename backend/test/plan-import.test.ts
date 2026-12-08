import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';
import * as XLSX from 'xlsx';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { hashPassword } from '../src/accounts/password.ts';
import { buildApp } from '../src/app.ts';
import { createPlanImportRepo } from '../src/imports/import-repo.ts';
import { MAX_XLSX_UPLOAD_BYTES } from '../src/imports/routes.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'src', 'fixtures', 'plans');

function buildMultipartBody(
  fields: Record<string, string>,
  files: Array<{ field: string; filename: string; contentType: string; data: Buffer }> = [],
) {
  const boundary = '----thegoodplanner-test-boundary';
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

function buildXlsxBuffer(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Plan');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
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

test('POST /imports/xlsx returns 401 without token and 403 for student, starosta and lecturer', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  const student = await createUserWithToken(pool, 'student1@student.pk.edu.pl', 'student');
  const starosta = await createUserWithToken(pool, 'starosta1@student.pk.edu.pl', 'student', 'starosta');
  const lecturer = await createUserWithToken(pool, 'lecturer1@pk.edu.pl', 'lecturer');

  const xlsxBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));
  const form = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'inf-zima-2026-2027.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: xlsxBuf,
      },
    ],
  );

  const unauth = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { 'content-type': form.contentType },
    payload: form.payload,
  });
  assert.equal(unauth.statusCode, 401);

  for (const [label, token] of [
    ['student', student.token],
    ['starosta', starosta.token],
    ['lecturer', lecturer.token],
  ] as const) {
    const res = await app.inject({
      method: 'POST',
      url: '/imports/xlsx',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': form.contentType,
      },
      payload: form.payload,
    });
    assert.equal(res.statusCode, 403, `${label} should receive 403`);
    assert.deepEqual(res.json(), { error: 'forbidden' });
  }

  const imports = await pool.query('SELECT id FROM plan_import');
  assert.equal(imports.rowCount, 0);
});

test('POST /imports/xlsx imports Informatyka XLSX scoped to the target cohort with security headers, group kinds, and exact selected dates', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool, {
    fieldName: 'Informatyka',
    degree: 'FIRST',
    semester: 3,
    specialization: null,
  });
  const admin = await createUserWithToken(pool, 'admin1@pk.edu.pl', 'lecturer', 'admin');
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  const xlsxBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));
  const form = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'inf-zima-2026-2027.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: xlsxBuf,
      },
    ],
  );

  const res = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: {
      authorization: `Bearer ${admin.token}`,
      'content-type': form.contentType,
    },
    payload: form.payload,
  });

  assert.equal(res.statusCode, 201);
  assert.equal(res.headers['x-plan-version'], '1');
  assert.ok(typeof res.headers['x-plan-hash'] === 'string' && res.headers['x-plan-hash'].startsWith('sha256:'));
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['content-security-policy'], "default-src 'none'; frame-ancestors 'none'");
  assert.equal(res.headers['referrer-policy'], 'no-referrer');
  assert.equal(res.headers['strict-transport-security'], 'max-age=31536000');
  assert.equal(res.headers['cache-control'], 'no-store');

  const body = res.json();
  assert.equal(body.cohortId, cohortId);
  assert.equal(body.status, 'COMPLETED');
  assert.equal(body.fileName, 'inf-zima-2026-2027.xlsx');
  assert.equal(body.planVersion, 1);
  assert.equal(body.newCount, 66);
  assert.deepEqual(body.report.errors, []);
  assert.deepEqual(body.report.warnings, []);

  const seriesCount = await pool.query<{ count: string }>('SELECT count(*) FROM class_series WHERE cohort_id = $1', [cohortId]);
  const occCount = await pool.query<{ count: string }>('SELECT count(*) FROM class_occurrence');
  const groups = await pool.query<{ code: string; kind: string; parent_group_id: string | null }>(
    'SELECT code, kind::text, parent_group_id FROM student_group WHERE cohort_id = $1',
    [cohortId],
  );
  const subjectCount = await pool.query<{ count: string }>('SELECT count(*) FROM subject');
  const roomCount = await pool.query<{ count: string }>('SELECT count(*) FROM room');
  const lecturerCount = await pool.query<{ count: string }>('SELECT count(*) FROM lecturer');

  assert.equal(Number(seriesCount.rows[0].count), 66);
  assert.ok(Number(occCount.rows[0].count) > 66);
  assert.ok(groups.rows.some((g) => g.kind === 'LANGUAGE'));
  assert.ok(groups.rows.some((g) => g.kind === 'ELECTIVE'));
  assert.ok(!groups.rows.some((g) => g.code.includes('cały rocznik') || g.code.includes('wskazani uczestnicy')));
  const wholeCohortSeries = await pool.query<{ count: string }>(
    'SELECT count(*) FROM class_series WHERE cohort_id = $1 AND student_group_id IS NULL',
    [cohortId],
  );
  assert.ok(Number(wholeCohortSeries.rows[0].count) > 0);
  assert.ok(Number(subjectCount.rows[0].count) > 0);
  assert.ok(Number(roomCount.rows[0].count) > 0);
  assert.ok(Number(lecturerCount.rows[0].count) > 0);

  const selectedDateOcc = await pool.query<{ count: string }>(
    `SELECT count(*) FROM class_occurrence co
     JOIN class_series cs ON cs.id = co.class_series_id
     WHERE cs.cohort_id = $1
       AND cs.recurrence = 'SELECTED_DATES'
       AND cs.recurrence_note = '14.10, 28.10, 09.12, 20.01, 28.01, 02.02'`,
    [cohortId],
  );
  assert.equal(Number(selectedDateOcc.rows[0].count), 6);
});

test('POST /imports/xlsx imports Matematyka XLS files for matching cohorts with normalized rooms and lecturer names', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const matCohortId = await seedCohort(pool, {
    fieldName: 'Matematyka',
    degree: 'FIRST',
    semester: 3,
    specialization: null,
  });
  const matStosCohortId = await seedCohort(pool, {
    fieldName: 'Matematyka Stosowana',
    degree: 'FIRST',
    semester: 3,
    specialization: null,
  });
  const admin = await createUserWithToken(pool, 'admin2@pk.edu.pl', 'lecturer', 'admin');
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  for (const [fileName, targetCohortId, expectedCount] of [
    ['mat-zima-2026-2027.xls', matCohortId, 13],
    ['mat-stosowana-2026-2027.xls', matStosCohortId, 30],
  ] as const) {
    const xlsBuf = fs.readFileSync(path.join(FIXTURES_DIR, fileName));
    const form = buildMultipartBody(
      { cohortId: targetCohortId },
      [
        {
          field: 'file',
          filename: fileName,
          contentType: 'application/vnd.ms-excel',
          data: xlsBuf,
        },
      ],
    );

    const res = await app.inject({
      method: 'POST',
      url: '/imports/xlsx',
      headers: {
        authorization: `Bearer ${admin.token}`,
        'content-type': form.contentType,
      },
      payload: form.payload,
    });

    assert.equal(res.statusCode, 201, fileName);
    const body = res.json();
    assert.equal(body.status, 'COMPLETED');
    assert.equal(body.newCount, expectedCount, fileName);
    assert.deepEqual(body.report.errors, []);
  }

  const rooms = await pool.query<{ code: string }>('SELECT code FROM room');
  assert.ok(rooms.rows.every((r) => !r.code.startsWith('s. ')));

  const lecturers = await pool.query<{ first_name: string; last_name: string }>(
    'SELECT first_name, last_name FROM lecturer',
  );
  assert.ok(lecturers.rows.every((l) => !['hab.', 'prof.', 'inż.', 'dr', 'mgr'].includes(l.first_name)));
});

test('POST /imports/xlsx saves valid rows and reports row errors when a file has invalid rows', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
  const admin = await createUserWithToken(pool, 'admin3@pk.edu.pl', 'lecturer', 'admin');
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  const buf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Analiza — W\nKowalski Jan\nGL1\n08:15–09:45 · s. 204\nco tydz.',
    ],
    [
      'WTOREK',
      '10:00-11:30',
      'Fizyka — L\nNowak Anna\nL1\n10:00–11:30\nco tydz.',
    ],
  ]);

  const form = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'partial.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: buf,
      },
    ],
  );

  const res = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: {
      authorization: `Bearer ${admin.token}`,
      'content-type': form.contentType,
    },
    payload: form.payload,
  });

  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.equal(body.newCount, 1);
  assert.equal(body.report.errors.length, 1);
  assert.match(body.report.errors[0], /^w\. 5 · Brak sali/);

  const saved = await pool.query<{ name: string }>(
    `SELECT s.name FROM class_series cs
     JOIN subject s ON s.id = cs.subject_id
     WHERE cs.cohort_id = $1`,
    [cohortId],
  );
  assert.deepEqual(saved.rows.map((r) => r.name), ['Analiza']);
});

test('POST /imports/xlsx preserves existing plan when a subsequent file has zero valid entries', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
  const admin = await createUserWithToken(pool, 'admin-zero@pk.edu.pl', 'lecturer', 'admin');
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  const validBuf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Analiza — W\nKowalski Jan\nGL1\n08:15–09:45 · s. 204\nco tydz.',
    ],
  ]);
  const validForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'valid.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: validBuf,
      },
    ],
  );

  const firstRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': validForm.contentType },
    payload: validForm.payload,
  });
  assert.equal(firstRes.statusCode, 201);
  assert.equal(firstRes.json().planVersion, 1);

  const allBrokenBuf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Fizyka — L\nNowak Anna\nL1\n10:00–11:30\nco tydz.',
    ],
  ]);
  const brokenForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'broken.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: allBrokenBuf,
      },
    ],
  );

  const brokenRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': brokenForm.contentType },
    payload: brokenForm.payload,
  });
  assert.equal(brokenRes.statusCode, 201);
  const brokenBody = brokenRes.json();
  assert.equal(brokenBody.status, 'ERROR');
  assert.equal(brokenBody.newCount, 0);
  assert.equal(brokenBody.planVersion, 1);
  assert.equal(brokenBody.report.errors.length, 1);

  const saved = await pool.query<{ name: string }>(
    `SELECT s.name FROM class_series cs
     JOIN subject s ON s.id = cs.subject_id
     WHERE cs.cohort_id = $1`,
    [cohortId],
  );
  assert.deepEqual(saved.rows.map((r) => r.name), ['Analiza']);
});

test('POST /imports/xlsx replaces the old plan on a second import while keeping student groups and memberships', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
  const admin = await createUserWithToken(pool, 'admin4@pk.edu.pl', 'lecturer', 'admin');
  const student = await createUserWithToken(pool, 'student-keep@student.pk.edu.pl', 'student');
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  const firstBuf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Stary Przedmiot — W\nKowalski Jan\nGL1\n08:15–09:45 · s. 101\nco tydz.',
    ],
  ]);

  const secondBuf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'WTOREK',
      '10:00-11:30',
      'Nowy Przedmiot — L\nNowak Anna\nL1\n10:00–11:30 · s. 202\nco tydz.',
    ],
  ]);

  const firstForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'v1.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: firstBuf,
      },
    ],
  );
  const secondForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'v2.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: secondBuf,
      },
    ],
  );

  const res1 = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': firstForm.contentType },
    payload: firstForm.payload,
  });
  assert.equal(res1.statusCode, 201);
  assert.equal(res1.json().planVersion, 1);

  const gl1 = await pool.query<{ id: string }>(
    `SELECT id FROM student_group WHERE cohort_id = $1 AND code = 'GL1'`,
    [cohortId],
  );
  await pool.query(
    `INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind)
     VALUES ($1, $2, $3, 'DEAN')`,
    [student.userId, gl1.rows[0].id, cohortId],
  );

  const res2 = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': secondForm.contentType },
    payload: secondForm.payload,
  });
  assert.equal(res2.statusCode, 201);
  assert.equal(res2.json().planVersion, 2);
  assert.equal(res2.headers['x-plan-version'], '2');

  const saved = await pool.query<{ name: string }>(
    `SELECT s.name FROM class_series cs
     JOIN subject s ON s.id = cs.subject_id
     WHERE cs.cohort_id = $1`,
    [cohortId],
  );
  assert.deepEqual(saved.rows.map((r) => r.name), ['Nowy Przedmiot']);

  const memberships = await pool.query<{ student_group_id: string }>(
    'SELECT student_group_id FROM group_membership WHERE user_id = $1 AND cohort_id = $2',
    [student.userId, cohortId],
  );
  assert.equal(memberships.rows.length, 1);
  assert.equal(memberships.rows[0].student_group_id, gl1.rows[0].id);
});

test('POST /imports/xlsx returns 400, 404, 413, and 422 for invalid inputs, cohort mismatches, and oversized files', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
  const admin = await createUserWithToken(pool, 'admin5@pk.edu.pl', 'lecturer', 'admin');
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    mailer,
    verification,
    planImports: createPlanImportRepo(pool),
  });
  t.after(() => app.close());

  const validBuf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'PONIEDZIAŁEK',
      '08:15-09:45',
      'Analiza — W\nKowalski Jan\nGL1\n08:15–09:45 · s. 204\nco tydz.',
    ],
  ]);

  const badCohortForm = buildMultipartBody(
    { cohortId: 'not-a-uuid' },
    [
      {
        field: 'file',
        filename: 'plan.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: validBuf,
      },
    ],
  );
  const badCohortRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': badCohortForm.contentType },
    payload: badCohortForm.payload,
  });
  assert.equal(badCohortRes.statusCode, 400);

  const emptyNameForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: '',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: validBuf,
      },
    ],
  );
  const emptyNameRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': emptyNameForm.contentType },
    payload: emptyNameForm.payload,
  });
  assert.equal(emptyNameRes.statusCode, 400);

  const twoFilesForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'a.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: validBuf,
      },
      {
        field: 'extra',
        filename: 'b.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: validBuf,
      },
    ],
  );
  const twoFilesRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': twoFilesForm.contentType },
    payload: twoFilesForm.payload,
  });
  assert.equal(twoFilesRes.statusCode, 400);
  assert.deepEqual(twoFilesRes.json(), { error: 'invalid-input' });

  const missingCohortForm = buildMultipartBody(
    { cohortId: '00000000-0000-4000-8000-000000000099' },
    [
      {
        field: 'file',
        filename: 'plan.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: validBuf,
      },
    ],
  );
  const missingCohortRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': missingCohortForm.contentType },
    payload: missingCohortForm.payload,
  });
  assert.equal(missingCohortRes.statusCode, 404);

  const badExtForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'plan.pdf',
        contentType: 'application/pdf',
        data: Buffer.from('%PDF-1.4'),
      },
    ],
  );
  const badExtRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': badExtForm.contentType },
    payload: badExtForm.payload,
  });
  assert.equal(badExtRes.statusCode, 422);

  const fakeXlsxForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'fake.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: Buffer.from('<html>not a zip</html>'),
      },
    ],
  );
  const fakeXlsxRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': fakeXlsxForm.contentType },
    payload: fakeXlsxForm.payload,
  });
  assert.equal(fakeXlsxRes.statusCode, 422);
  assert.deepEqual(fakeXlsxRes.json(), { error: 'invalid-xlsx' });

  const matBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'mat-zima-2026-2027.xls'));
  const mismatchForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'mat-zima-2026-2027.xls',
        contentType: 'application/vnd.ms-excel',
        data: matBuf,
      },
    ],
  );
  const mismatchRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': mismatchForm.contentType },
    payload: mismatchForm.payload,
  });
  assert.equal(mismatchRes.statusCode, 422);
  assert.deepEqual(mismatchRes.json(), { error: 'invalid-xlsx' });

  const oversizedForm = buildMultipartBody(
    { cohortId },
    [
      {
        field: 'file',
        filename: 'huge.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: Buffer.alloc(MAX_XLSX_UPLOAD_BYTES + 1024, 0x50),
      },
    ],
  );
  const oversizedRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': oversizedForm.contentType },
    payload: oversizedForm.payload,
  });
  assert.equal(oversizedRes.statusCode, 413);
  assert.deepEqual(oversizedRes.json(), { error: 'file-too-large' });
});
