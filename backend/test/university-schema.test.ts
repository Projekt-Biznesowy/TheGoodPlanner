import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createMigratedTestDatabase } from './support/test-db.ts';

async function rejects(pool: Pool, sql: string, params: unknown[], code: string) {
  await assert.rejects(pool.query(sql, params), (e: { code?: string }) => e.code === code);
}

const insertUser = 'INSERT INTO app_user (email, password_hash, base_role) VALUES ($1, $2, $3) RETURNING id';

async function insertFaculty(pool: Pool): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki') RETURNING id",
  );
  return rows[0].id;
}

async function insertField(pool: Pool, facultyId: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO field_of_study (faculty_id, name, degree, study_mode) VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME') RETURNING id",
    [facultyId],
  );
  return rows[0].id;
}

async function insertCohort(pool: Pool, fieldId: string, year = '2026/2027', sem = 3): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO cohort (field_of_study_id, academic_year, semester, specialization) VALUES ($1, $2, $3, NULL) RETURNING id',
    [fieldId, year, sem],
  );
  return rows[0].id;
}

async function insertGroup(pool: Pool, cohortId: string, code: string, kind = 'DEAN', parentId: string | null = null): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO student_group (cohort_id, parent_group_id, code, kind) VALUES ($1, $2, $3, $4) RETURNING id',
    [cohortId, parentId, code, kind],
  );
  return rows[0].id;
}

async function insertSubject(pool: Pool, name: string, code: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO subject (name, code) VALUES ($1, $2) RETURNING id',
    [name, code],
  );
  return rows[0].id;
}

async function insertRoom(pool: Pool, code: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    'INSERT INTO room (code) VALUES ($1) RETURNING id',
    [code],
  );
  return rows[0].id;
}

async function insertLecturer(pool: Pool): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO lecturer (first_name, last_name, display_name) VALUES ('Anna', 'Nowak', 'dr Anna Nowak') RETURNING id",
  );
  return rows[0].id;
}

async function insertImport(pool: Pool, cohortId: string, uploadedBy: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO plan_import (cohort_id, uploaded_by, status, file_name, file_size, file_sha256) VALUES ($1, $2, 'COMPLETED', 'test.xlsx', 1, 'abc') RETURNING id",
    [cohortId, uploadedBy],
  );
  return rows[0].id;
}

async function insertSeries(pool: Pool, importId: string, cohortId: string, subjectId: string, lecturerId: string, roomId: string | null, groupId: string | null, sourceKey: string | null): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
        class_type, weekday, start_time, end_time, delivery_mode, recurrence, source_key)
     VALUES ($1, $2, $3, $4, $5, $6, 'LECTURE', 1, '08:00', '09:30', 'IN_PERSON', 'WEEKLY', $7)
     RETURNING id`,
    [importId, cohortId, subjectId, groupId, lecturerId, roomId, sourceKey],
  );
  return rows[0].id;
}

test('migration creates faculty, field_of_study, cohort, student_group, subject, room, lecturer, plan_import, class_series, class_occurrence with the expected columns', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name IN (
         'faculty','field_of_study','cohort','student_group','subject','room',
         'lecturer','plan_import','class_series','class_occurrence'
       )`,
  );
  const columns = (table: string) =>
    rows.filter((r) => r.table_name === table).map((r) => r.column_name).sort();
  assert.deepEqual(columns('faculty'), ['code', 'created_at', 'id', 'name']);
  assert.deepEqual(columns('student_group'), ['code', 'cohort_id', 'created_at', 'id', 'kind', 'parent_group_id']);
  assert.deepEqual(columns('class_series'), [
    'class_type', 'class_type_raw', 'cohort_id', 'created_at', 'delivery_mode', 'end_time',
    'id', 'lecturer_id', 'plan_import_id', 'recurrence', 'recurrence_note', 'room_id',
    'source_key', 'start_time', 'student_group_id', 'subject_id', 'teams_link', 'weekday',
  ]);
  assert.deepEqual(columns('class_occurrence'), [
    'class_series_id', 'created_at', 'date', 'delivery_mode', 'end_time', 'has_conflict',
    'id', 'room_id', 'source_delivery_mode', 'source_end_time', 'source_room_id',
    'source_start_time', 'start_time', 'status', 'teams_link', 'updated_at',
  ]);
  for (const tName of ['field_of_study', 'cohort', 'subject', 'room', 'lecturer', 'plan_import']) {
    assert.ok(columns(tName).length > 0);
  }
});

