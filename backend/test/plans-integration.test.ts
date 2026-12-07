import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runner } from 'node-pg-migrate';
import {
  DEFAULT_MIGRATIONS_DIR,
  MIGRATIONS_TABLE,
  runMigrations,
  silentMigrationLogger,
} from '../scripts/migrate.ts';
import { resetDatabase } from '../scripts/reset.ts';
import { seedDatabase } from '../scripts/seed.ts';
import { createAccountsRepo } from '../src/accounts/accounts-repo.ts';
import { buildApp } from '../src/app.ts';
import { createPlansRepo } from '../src/plans/plan-repo.ts';
import { createPgSessionStore } from '../src/session/pg-session-store.ts';
import { createMemoryMailer } from './support/memory-mailer.ts';
import { createThrowawayDatabase, type CleanupContext } from './support/test-db.ts';
import { createTestVerification } from './support/test-verification.ts';

const DEMO_PASSWORD = 'demo-plans-integration-2026';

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
    accounts: createAccountsRepo(pool),
    plans: createPlansRepo(pool),
    verification: createTestVerification(pool),
  });
  t.after(() => app.close());

  const signInRes = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: 'student.demo@student.pk.edu.pl', password: DEMO_PASSWORD },
  });
  assert.equal(signInRes.statusCode, 200);
  const { token, user } = signInRes.json() as { token: string; user: { id: string } };

  const lecturerSignIn = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: 'lecturer.demo@pk.edu.pl', password: DEMO_PASSWORD },
  });
  const lecturerId = (lecturerSignIn.json() as { user: { id: string } }).user.id;

  const adminSignIn = await app.inject({
    method: 'POST',
    url: '/auth/sign-in',
    payload: { email: 'admin.demo@pk.edu.pl', password: DEMO_PASSWORD },
  });
  const adminId = (adminSignIn.json() as { user: { id: string } }).user.id;

  return { pool, databaseUrl, app, token, studentId: user.id, lecturerId, adminId };
}

