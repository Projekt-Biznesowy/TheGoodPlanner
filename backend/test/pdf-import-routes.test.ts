import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { hashPassword } from '../src/accounts/password.ts';
import { buildApp } from '../src/app.ts';
import { loadPdfReaderConfig, type PdfReaderConfig } from '../src/config.ts';
import { createPlanImportRepo } from '../src/imports/import-repo.ts';
import { mapReaderOutput } from '../src/imports/pdf-reader-map.ts';
import { MAX_CONCURRENT_PDF_READERS, MAX_IMPORT_FILE_BYTES } from '../src/imports/routes.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { buildEmptyPagePdf, buildTextPdf } from './support/pdf-files.ts';
import { readerSkipReason } from './support/pdf-reader.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { assignRole } from './support/groups.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

const FIXTURES = path.resolve(import.meta.dirname, '..', 'pdf-reader', 'tests', 'fixtures');
const readerConfig = loadPdfReaderConfig();
const skipWithoutPython = readerSkipReason(readerConfig.pythonPath);

const READER_SCRIPT = path.resolve(import.meta.dirname, '..', 'pdf-reader', 'read_pdf.py');
const IMF = readFileSync(path.join(FIXTURES, 'imf-ft-1.pdf'));
const CARDS = readFileSync(path.join(FIXTURES, 'inf-st-fkplaner.pdf'));

interface UploadFile {
  filename: string;
  data: Buffer;
  field?: string;
}

function multipart(fields: Record<string, string>, files: UploadFile[]) {
  const boundary = '----thegoodplanner-pdf-test-boundary';
  const chunks: Buffer[] = [];
  for (const [key, value] of Object.entries(fields)) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`));
  }
  for (const file of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field ?? 'file'}"; filename="${file.filename}"\r\nContent-Type: application/pdf\r\n\r\n`,
      ),
    );
    chunks.push(file.data, Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { contentType: `multipart/form-data; boundary=${boundary}`, payload: Buffer.concat(chunks) };
}

async function seedCohort(pool: Pool): Promise<string> {
  const faculty = await pool.query<{ id: string }>(
    "INSERT INTO faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki') RETURNING id",
  );
  const field = await pool.query<{ id: string }>(
    "INSERT INTO field_of_study (faculty_id, name, degree, study_mode) VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME') RETURNING id",
    [faculty.rows[0].id],
  );
  const cohort = await pool.query<{ id: string }>(
    "INSERT INTO cohort (field_of_study_id, academic_year, semester) VALUES ($1, '2026/2027', 3) RETURNING id",
    [field.rows[0].id],
  );
  return cohort.rows[0].id;
}