test('a duplicate cohort (field_of_study_id, academic_year, semester, specialization) is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  await insertCohort(pool, fiId);
  await rejects(
    pool,
    'INSERT INTO cohort (field_of_study_id, academic_year, semester, specialization) VALUES ($1, $2, $3, NULL)',
    [fiId, '2026/2027', 3],
    '23505',
  );
});

test('a student_group with a duplicate code within a cohort is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const cId = await insertCohort(pool, fiId);
  await insertGroup(pool, cId, 'GL1');
  await rejects(
    pool,
    "INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL1', 'DEAN')",
    [cId],
    '23505',
  );
});

test('a subgroup references its parent group', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const cId = await insertCohort(pool, fiId);
  const parentId = await insertGroup(pool, cId, 'GL1', 'DEAN');
  const childId = await insertGroup(pool, cId, 'L1', 'LAB', parentId);
  const { rows } = await pool.query<{ parent_group_id: string }>(
    'SELECT parent_group_id FROM student_group WHERE id = $1',
    [childId],
  );
  assert.equal(rows[0].parent_group_id, parentId);
});

test('a duplicate source_key within the same cohort is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const cId = await insertCohort(pool, fiId);
  const sId = await insertSubject(pool, 'Bazy danych', 'BD');
  const rId = await insertRoom(pool, 'aula A-1');
  const lecId = await insertLecturer(pool);
  const { rows: uRows } = await pool.query<{ id: string }>(insertUser, ['u@pk.edu.pl', 'h', 'lecturer']);
  const impId = await insertImport(pool, cId, uRows[0].id);
  await insertSeries(pool, impId, cId, sId, lecId, rId, null, 'key-1');
  await rejects(
    pool,
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, lecturer_id, room_id,
        class_type, weekday, start_time, end_time, delivery_mode, recurrence, source_key)
     VALUES ($1, $2, $3, $4, $5, 'LECTURE', 2, '10:00', '11:30', 'IN_PERSON', 'WEEKLY', 'key-1')`,
    [impId, cId, sId, lecId, rId],
    '23505',
  );
});

test('a null source_key does not trigger the unique constraint', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const cId = await insertCohort(pool, fiId);
  const sId = await insertSubject(pool, 'Bazy danych', 'BD');
  const rId = await insertRoom(pool, 'aula A-1');
  const lecId = await insertLecturer(pool);
  const { rows: uRows } = await pool.query<{ id: string }>(insertUser, ['u@pk.edu.pl', 'h', 'lecturer']);
  const impId = await insertImport(pool, cId, uRows[0].id);
  await insertSeries(pool, impId, cId, sId, lecId, rId, null, null);
  await pool.query(
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, lecturer_id, room_id,
        class_type, weekday, start_time, end_time, delivery_mode, recurrence)
     VALUES ($1, $2, $3, $4, $5, 'LECTURE', 2, '10:00', '11:30', 'IN_PERSON', 'WEEKLY')`,
    [impId, cId, sId, lecId, rId],
  );
  const { rowCount } = await pool.query('SELECT 1 FROM class_series WHERE source_key IS NULL');
  assert.equal(rowCount, 2);
});