async function seedCohortAndPlan(
  pool: Awaited<ReturnType<typeof setup>>['pool'],
  studentId: string,
  lecturerUserId: string,
  adminUserId: string,
) {
  const facultyRes = await pool.query<{ id: string }>(
    `INSERT INTO faculty (code, name) VALUES ('WIiT', 'Wydział Informatyki i Telekomunikacji') RETURNING id`,
  );
  const fieldRes = await pool.query<{ id: string }>(
    `INSERT INTO field_of_study (faculty_id, name, degree, study_mode)
     VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME') RETURNING id`,
    [facultyRes.rows[0].id],
  );
  const cohortRes = await pool.query<{ id: string }>(
    `INSERT INTO cohort (field_of_study_id, academic_year, semester, plan_version, plan_hash)
     VALUES ($1, '2026/2027', 3, 4, 'sha256:test-hash-v4') RETURNING id`,
    [fieldRes.rows[0].id],
  );
  const cohortId = cohortRes.rows[0].id;

  const gl1Res = await pool.query<{ id: string }>(
    `INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL1', 'DEAN') RETURNING id`,
    [cohortId],
  );
  const gl2Res = await pool.query<{ id: string }>(
    `INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL2', 'DEAN') RETURNING id`,
    [cohortId],
  );
  const l3Res = await pool.query<{ id: string }>(
    `INSERT INTO student_group (cohort_id, parent_group_id, code, kind)
     VALUES ($1, $2, 'L3', 'LAB') RETURNING id`,
    [cohortId, gl1Res.rows[0].id],
  );
  const c2Res = await pool.query<{ id: string }>(
    `INSERT INTO student_group (cohort_id, parent_group_id, code, kind)
     VALUES ($1, $2, 'C2', 'EXERCISE') RETURNING id`,
    [cohortId, gl1Res.rows[0].id],
  );

  await pool.query(
    `INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind)
     VALUES ($1, $2, $3, 'DEAN'),
            ($1, $4, $3, 'LAB'),
            ($1, $5, $3, 'EXERCISE')`,
    [studentId, gl1Res.rows[0].id, cohortId, l3Res.rows[0].id, c2Res.rows[0].id],
  );

  const importRes = await pool.query<{ id: string }>(
    `INSERT INTO plan_import (cohort_id, uploaded_by, status, file_name, file_size, file_sha256)
     VALUES ($1, $2, 'COMPLETED', 'plan.xlsx', 1024, 'abc123') RETURNING id`,
    [cohortId, adminUserId],
  );
  const importId = importRes.rows[0].id;

  const lecturerRes = await pool.query<{ id: string }>(
    `INSERT INTO lecturer (user_id, first_name, last_name, display_name)
     VALUES ($1, 'Anna', 'Nowak', 'dr Anna Nowak') RETURNING id`,
    [lecturerUserId],
  );
  const lecturerId = lecturerRes.rows[0].id;

  const roomA1 = await pool.query<{ id: string }>(
    `INSERT INTO room (code) VALUES ('A-1') RETURNING id`,
  );
  const roomL204 = await pool.query<{ id: string }>(
    `INSERT INTO room (code) VALUES ('L-204') RETURNING id`,
  );
  const roomC301 = await pool.query<{ id: string }>(
    `INSERT INTO room (code) VALUES ('C-301') RETURNING id`,
  );

  const subSO = await pool.query<{ id: string }>(
    `INSERT INTO subject (name, code) VALUES ('Systemy operacyjne', 'SO') RETURNING id`,
  );
  const subBD = await pool.query<{ id: string }>(
    `INSERT INTO subject (name, code) VALUES ('Bazy danych', 'BD') RETURNING id`,
  );
  const subAI = await pool.query<{ id: string }>(
    `INSERT INTO subject (name, code) VALUES ('Algorytmy', 'ALG') RETURNING id`,
    );
  const subOther = await pool.query<{ id: string }>(
    `INSERT INTO subject (name, code) VALUES ('Fizyka', 'FIZ') RETURNING id`,
  );
  const subSelected = await pool.query<{ id: string }>(
    `INSERT INTO subject (name, code) VALUES ('Seminarium', 'SEM') RETURNING id`,
  );

  // 1. GL1 Monday WEEKLY (will have an occurrence on 2026-11-09 and 2026-11-16)
  const sMonWeekly = await pool.query<{ id: string }>(
    `INSERT INTO class_series (
       plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
       class_type, weekday, start_time, end_time, delivery_mode, recurrence
     ) VALUES ($1, $2, $3, $4, $5, $6, 'LECTURE', 1, '08:30', '10:00', 'IN_PERSON', 'WEEKLY')
     RETURNING id`,
    [importId, cohortId, subSO.rows[0].id, gl1Res.rows[0].id, lecturerId, roomA1.rows[0].id],
  );

  // 2. L3 Tuesday WEEK_A (2026-11-10 yes, 2026-11-17 no)
  const sTueWeekA = await pool.query<{ id: string }>(
    `INSERT INTO class_series (
       plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
       class_type, weekday, start_time, end_time, delivery_mode, recurrence
     ) VALUES ($1, $2, $3, $4, $5, $6, 'LAB', 2, '10:15', '11:45', 'IN_PERSON', 'WEEK_A')
     RETURNING id`,
    [importId, cohortId, subBD.rows[0].id, l3Res.rows[0].id, lecturerId, roomL204.rows[0].id],
  );

  // 3. C2 Thursday WEEK_B (2026-11-12 no, 2026-11-19 yes)
  await pool.query(
    `INSERT INTO class_series (
       plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
       class_type, weekday, start_time, end_time, delivery_mode, recurrence
     ) VALUES ($1, $2, $3, $4, $5, $6, 'EXERCISE', 4, '12:00', '13:30', 'IN_PERSON', 'WEEK_B')`,
    [importId, cohortId, subAI.rows[0].id, c2Res.rows[0].id, lecturerId, roomA1.rows[0].id],
  );

  // 4. GL1 Wednesday WEEKLY (2026-11-11 is a day off, 2026-11-18 is a regular Wednesday)
  await pool.query(
    `INSERT INTO class_series (
       plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
       class_type, weekday, start_time, end_time, delivery_mode, recurrence
     ) VALUES ($1, $2, $3, $4, $5, $6, 'LECTURE', 3, '14:00', '15:30', 'IN_PERSON', 'WEEKLY')`,
    [importId, cohortId, subSO.rows[0].id, gl1Res.rows[0].id, lecturerId, roomA1.rows[0].id],
  );

  // 5. GL1 Friday SELECTED_DATES (only 2026-11-13)
  await pool.query(
    `INSERT INTO class_series (
       plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
       class_type, weekday, start_time, end_time, delivery_mode, recurrence, recurrence_note
     ) VALUES ($1, $2, $3, $4, $5, $6, 'SEMINAR', 5, '16:00', '17:30', 'IN_PERSON', 'SELECTED_DATES', '2026-11-13')`,
    [importId, cohortId, subSelected.rows[0].id, gl1Res.rows[0].id, lecturerId, roomA1.rows[0].id],
  );

  // 6. GL2 Monday WEEKLY (other group, must NOT appear in student's plan)
  await pool.query(
    `INSERT INTO class_series (
       plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
       class_type, weekday, start_time, end_time, delivery_mode, recurrence
     ) VALUES ($1, $2, $3, $4, $5, $6, 'LECTURE', 1, '08:30', '10:00', 'IN_PERSON', 'WEEKLY')`,
    [importId, cohortId, subOther.rows[0].id, gl2Res.rows[0].id, lecturerId, roomA1.rows[0].id],
  );

  return {
    cohortId,
    sMonWeeklyId: sMonWeekly.rows[0].id,
    sTueWeekAId: sTueWeekA.rows[0].id,
    roomC301Id: roomC301.rows[0].id,
    roomL204Id: roomL204.rows[0].id,
  };
}