async function createUserWithToken(
  pool: Pool,
  email: string,
  baseRole: 'student' | 'lecturer',
  assignmentRole?: 'starosta' | 'admin',
): Promise<string> {
  const passwordHash = await hashPassword('TestPassword123!');
  const user = await pool.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role, email_verified_at)
     VALUES ($1, $2, $3, now()) RETURNING id`,
    [email, passwordHash, baseRole],
  );
  if (assignmentRole) await assignRole(pool, user.rows[0].id, assignmentRole);
  const token = await createPgSessionStore(pool).issue(user.rows[0].id, { passwordHash });
  if (!token) throw new Error('Failed to issue test session token');
  return token;
}

async function setup(t: Parameters<typeof createMigratedTestDatabase>[0], pdfReader: PdfReaderConfig = readerConfig) {
  const { pool } = await createMigratedTestDatabase(t);
  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: pool,
    sessionStore: createPgSessionStore(pool),
    accounts: createAccountsRepo(pool),
    planImports: createPlanImportRepo(pool),
    pdfReader,
    mailer,
    verification,
  });
  t.after(() => app.close());
  const cohortId = await seedCohort(pool);
  const adminToken = await createUserWithToken(pool, 'admin@pk.edu.pl', 'lecturer', 'admin');

  async function upload(
    token: string | null,
    fields: Record<string, string | undefined>,
    files: UploadFile[],
  ) {
    const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Record<string, string>;
    const form = multipart(defined, files);
    return app.inject({
      method: 'POST',
      url: '/imports/pdf',
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        'content-type': form.contentType,
      },
      payload: form.payload,
    });
  }

  async function planState() {
    const cohort = await pool.query<{ plan_version: number; plan_hash: string | null }>(
      'SELECT plan_version, plan_hash FROM cohort WHERE id = $1',
      [cohortId],
    );
    const series = await pool.query<{ count: string }>('SELECT count(*) FROM class_series WHERE cohort_id = $1', [cohortId]);
    return { version: cohort.rows[0].plan_version, hash: cohort.rows[0].plan_hash, series: Number(series.rows[0].count) };
  }

  async function importRows() {
    const rows = await pool.query<{ status: string }>('SELECT status FROM plan_import WHERE cohort_id = $1', [cohortId]);
    return rows.rows.map((row) => row.status);
  }

  async function seedPlan() {
    const admin = await pool.query<{ id: string }>("SELECT id FROM app_user WHERE email = 'admin@pk.edu.pl'");
    const parsed = mapReaderOutput({
      layout: 'grid',
      error: null,
      warnings: [],
      classes: [
        {
          file: 'seed.pdf',
          page: 1,
          day: 'mon',
          start: '10:30',
          end: '12:00',
          subject: 'Algebra',
          kind: 'lecture',
          group: null,
          room: 'F101',
          lecturer: 'ABc',
          week: null,
        },
      ],
    });
    await createPlanImportRepo(pool).importPlan({
      cohortId,
      uploadedBy: admin.rows[0].id,
      fileName: 'seed.pdf',
      fileBuffer: Buffer.from('%PDF-seed'),
      parsed,
    });
    const state = await planState();
    assert.equal(state.series, 1);
    return state;
  }

  return { pool, app, cohortId, adminToken, upload, planState, importRows, seedPlan };
}

test('admin imports the IMF grid pdf into 15 classes with an xlsx-shaped report and a bumped plan version', { skip: skipWithoutPython }, async (t) => {
  const { pool, cohortId, adminToken, upload, planState } = await setup(t);
  const before = await planState();

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.equal(body.status, 'COMPLETED');
  assert.equal(body.cohortId, cohortId);
  assert.equal(body.fileName, 'imf-ft-1.pdf');
  assert.equal(body.fileSize, IMF.length);
  assert.equal(body.fileSha256, createHash('sha256').update(IMF).digest('hex'));
  assert.equal(body.newCount, 15);
  assert.deepEqual(body.report.errors, []);
  assert.deepEqual(body.report.warnings, []);
  assert.equal(body.planVersion, before.version + 1);
  assert.equal(res.headers['x-plan-version'], String(body.planVersion));
  assert.ok(body.planHash.startsWith('sha256:'));
  assert.equal((await planState()).series, 15);
  const types = await pool.query<{ class_type: string; count: string }>(
    'SELECT class_type, count(*) FROM class_series WHERE cohort_id = $1 GROUP BY class_type ORDER BY class_type::text',
    [cohortId],
  );
  assert.deepEqual(
    types.rows.map((row) => [row.class_type, Number(row.count)]),
    [
      ['EXERCISE', 2],
      ['LAB', 5],
      ['LANGUAGE', 1],
      ['LECTURE', 7],
    ],
  );
});

test('several card pdfs in one request are saved as one plan with week A and week B mapped', { skip: skipWithoutPython }, async (t) => {
  const { pool, cohortId, adminToken, upload, planState } = await setup(t);
  const tuesday = buildTextPdf(['Wtorek', '10:00-11:30', 'Algebra - W', 's. 12', 'Kowalski Jan', 'Tydzień B']);

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [
    { filename: 'pon.pdf', data: CARDS },
    { filename: 'wt.pdf', data: tuesday },
  ]);

  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.equal(body.status, 'COMPLETED');
  assert.equal(body.newCount, 9);
  assert.equal(body.fileName, 'pon.pdf, wt.pdf');
  assert.equal(body.fileSize, CARDS.length + tuesday.length);
  assert.equal(body.fileSha256, createHash('sha256').update(Buffer.concat([CARDS, tuesday])).digest('hex'));
  assert.equal((await planState()).series, 9);
  const recurrences = await pool.query<{ weekday: number; recurrence: string }>(
    'SELECT weekday, recurrence FROM class_series WHERE cohort_id = $1 AND recurrence <> $2 ORDER BY weekday',
    [cohortId, 'WEEKLY'],
  );
  assert.deepEqual(
    recurrences.rows.map((row) => [row.weekday, row.recurrence]),
    [
      [1, 'WEEK_A'],
      [2, 'WEEK_B'],
    ],
  );
});

test('a second pdf import replaces the first plan and bumps the version again', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload, planState } = await setup(t);
  await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [{ filename: 'pon.pdf', data: CARDS }]);

  assert.equal(res.statusCode, 201);
  assert.equal(res.json().planVersion, 2);
  assert.equal((await planState()).series, 8);
});

test('a pdf without a text layer gives 422 pdf-no-text-layer and leaves the plan unchanged', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload, planState, importRows, seedPlan } = await setup(t);
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'scan.pdf', data: buildEmptyPagePdf() }]);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.json(), { error: 'pdf-no-text-layer' });
  assert.deepEqual(await planState(), before);
  assert.deepEqual(await importRows(), ['COMPLETED']);
});

test('a card print sent as grid gives 422 pdf-unknown-layout and leaves the plan unchanged', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t);
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'pon.pdf', data: CARDS }]);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.json(), { error: 'pdf-unknown-layout' });
  assert.deepEqual(await planState(), before);
});

test('an unknown layout value gives 400 invalid-input and leaves the plan unchanged', async (t) => {
  const { cohortId, adminToken, upload, planState } = await setup(t);
  const before = await planState();

  const res = await upload(adminToken, { cohortId, layout: 'table' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.json(), { error: 'invalid-input' });
  assert.deepEqual(await planState(), before);
});

test('a missing layout gives 400 invalid-input', async (t) => {
  const { cohortId, adminToken, upload } = await setup(t);

  const res = await upload(adminToken, { cohortId }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  assert.equal(res.statusCode, 400);
});

test('grid with two files gives 400 invalid-input', async (t) => {
  const { cohortId, adminToken, upload } = await setup(t);

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [
    { filename: 'a.pdf', data: IMF },
    { filename: 'b.pdf', data: IMF },
  ]);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.json(), { error: 'invalid-input' });
});

test('cards with eight files gives 400 invalid-input', async (t) => {
  const { cohortId, adminToken, upload } = await setup(t);
  const files = Array.from({ length: 8 }, (_, i) => ({ filename: `d${i}.pdf`, data: CARDS }));

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, files);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.json(), { error: 'invalid-input' });
});

test('the same card file sent twice in one request gives 400 invalid-input and leaves the plan unchanged', async (t) => {
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t);
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [
    { filename: 'pon.pdf', data: CARDS },
    { filename: 'pon (1).pdf', data: CARDS },
  ]);

  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.json(), { error: 'invalid-input' });
  assert.deepEqual(await planState(), before);
});

test('a file part under another field name is ignored', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload } = await setup(t);

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [
    { filename: 'imf-ft-1.pdf', data: IMF },
    { filename: 'notes.pdf', data: CARDS, field: 'attachment' },
  ]);

  assert.equal(res.statusCode, 201);
  assert.equal(res.json().fileName, 'imf-ft-1.pdf');
});

test('imports above the reader concurrency limit get 503 unavailable', { skip: skipWithoutPython }, async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pdf-gate-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const sentinel = path.join(dir, 'release');
  const gateScript = path.join(dir, 'gated_read_pdf.py');
  await writeFile(
    gateScript,
    [
      'import os, runpy, sys, time',
      `while not os.path.exists(${JSON.stringify(sentinel)}):`,
      '    time.sleep(0.05)',
      `sys.path.insert(0, ${JSON.stringify(path.dirname(READER_SCRIPT))})`,
      `sys.argv = [${JSON.stringify(READER_SCRIPT)}] + sys.argv[1:]`,
      `runpy.run_path(${JSON.stringify(READER_SCRIPT)}, run_name='__main__')`,
      '',
    ].join('\n'),
  );
  const gatedConfig: PdfReaderConfig & { scriptPath: string } = { ...readerConfig, scriptPath: gateScript };
  const { cohortId, adminToken, upload } = await setup(t, gatedConfig);

  const pending = Array.from({ length: MAX_CONCURRENT_PDF_READERS + 1 }, (_, index) =>
    upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]).then((res) => ({ index, res })),
  );
  const first = await Promise.race(pending);
  await writeFile(sentinel, '');
  const settled = await Promise.all(pending);

  assert.equal(first.res.statusCode, 503);
  assert.deepEqual(first.res.json(), { error: 'unavailable' });
  const codes = settled.map(({ res }) => res.statusCode).sort();
  assert.deepEqual(codes, [...Array(MAX_CONCURRENT_PDF_READERS).fill(201), 503]);
});

test('a pdf import keeps the parent group an earlier import assigned', { skip: skipWithoutPython }, async (t) => {
  const { pool, cohortId, adminToken, upload } = await setup(t);
  const admin = await pool.query<{ id: string }>("SELECT id FROM app_user WHERE email = 'admin@pk.edu.pl'");
  const entry = {
    row: 1,
    weekday: 1,
    subjectName: 'Algebra',
    subjectCode: 'ALG',
    lecturerDisplayName: null,
    lecturerFirstName: null,
    lecturerLastName: null,
    classType: 'LAB' as const,
    classTypeRaw: 'L',
    groupCode: 'L03',
    parentGroupCode: 'GL1',
    groupKind: 'LAB' as const,
    roomCode: null,
    deliveryMode: 'IN_PERSON' as const,
    startTime: '10:30',
    endTime: '12:00',
    recurrence: 'WEEKLY' as const,
    recurrenceNote: null,
  };
  await createPlanImportRepo(pool).importPlan({
    cohortId,
    uploadedBy: admin.rows[0].id,
    fileName: 'earlier.xlsx',
    fileBuffer: Buffer.from('PK-earlier'),
    parsed: {
      format: 'inf',
      entries: [entry],
      errors: [],
      warnings: [],
      groups: [
        { code: 'GL1', kind: 'DEAN', parentCode: null },
        { code: 'L03', kind: 'LAB', parentCode: 'GL1' },
      ],
    },
  });

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [
    { filename: 'wt.pdf', data: buildTextPdf(['Wtorek', '10:00-11:30', 'Algebra - L03', 's. 12', 'Kowalski Jan']) },
  ]);

  assert.equal(res.statusCode, 201);
  const groups = await pool.query<{ code: string; parent: string | null }>(
    `SELECT sg.code, p.code AS parent FROM student_group sg
     LEFT JOIN student_group p ON p.id = sg.parent_group_id WHERE sg.cohort_id = $1`,
    [cohortId],
  );
  assert.equal(groups.rows.find((row) => row.code === 'L03')?.parent, 'GL1');
});

test('a request without files gives 400 invalid-input', async (t) => {
  const { cohortId, adminToken, upload } = await setup(t);

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, []);

  assert.equal(res.statusCode, 400);
});

test('an unknown cohort gives 404', async (t) => {
  const { adminToken, upload } = await setup(t);

  const res = await upload(
    adminToken,
    { cohortId: '99999999-9999-4999-8999-999999999999', layout: 'grid' },
    [{ filename: 'imf-ft-1.pdf', data: IMF }],
  );

  assert.equal(res.statusCode, 404);
});

test('a pdf with no readable classes is recorded as a failed import and the plan stays unchanged', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload, planState, importRows } = await setup(t);
  await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);
  const before = await planState();

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [
    { filename: 'empty-day.pdf', data: buildTextPdf(['Wtorek']) },
  ]);

  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.equal(body.status, 'ERROR');
  assert.equal(body.newCount, 0);
  assert.deepEqual(body.report.errors, ['Nie odczytano żadnych zajęć z pliku']);
  assert.equal(body.planVersion, before.version);
  assert.deepEqual(await planState(), before);
  assert.deepEqual((await importRows()).sort(), ['COMPLETED', 'ERROR']);
});

test('lines the reader cannot place become warnings while the valid classes are saved', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload, planState } = await setup(t);
  const pdf = buildTextPdf(['Wtorek', '10:00-11:30', 'Algebra - W', 's. 12', 'Kowalski Jan', 'Zajecia odwołane']);

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [{ filename: 'wt.pdf', data: pdf }]);

  assert.equal(res.statusCode, 201);
  const body = res.json();
  assert.equal(body.status, 'COMPLETED');
  assert.equal(body.newCount, 1);
  assert.equal(body.report.warnings.length, 1);
  assert.ok(body.report.warnings[0].startsWith('wt.pdf · s. 1 · '));
  assert.ok(body.report.warnings[0].endsWith('Zajecia odwołane'));
  assert.equal((await planState()).series, 1);
});

test('a file over 10 MB gives 413 file-too-large and leaves the plan unchanged', async (t) => {
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t);
  const before = await seedPlan();
  const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(MAX_IMPORT_FILE_BYTES + 1024)]);

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'big.pdf', data: big }]);

  assert.equal(res.statusCode, 413);
  assert.deepEqual(res.json(), { error: 'file-too-large' });
  assert.deepEqual(await planState(), before);
});

test('a file that does not start with %PDF gives 422 invalid-pdf and leaves the plan unchanged', async (t) => {
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t);
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [
    { filename: 'fake.pdf', data: Buffer.from('PK\x03\x04 not a pdf') },
  ]);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.json(), { error: 'invalid-pdf' });
  assert.deepEqual(await planState(), before);
});

test('a pdf with a wrong file extension gives 422 invalid-pdf', async (t) => {
  const { cohortId, adminToken, upload } = await setup(t);

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'plan.txt', data: IMF }]);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.json(), { error: 'invalid-pdf' });
});

test('one invalid file among several gives 422 invalid-pdf for the whole request', async (t) => {
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t);
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'cards' }, [
    { filename: 'pon.pdf', data: CARDS },
    { filename: 'wt.pdf', data: Buffer.from('not a pdf') },
  ]);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.json(), { error: 'invalid-pdf' });
  assert.deepEqual(await planState(), before);
});

test('a reader that runs over the time limit gives 422 pdf-reader-timeout and leaves the plan unchanged', { skip: skipWithoutPython }, async (t) => {
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t, { ...readerConfig, timeoutMs: 1 });
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  assert.equal(res.statusCode, 422);
  assert.deepEqual(res.json(), { error: 'pdf-reader-timeout' });
  assert.deepEqual(await planState(), before);
});

test('a missing reader interpreter gives 500 without leaking the detail', async (t) => {
  const missing = path.join(FIXTURES, 'no-such-python');
  const { cohortId, adminToken, upload, planState, seedPlan } = await setup(t, { pythonPath: missing, timeoutMs: 5000 });
  const before = await seedPlan();

  const res = await upload(adminToken, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.json(), { error: 'internal' });
  assert.ok(!res.body.includes('no-such-python'));
  assert.deepEqual(await planState(), before);
});

for (const [label, email, baseRole, assignment] of [
  ['student', 'student@student.pk.edu.pl', 'student', undefined],
  ['starosta', 'starosta@student.pk.edu.pl', 'student', 'starosta'],
  ['lecturer', 'lecturer@pk.edu.pl', 'lecturer', undefined],
] as const) {
  test(`a ${label} gets 403 and nothing is imported`, async (t) => {
    const { pool, cohortId, upload, planState } = await setup(t);
    const token = await createUserWithToken(pool, email, baseRole, assignment);
    const before = await planState();

    const res = await upload(token, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

    assert.equal(res.statusCode, 403);
    assert.deepEqual(await planState(), before);
  });
}

test('a request without a token gets 401', async (t) => {
  const { cohortId, upload } = await setup(t);

  const res = await upload(null, { cohortId, layout: 'grid' }, [{ filename: 'imf-ft-1.pdf', data: IMF }]);

  assert.equal(res.statusCode, 401);
});