test('a class_series end_time before or equal to start_time is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const cId = await insertCohort(pool, fiId);
  const sId = await insertSubject(pool, 'Bazy danych', 'BD');
  const rId = await insertRoom(pool, 'aula A-1');
  const lecId = await insertLecturer(pool);
  const { rows: uRows } = await pool.query<{ id: string }>(insertUser, ['u@pk.edu.pl', 'h', 'lecturer']);
  const impId = await insertImport(pool, cId, uRows[0].id);
  await rejects(
    pool,
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, lecturer_id, room_id,
        class_type, weekday, start_time, end_time, delivery_mode, recurrence)
     VALUES ($1, $2, $3, $4, $5, 'LECTURE', 1, '10:00', '10:00', 'IN_PERSON', 'WEEKLY')`,
    [impId, cId, sId, lecId, rId],
    '23514',
  );
});

test('a class_occurrence end_time before or equal to start_time is rejected', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const cId = await insertCohort(pool, fiId);
  const sId = await insertSubject(pool, 'Bazy danych', 'BD');
  const rId = await insertRoom(pool, 'aula A-1');
  const lecId = await insertLecturer(pool);
  const { rows: uRows } = await pool.query<{ id: string }>(insertUser, ['u@pk.edu.pl', 'h', 'lecturer']);
  const impId = await insertImport(pool, cId, uRows[0].id);
  const seriesId = await insertSeries(pool, impId, cId, sId, lecId, rId, null, 'key-1');
  await rejects(
    pool,
    `INSERT INTO class_occurrence
       (class_series_id, date, start_time, end_time, delivery_mode, status)
     VALUES ($1, '2026-11-09', '09:00', '08:00', 'IN_PERSON', 'SCHEDULED')`,
    [seriesId],
    '23514',
  );
});

test('a subgroup cannot reference a parent group from another cohort or itself', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const c1Id = await insertCohort(pool, fiId, '2026/2027', 3);
  const c2Id = await insertCohort(pool, fiId, '2026/2027', 4);
  const parentInC1 = await insertGroup(pool, c1Id, 'GL1', 'DEAN');
  await rejects(
    pool,
    "INSERT INTO student_group (cohort_id, parent_group_id, code, kind) VALUES ($1, $2, 'L1', 'LAB')",
    [c2Id, parentInC1],
    '23503',
  );
  await rejects(
    pool,
    'UPDATE student_group SET parent_group_id = id WHERE id = $1',
    [parentInC1],
    '23514',
  );
});

test('a class_series cannot reference a plan_import or student_group from another cohort', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const fId = await insertFaculty(pool);
  const fiId = await insertField(pool, fId);
  const c1Id = await insertCohort(pool, fiId, '2026/2027', 3);
  const c2Id = await insertCohort(pool, fiId, '2026/2027', 4);
  const groupInC1 = await insertGroup(pool, c1Id, 'GL1', 'DEAN');
  const sId = await insertSubject(pool, 'Bazy danych', 'BD');
  const rId = await insertRoom(pool, 'aula A-1');
  const lecId = await insertLecturer(pool);
  const { rows: uRows } = await pool.query<{ id: string }>(insertUser, ['u@pk.edu.pl', 'h', 'lecturer']);
  const impInC1 = await insertImport(pool, c1Id, uRows[0].id);
  const impInC2 = await insertImport(pool, c2Id, uRows[0].id);

  await rejects(
    pool,
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
        class_type, weekday, start_time, end_time, delivery_mode, recurrence)
     VALUES ($1, $2, $3, NULL, $4, $5, 'LECTURE', 1, '08:00', '09:30', 'IN_PERSON', 'WEEKLY')`,
    [impInC1, c2Id, sId, lecId, rId],
    '23503',
  );
  await rejects(
    pool,
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
        class_type, weekday, start_time, end_time, delivery_mode, recurrence)
     VALUES ($1, $2, $3, $4, $5, $6, 'LECTURE', 1, '08:00', '09:30', 'IN_PERSON', 'WEEKLY')`,
    [impInC2, c2Id, sId, groupInC1, lecId, rId],
    '23503',
  );
});