test('migration 0009 seeds winter 2026/27 semester calendar and days off and supports down/up round-trip', async (t) => {
  const { pool, databaseUrl } = await setup(t);

  const cal = await pool.query<{ start_date: string; end_date: string; week_a_start: string }>(
    `SELECT start_date::text, end_date::text, week_a_start::text
     FROM semester_calendar
     WHERE academic_year = '2026/2027' AND semester_kind = 'WINTER'`,
  );
  assert.deepEqual(cal.rows, [
    { start_date: '2026-10-01', end_date: '2027-01-31', week_a_start: '2026-11-09' },
  ]);

  const daysOff = await pool.query<{ date: string }>(
    `SELECT date::text FROM semester_day_off ORDER BY date`,
  );
  assert.ok(daysOff.rows.some((r) => r.date === '2026-11-11'));
  assert.ok(daysOff.rows.some((r) => r.date === '2026-12-25'));
  assert.ok(daysOff.rows.some((r) => r.date === '2027-01-06'));

  await runner({
    databaseUrl,
    dir: DEFAULT_MIGRATIONS_DIR,
    migrationsTable: MIGRATIONS_TABLE,
    direction: 'down',
    count: 1,
    logger: silentMigrationLogger,
  });
  await runMigrations(databaseUrl, {
    logger: silentMigrationLogger,
  });

  const afterRoundTrip = await pool.query<{ count: string }>(
    `SELECT count(*)::text FROM semester_calendar`,
  );
  assert.equal(afterRoundTrip.rows[0].count, '1');
});

test('GET /plans/my and GET /plans/version return 401 without a valid session', async (t) => {
  const { app } = await setup(t);

  const myRes = await app.inject({ method: 'GET', url: '/plans/my' });
  assert.equal(myRes.statusCode, 401);

  const verRes = await app.inject({ method: 'GET', url: '/plans/version' });
  assert.equal(verRes.statusCode, 401);

  const badTokenRes = await app.inject({
    method: 'GET',
    url: '/plans/my',
    headers: { authorization: 'Bearer invalid-token' },
  });
  assert.equal(badTokenRes.statusCode, 401);
});

