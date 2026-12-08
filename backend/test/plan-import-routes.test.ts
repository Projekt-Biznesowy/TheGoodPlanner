import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { AccountsRepo, PrincipalRecord } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import type { PlanImportRepo } from '../src/imports/import-repo.ts';
import { MAX_XLSX_UPLOAD_BYTES } from '../src/imports/routes.ts';
import { stubAccountDeps } from './support/app-stubs.ts';
import { createMemorySessionStore } from './support/memory-session-store.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES_DIR = path.join(REPO_ROOT, 'src', 'fixtures', 'plans');
const COHORT_ID = '11111111-1111-4111-8111-111111111101';

function buildMultipartBody(
  fields: Record<string, string>,
  files: Array<{ field: string; filename: string; contentType: string; data: Buffer }> = [],
) {
  const boundary = '----thegoodplanner-route-test-boundary';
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

function buildTestHarness(t: { after: (fn: () => Promise<void> | void) => void }) {
  const sessionStore = createMemorySessionStore();
  const principals = new Map<string, PrincipalRecord>([
    [
      'user-student',
      { id: 'user-student', email: 's@student.pk.edu.pl', baseRole: 'student', verifiedAt: new Date(), assignmentRoles: [] },
    ],
    [
      'user-starosta',
      { id: 'user-starosta', email: 'st@student.pk.edu.pl', baseRole: 'student', verifiedAt: new Date(), assignmentRoles: ['starosta'] },
    ],
    [
      'user-lecturer',
      { id: 'user-lecturer', email: 'l@pk.edu.pl', baseRole: 'lecturer', verifiedAt: new Date(), assignmentRoles: [] },
    ],
    [
      'user-admin',
      { id: 'user-admin', email: 'admin@pk.edu.pl', baseRole: 'lecturer', verifiedAt: new Date(), assignmentRoles: ['admin'] },
    ],
  ]);

  const accounts: AccountsRepo = {
    findByEmail: async () => undefined,
    findByPkEmail: async () => undefined,
    findDomainRole: async () => undefined,
    findPrincipalById: async (id) => principals.get(id),
    registerPending: async () => {
      throw new Error('not used');
    },
    inTransaction: async () => {
      throw new Error('not used');
    },
    verifyPendingEmail: async () => {
      throw new Error('not used');
    },
    resetPassword: async () => {
      throw new Error('not used');
    },
  };

  let importCalls = 0;
  const planImports: PlanImportRepo = {
    findCohort: async (cohortId) =>
      cohortId === COHORT_ID
        ? {
            id: COHORT_ID,
            fieldName: 'Informatyka',
            degree: 'FIRST',
            studyMode: 'FULL_TIME',
            academicYear: '2026/2027',
            semester: 3,
            specialization: null,
          }
        : null,
    importPlan: async ({ cohortId, fileName, fileBuffer, parsed }) => {
      importCalls += 1;
      return {
        found: true,
        importId: '22222222-2222-4222-8222-222222222201',
        cohortId,
        status: parsed.entries.length === 0 ? 'ERROR' : 'COMPLETED',
        fileName,
        fileSize: fileBuffer.length,
        fileSha256: 'test-sha256',
        newCount: parsed.entries.length,
        changedCount: 0,
        conflictCount: 0,
        planVersion: parsed.entries.length === 0 ? 0 : 1,
        planHash: 'sha256:test-hash',
        report: {
          warnings: parsed.warnings,
          errors: parsed.errors,
        },
        completedAt: '2026-12-07T12:00:00.000Z',
      };
    },
  };

  const { mailer, verification } = stubAccountDeps();
  const app = buildApp({
    db: { query: async () => ({ rows: [] }) },
    sessionStore,
    accounts,
    mailer,
    verification,
    planImports,
  });
  t.after(() => app.close());

  return { app, sessionStore, getImportCalls: () => importCalls };
}

test('POST /imports/xlsx enforces 401 and 403 for unauthenticated callers and non-admin roles', async (t) => {
  const { app, sessionStore, getImportCalls } = buildTestHarness(t);
  const studentToken = await sessionStore.issue('user-student', { passwordHash: 'test-hash' });
  const starostaToken = await sessionStore.issue('user-starosta', { passwordHash: 'test-hash' });
  const lecturerToken = await sessionStore.issue('user-lecturer', { passwordHash: 'test-hash' });

  const infBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));
  const form = buildMultipartBody(
    { cohortId: COHORT_ID },
    [
      {
        field: 'file',
        filename: 'inf-zima-2026-2027.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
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

  for (const token of [studentToken, starostaToken, lecturerToken]) {
    const res = await app.inject({
      method: 'POST',
      url: '/imports/xlsx',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': form.contentType,
      },
      payload: form.payload,
    });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json(), { error: 'forbidden' });
  }

  assert.equal(getImportCalls(), 0);
});

