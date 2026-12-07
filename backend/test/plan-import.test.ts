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
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'src', 'fixtures', 'plans');

function buildMultipartBody(fields: Record<string, string>, file?: { field: string; filename: string; contentType: string; data: Buffer }) {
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

  if (file) {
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

async function seedCohort(pool: Pool): Promise<string> {
  const faculty = await pool.query<{ id: string }>(
    `INSERT INTO faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki')
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
  );
  const field = await pool.query<{ id: string }>(
    `INSERT INTO field_of_study (faculty_id, name, degree, study_mode)
     VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME')
     ON CONFLICT (faculty_id, name, degree, study_mode) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [faculty.rows[0].id],
  );
  const cohort = await pool.query<{ id: string }>(
    `INSERT INTO cohort (field_of_study_id, academic_year, semester, specialization)
     VALUES ($1, '2026/2027', 3, NULL)
     RETURNING id`,
    [field.rows[0].id],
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
    {
      field: 'file',
      filename: 'inf-zima-2026-2027.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: xlsxBuf,
    },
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

test('POST /imports/xlsx imports Informatyka XLSX for admin and saves plan, groups, subjects, rooms and lecturers', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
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
    {
      field: 'file',
      filename: 'inf-zima-2026-2027.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: xlsxBuf,
    },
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

  const body = res.json();
  assert.equal(body.cohortId, cohortId);
  assert.equal(body.status, 'COMPLETED');
  assert.equal(body.fileName, 'inf-zima-2026-2027.xlsx');
  assert.equal(body.planVersion, 1);
  assert.ok(body.newCount > 50);
  assert.deepEqual(body.report.errors, []);
  assert.deepEqual(body.report.warnings, []);

  const seriesCount = await pool.query<{ count: string }>('SELECT count(*) FROM class_series WHERE cohort_id = $1', [cohortId]);
  const occCount = await pool.query<{ count: string }>('SELECT count(*) FROM class_occurrence');
  const groupCount = await pool.query<{ count: string }>('SELECT count(*) FROM student_group WHERE cohort_id = $1', [cohortId]);
  const subjectCount = await pool.query<{ count: string }>('SELECT count(*) FROM subject');
  const roomCount = await pool.query<{ count: string }>('SELECT count(*) FROM room');
  const lecturerCount = await pool.query<{ count: string }>('SELECT count(*) FROM lecturer');

  assert.equal(Number(seriesCount.rows[0].count), body.newCount);
  assert.ok(Number(occCount.rows[0].count) > body.newCount);
  assert.ok(Number(groupCount.rows[0].count) > 0);
  assert.ok(Number(subjectCount.rows[0].count) > 0);
  assert.ok(Number(roomCount.rows[0].count) > 0);
  assert.ok(Number(lecturerCount.rows[0].count) > 0);
});

test('POST /imports/xlsx imports Matematyka XLS files in MAT format', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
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

  for (const fileName of ['mat-zima-2026-2027.xls', 'mat-stosowana-2026-2027.xls']) {
    const xlsBuf = fs.readFileSync(path.join(FIXTURES_DIR, fileName));
    const form = buildMultipartBody(
      { cohortId },
      {
        field: 'file',
        filename: fileName,
        contentType: 'application/vnd.ms-excel',
        data: xlsBuf,
      },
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
    assert.ok(body.newCount > 20, fileName);
  }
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
      'Analiza — W\ndr Jan Kowalski\nGL1\n08:15–09:45 · s. 204\nco tydz.',
    ],
    [
      'WTOREK',
      '10:00-11:30',
      'Fizyka — L\ndr Anna Nowak\nL1\n10:00–11:30\nco tydz.',
    ],
  ]);

  const form = buildMultipartBody(
    { cohortId },
    {
      field: 'file',
      filename: 'partial.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: buf,
    },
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

test('POST /imports/xlsx replaces the old plan on a second import of the same cohort', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const cohortId = await seedCohort(pool);
  const admin = await createUserWithToken(pool, 'admin4@pk.edu.pl', 'lecturer', 'admin');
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
      'Stary Przedmiot — W\ndr Jan Kowalski\nGL1\n08:15–09:45 · s. 101\nco tydz.',
    ],
  ]);

  const secondBuf = buildXlsxBuffer([
    ['Wydział Informatyki i Matematyki'],
    [],
    ['Dzień', 'Godzina', 'GL1'],
    [
      'WTOREK',
      '10:00-11:30',
      'Nowy Przedmiot — L\ndr Anna Nowak\nL1\n10:00–11:30 · s. 202\nco tydz.',
    ],
  ]);

  const firstForm = buildMultipartBody(
    { cohortId },
    {
      field: 'file',
      filename: 'v1.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: firstBuf,
    },
  );
  const secondForm = buildMultipartBody(
    { cohortId },
    {
      field: 'file',
      filename: 'v2.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: secondBuf,
    },
  );

  const res1 = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': firstForm.contentType },
    payload: firstForm.payload,
  });
  assert.equal(res1.statusCode, 201);
  assert.equal(res1.json().planVersion, 1);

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
});

test('POST /imports/xlsx returns 400, 404, and 422 for invalid inputs', async (t) => {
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
      'Analiza — W\ndr Jan Kowalski\nGL1\n08:15–09:45 · s. 204\nco tydz.',
    ],
  ]);

  const badCohortForm = buildMultipartBody(
    { cohortId: 'not-a-uuid' },
    {
      field: 'file',
      filename: 'plan.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: validBuf,
    },
  );
  const badCohortRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': badCohortForm.contentType },
    payload: badCohortForm.payload,
  });
  assert.equal(badCohortRes.statusCode, 400);

  const missingCohortForm = buildMultipartBody(
    { cohortId: '00000000-0000-4000-8000-000000000099' },
    {
      field: 'file',
      filename: 'plan.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: validBuf,
    },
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
    {
      field: 'file',
      filename: 'plan.pdf',
      contentType: 'application/pdf',
      data: Buffer.from('%PDF-1.4'),
    },
  );
  const badExtRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${admin.token}`, 'content-type': badExtForm.contentType },
    payload: badExtForm.payload,
  });
  assert.equal(badExtRes.statusCode, 422);
});