test('GET /plans/my and GET /plans/version return 409 groups-not-chosen before group selection', async (t) => {
  const { app, token } = await setup(t);

  const verRes = await app.inject({
    method: 'GET',
    url: '/plans/version',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(verRes.statusCode, 409);
  assert.deepEqual(verRes.json(), { error: 'groups-not-chosen' });

  const myRes = await app.inject({
    method: 'GET',
    url: '/plans/my',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(myRes.statusCode, 409);
  assert.deepEqual(myRes.json(), { error: 'groups-not-chosen' });
});

test('GET /plans/my returns only the student groups, enforces A/B weeks, skips days off, and applies lecturer changes', async (t) => {
  const { pool, app, token, studentId, lecturerId, adminId } = await setup(t);
  const seeded = await seedCohortAndPlan(pool, studentId, lecturerId, adminId);

  // Add an occurrence on 2026-11-09 and cancel it via lecturer change_notice,
  // plus a series-scoped room change on L3 Tuesday lab, plus a withdrawn notice that must be ignored.
  const occRes = await pool.query<{ id: string }>(
    `INSERT INTO class_occurrence (class_series_id, date, start_time, end_time, delivery_mode, status)
     VALUES ($1, '2026-11-09', '08:30', '10:00', 'IN_PERSON', 'SCHEDULED')
     RETURNING id`,
    [seeded.sMonWeeklyId],
  );
  await pool.query(
    `INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id, comment, status)
     VALUES ('CANCELLATION', 'OCCURRENCE', $1, $2, 'Odwołane z powodu konferencji', 'ACTIVE')`,
    [occRes.rows[0].id, lecturerId],
  );
  await pool.query(
    `INSERT INTO change_notice (kind, scope, class_series_id, author_id, new_room_id, comment, status)
     VALUES ('ROOM_CHANGE', 'SERIES', $1, $2, $3, 'Przeniesione do C-301', 'ACTIVE')`,
    [seeded.sTueWeekAId, lecturerId, seeded.roomC301Id],
  );
  await pool.query(
    `INSERT INTO change_notice (kind, scope, class_series_id, author_id, new_room_id, comment, status)
     VALUES ('ROOM_CHANGE', 'SERIES', $1, $2, $3, 'Wycofana zmiana', 'WITHDRAWN')`,
    [seeded.sTueWeekAId, lecturerId, seeded.roomL204Id],
  );

  // Check version endpoint
  const verRes = await app.inject({
    method: 'GET',
    url: '/plans/version',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(verRes.statusCode, 200);
  assert.equal(verRes.headers['x-plan-version'], '4');
  assert.equal(verRes.headers['x-plan-hash'], 'sha256:test-hash-v4');
  assert.equal(verRes.json().planVersion, 4);

  // Week A: 2026-11-09..2026-11-15 (contains 2026-11-11 day off)
  const weekARes = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=2026-11-09',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(weekARes.statusCode, 200);
  assert.equal(weekARes.headers['x-plan-version'], '4');
  assert.equal(weekARes.headers.etag, 'sha256:test-hash-v4');

  const weekA = weekARes.json();
  assert.deepEqual(weekA.groups, {
    deanGroup: 'GL1',
    labGroup: 'L3',
    exerciseGroup: 'C2',
    languageGroup: null,
  });
  assert.equal(weekA.semester.startDate, '2026-10-01');
  assert.equal(weekA.semester.endDate, '2027-01-31');
  assert.equal(weekA.semester.weekAStart, '2026-11-09');

  // Must not include GL2 (Fizyka) or 2026-11-11 (Święto Niepodległości) or WEEK_B (Algorytmy)
  const weekACodes = weekA.occurrences.map((o: { subjectCode: string; date: string }) => `${o.date}:${o.subjectCode}`);
  assert.deepEqual(weekACodes, [
    '2026-11-09:SO',
    '2026-11-10:BD',
    '2026-11-13:SEM',
  ]);

  assert.equal(weekA.occurrences[0].status, 'CANCELLED');
  assert.equal(weekA.occurrences[0].changeNotice?.kind, 'CANCELLATION');
  assert.equal(weekA.occurrences[1].status, 'CHANGED');
  assert.equal(weekA.occurrences[1].roomCode, 'C-301');
  assert.equal(weekA.occurrences[1].changeNotice?.kind, 'ROOM_CHANGE');

  // Week B: 2026-11-16..2026-11-22
  const weekBRes = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=2026-11-16',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(weekBRes.statusCode, 200);
  const weekB = weekBRes.json();
  const weekBCodes = weekB.occurrences.map((o: { subjectCode: string; date: string }) => `${o.date}:${o.subjectCode}`);
  assert.deepEqual(weekBCodes, [
    '2026-11-16:SO',
    '2026-11-18:SO',
    '2026-11-19:ALG',
  ]);
  assert.equal(weekB.occurrences[0].status, 'SCHEDULED');

  // Conditional GET with If-None-Match returns 304
  const notModified = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=2026-11-09',
    headers: {
      authorization: `Bearer ${token}`,
      'if-none-match': 'sha256:test-hash-v4',
    },
  });
  assert.equal(notModified.statusCode, 304);

  // Invalid weekStart returns 400
  const badRange = await app.inject({
    method: 'GET',
    url: '/plans/my?weekStart=not-a-date',
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(badRange.statusCode, 400);
});