test('POST /imports/xlsx imports Informatyka XLSX for admin with sanitized Windows filename, headers, and cohort count', async (t) => {
  const { app, sessionStore, getImportCalls } = buildTestHarness(t);
  const adminToken = await sessionStore.issue('user-admin', { passwordHash: 'test-hash' });
  const infBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));

  const form = buildMultipartBody(
    { cohortId: COHORT_ID },
    [
      {
        field: 'file',
        filename: 'C:\\fakepath\\inf-zima-2026-2027.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
      },
    ],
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
  assert.equal(res.headers['x-plan-version'], '1');
  assert.equal(res.headers['x-plan-hash'], 'sha256:test-hash');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.headers['content-security-policy'], "default-src 'none'; frame-ancestors 'none'");
  assert.equal(res.headers['referrer-policy'], 'no-referrer');
  assert.equal(res.headers['strict-transport-security'], 'max-age=31536000');
  assert.equal(res.headers['cache-control'], 'no-store');

  const body = res.json();
  assert.equal(body.fileName, 'inf-zima-2026-2027.xlsx');
  assert.equal(body.newCount, 66);
  assert.equal(body.status, 'COMPLETED');
  assert.deepEqual(body.report.errors, []);
  assert.equal(getImportCalls(), 1);
});

test('POST /imports/xlsx validates input fields, file signatures, cohort lookup, and size limits', async (t) => {
  const { app, sessionStore } = buildTestHarness(t);
  const adminToken = await sessionStore.issue('user-admin', { passwordHash: 'test-hash' });
  const infBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'inf-zima-2026-2027.xlsx'));
  const matBuf = fs.readFileSync(path.join(FIXTURES_DIR, 'mat-zima-2026-2027.xls'));

  const badCohortForm = buildMultipartBody(
    { cohortId: 'not-a-uuid' },
    [
      {
        field: 'file',
        filename: 'inf.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
      },
    ],
  );
  const badCohortRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': badCohortForm.contentType },
    payload: badCohortForm.payload,
  });
  assert.equal(badCohortRes.statusCode, 400);
  assert.deepEqual(badCohortRes.json(), { error: 'invalid-input' });

  const emptyNameForm = buildMultipartBody(
    { cohortId: COHORT_ID },
    [
      {
        field: 'file',
        filename: '',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
      },
    ],
  );
  const emptyNameRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': emptyNameForm.contentType },
    payload: emptyNameForm.payload,
  });
  assert.equal(emptyNameRes.statusCode, 400);
  assert.deepEqual(emptyNameRes.json(), { error: 'invalid-input' });

  const twoFilesForm = buildMultipartBody(
    { cohortId: COHORT_ID },
    [
      {
        field: 'file',
        filename: 'a.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
      },
      {
        field: 'extra',
        filename: 'b.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
      },
    ],
  );
  const twoFilesRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': twoFilesForm.contentType },
    payload: twoFilesForm.payload,
  });
  assert.equal(twoFilesRes.statusCode, 400);
  assert.deepEqual(twoFilesRes.json(), { error: 'invalid-input' });

  const missingCohortForm = buildMultipartBody(
    { cohortId: '00000000-0000-4000-8000-000000000099' },
    [
      {
        field: 'file',
        filename: 'inf.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: infBuf,
      },
    ],
  );
  const missingCohortRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': missingCohortForm.contentType },
    payload: missingCohortForm.payload,
  });
  assert.equal(missingCohortRes.statusCode, 404);
  assert.deepEqual(missingCohortRes.json(), { error: 'not-found' });

  const badExtForm = buildMultipartBody(
    { cohortId: COHORT_ID },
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
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': badExtForm.contentType },
    payload: badExtForm.payload,
  });
  assert.equal(badExtRes.statusCode, 422);
  assert.deepEqual(badExtRes.json(), { error: 'invalid-xlsx' });

  const fakeXlsxForm = buildMultipartBody(
    { cohortId: COHORT_ID },
    [
      {
        field: 'file',
        filename: 'fake.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: Buffer.from('<html>not xlsx</html>'),
      },
    ],
  );
  const fakeXlsxRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': fakeXlsxForm.contentType },
    payload: fakeXlsxForm.payload,
  });
  assert.equal(fakeXlsxRes.statusCode, 422);
  assert.deepEqual(fakeXlsxRes.json(), { error: 'invalid-xlsx' });

  const mismatchForm = buildMultipartBody(
    { cohortId: COHORT_ID },
    [
      {
        field: 'file',
        filename: 'mat.xls',
        contentType: 'application/vnd.ms-excel',
        data: matBuf,
      },
    ],
  );
  const mismatchRes = await app.inject({
    method: 'POST',
    url: '/imports/xlsx',
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': mismatchForm.contentType },
    payload: mismatchForm.payload,
  });
  assert.equal(mismatchRes.statusCode, 422);
  assert.deepEqual(mismatchRes.json(), { error: 'invalid-xlsx' });

  const oversizedForm = buildMultipartBody(
    { cohortId: COHORT_ID },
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
    headers: { authorization: `Bearer ${adminToken}`, 'content-type': oversizedForm.contentType },
    payload: oversizedForm.payload,
  });
  assert.equal(oversizedRes.statusCode, 413);
  assert.deepEqual(oversizedRes.json(), { error: 'file-too-large' });
});
