import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { createMigratedTestDatabase } from './support/test-db.ts';

async function rejects(pool: Pool, sql: string, params: unknown[], code: string) {
  await assert.rejects(pool.query(sql, params), (e: { code?: string }) => e.code === code);
}

async function setupScheduleFixture(pool: Pool) {
  const { rows: admin } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('admin@pk.edu.pl', 'h', 'lecturer') RETURNING id",
  );
  const { rows: lecturer } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('lec@pk.edu.pl', 'h', 'lecturer') RETURNING id",
  );
  const { rows: student } = await pool.query<{ id: string }>(
    "INSERT INTO app_user (email, password_hash, base_role) VALUES ('stud@student.pk.edu.pl', 'h', 'student') RETURNING id",
  );
  const { rows: f } = await pool.query<{ id: string }>(
    "INSERT INTO faculty (code, name) VALUES ('WIiM', 'Wydział Informatyki i Matematyki') RETURNING id",
  );
  const { rows: fi } = await pool.query<{ id: string }>(
    "INSERT INTO field_of_study (faculty_id, name, degree, study_mode) VALUES ($1, 'Informatyka', 'FIRST', 'FULL_TIME') RETURNING id",
    [f[0].id],
  );
  const { rows: c } = await pool.query<{ id: string }>(
    "INSERT INTO cohort (field_of_study_id, academic_year, semester) VALUES ($1, '2026/2027', 3) RETURNING id",
    [fi[0].id],
  );
  const { rows: g } = await pool.query<{ id: string }>(
    "INSERT INTO student_group (cohort_id, code, kind) VALUES ($1, 'GL1', 'DEAN') RETURNING id",
    [c[0].id],
  );
  const { rows: s } = await pool.query<{ id: string }>(
    "INSERT INTO subject (name, code) VALUES ('Bazy danych', 'BD') RETURNING id",
  );
  const { rows: r1 } = await pool.query<{ id: string }>(
    "INSERT INTO room (code) VALUES ('2.14') RETURNING id",
  );
  const { rows: r2 } = await pool.query<{ id: string }>(
    "INSERT INTO room (code) VALUES ('3.12') RETURNING id",
  );
  const { rows: imp } = await pool.query<{ id: string }>(
    "INSERT INTO plan_import (cohort_id, uploaded_by, file_name, file_size, file_sha256) VALUES ($1, $2, 'plan.xlsx', 1024, 'abc') RETURNING id",
    [c[0].id, admin[0].id],
  );
  const { rows: series } = await pool.query<{ id: string }>(
    `INSERT INTO class_series
       (plan_import_id, cohort_id, subject_id, student_group_id, room_id, class_type, weekday, start_time, end_time, delivery_mode, recurrence)
     VALUES ($1, $2, $3, $4, $5, 'LAB', 1, '08:00', '09:30', 'IN_PERSON', 'WEEKLY')
     RETURNING id`,
    [imp[0].id, c[0].id, s[0].id, g[0].id, r1[0].id],
  );
  const { rows: occ } = await pool.query<{ id: string }>(
    `INSERT INTO class_occurrence
       (class_series_id, date, start_time, end_time, room_id, delivery_mode)
     VALUES ($1, '2026-10-12', '08:00', '09:30', $2, 'IN_PERSON')
     RETURNING id`,
    [series[0].id, r1[0].id],
  );

  return {
    lecturerId: lecturer[0].id,
    studentId: student[0].id,
    groupId: g[0].id,
    roomId: r2[0].id,
    seriesId: series[0].id,
    occurrenceId: occ[0].id,
  };
}

test('migration creates room_proposal, change_notice, group_message, notification, push_token, and outbox_event', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { rows } = await pool.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN (
         'room_proposal', 'change_notice', 'group_message',
         'notification', 'push_token', 'outbox_event'
       )`,
  );
  const names = rows.map((r) => r.table_name).sort();
  assert.deepEqual(names, [
    'change_notice',
    'group_message',
    'notification',
    'outbox_event',
    'push_token',
    'room_proposal',
  ]);
});

test('room_proposal requires exactly one of class_occurrence_id or class_series_id', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { studentId, roomId, seriesId, occurrenceId } = await setupScheduleFixture(pool);

  await rejects(
    pool,
    'INSERT INTO room_proposal (proposed_by, proposed_room_id) VALUES ($1, $2)',
    [studentId, roomId],
    '23514',
  );
  await rejects(
    pool,
    'INSERT INTO room_proposal (class_occurrence_id, class_series_id, proposed_by, proposed_room_id) VALUES ($1, $2, $3, $4)',
    [occurrenceId, seriesId, studentId, roomId],
    '23514',
  );

  const { rows } = await pool.query<{ status: string }>(
    'INSERT INTO room_proposal (class_occurrence_id, proposed_by, proposed_room_id) VALUES ($1, $2, $3) RETURNING status',
    [occurrenceId, studentId, roomId],
  );
  assert.equal(rows[0].status, 'PENDING');
});

test('change_notice enforces scope-target match and valid time range', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { lecturerId, roomId, seriesId, occurrenceId } = await setupScheduleFixture(pool);

  await rejects(
    pool,
    "INSERT INTO change_notice (kind, scope, class_series_id, author_id, new_room_id) VALUES ('ROOM_CHANGE', 'OCCURRENCE', $1, $2, $3)",
    [seriesId, lecturerId, roomId],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id, new_room_id) VALUES ('ROOM_CHANGE', 'SERIES', $1, $2, $3)",
    [occurrenceId, lecturerId, roomId],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, class_series_id, author_id) VALUES ('CANCELLATION', 'OCCURRENCE', $1, $2, $3)",
    [occurrenceId, seriesId, lecturerId],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id, new_start_time, new_end_time) VALUES ('TIME_CHANGE', 'OCCURRENCE', $1, $2, '12:00', '11:00')",
    [occurrenceId, lecturerId],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id, new_start_time) VALUES ('TIME_CHANGE', 'OCCURRENCE', $1, $2, '12:00')",
    [occurrenceId, lecturerId],
    '23514',
  );

  const { rows } = await pool.query<{ status: string }>(
    "INSERT INTO change_notice (kind, scope, class_series_id, author_id, new_room_id) VALUES ('ROOM_CHANGE', 'SERIES', $1, $2, $3) RETURNING status",
    [seriesId, lecturerId, roomId],
  );
  assert.equal(rows[0].status, 'ACTIVE');
});

test('change_notice allows only ACTIVE -> OVERRIDDEN and ACTIVE -> WITHDRAWN transitions', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { lecturerId, occurrenceId } = await setupScheduleFixture(pool);

  const { rows: first } = await pool.query<{ id: string }>(
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id) VALUES ('CANCELLATION', 'OCCURRENCE', $1, $2) RETURNING id",
    [occurrenceId, lecturerId],
  );
  const overriddenId = first[0].id;

  const { rows: second } = await pool.query<{ id: string }>(
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id) VALUES ('CANCELLATION', 'OCCURRENCE', $1, $2) RETURNING id",
    [occurrenceId, lecturerId],
  );
  const withdrawnId = second[0].id;

  await pool.query("UPDATE change_notice SET comment = 'updated note' WHERE id = $1", [overriddenId]);
  await pool.query("UPDATE change_notice SET status = 'OVERRIDDEN' WHERE id = $1", [overriddenId]);
  await pool.query("UPDATE change_notice SET status = 'WITHDRAWN' WHERE id = $1", [withdrawnId]);

  await rejects(pool, "UPDATE change_notice SET status = 'ACTIVE' WHERE id = $1", [overriddenId], '23514');
  await rejects(pool, "UPDATE change_notice SET status = 'WITHDRAWN' WHERE id = $1", [overriddenId], '23514');
  await rejects(pool, "UPDATE change_notice SET status = 'ACTIVE' WHERE id = $1", [withdrawnId], '23514');
  await rejects(pool, "UPDATE change_notice SET status = 'OVERRIDDEN' WHERE id = $1", [withdrawnId], '23514');
});

test('group_message requires exactly one of student_group_id or class_series_id', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { lecturerId, groupId, seriesId } = await setupScheduleFixture(pool);

  await rejects(
    pool,
    "INSERT INTO group_message (author_id, body) VALUES ($1, 'Hello')",
    [lecturerId],
    '23514',
  );
  await rejects(
    pool,
    "INSERT INTO group_message (author_id, student_group_id, class_series_id, body) VALUES ($1, $2, $3, 'Hello')",
    [lecturerId, groupId, seriesId],
    '23514',
  );

  await pool.query(
    "INSERT INTO group_message (author_id, student_group_id, body) VALUES ($1, $2, 'Hello group')",
    [lecturerId, groupId],
  );
  await pool.query(
    "INSERT INTO group_message (author_id, class_series_id, body) VALUES ($1, $2, 'Hello series')",
    [lecturerId, seriesId],
  );
});

test('notification, push_token, and outbox_event enforce constraints and cascade on user delete', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  const { lecturerId, studentId, groupId, occurrenceId } = await setupScheduleFixture(pool);

  const { rows: notice } = await pool.query<{ id: string }>(
    "INSERT INTO change_notice (kind, scope, class_occurrence_id, author_id) VALUES ('CANCELLATION', 'OCCURRENCE', $1, $2) RETURNING id",
    [occurrenceId, lecturerId],
  );
  const { rows: message } = await pool.query<{ id: string }>(
    "INSERT INTO group_message (author_id, student_group_id, body) VALUES ($1, $2, 'Note') RETURNING id",
    [lecturerId, groupId],
  );

  await rejects(
    pool,
    "INSERT INTO notification (user_id, type, change_notice_id, group_message_id, title) VALUES ($1, 'CHANGE', $2, $3, 'Dual ref')",
    [studentId, notice[0].id, message[0].id],
    '23514',
  );

  const { rows: notif } = await pool.query<{ id: string }>(
    "INSERT INTO notification (user_id, type, change_notice_id, title) VALUES ($1, 'CHANGE', $2, 'Odwołane zajęcia') RETURNING id",
    [studentId, notice[0].id],
  );

  await rejects(
    pool,
    "INSERT INTO outbox_event (notification_id, payload, attempts) VALUES ($1, '{}'::jsonb, -1)",
    [notif[0].id],
    '23514',
  );
  const { rows: outbox } = await pool.query<{ status: string; attempts: number }>(
    "INSERT INTO outbox_event (notification_id, payload) VALUES ($1, '{\"to\":\"ExponentPushToken[abc]\"}'::jsonb) RETURNING status, attempts",
    [notif[0].id],
  );
  assert.equal(outbox[0].status, 'PENDING');
  assert.equal(outbox[0].attempts, 0);

  await pool.query(
    "INSERT INTO push_token (user_id, token, device_name) VALUES ($1, 'ExponentPushToken[abc]', 'Pixel')",
    [studentId],
  );
  await rejects(
    pool,
    "INSERT INTO push_token (user_id, token) VALUES ($1, 'ExponentPushToken[abc]')",
    [lecturerId],
    '23505',
  );

  await pool.query('DELETE FROM app_user WHERE id = $1', [studentId]);
  const { rowCount: remainingNotif } = await pool.query('SELECT 1 FROM notification WHERE user_id = $1', [studentId]);
  const { rowCount: remainingTokens } = await pool.query('SELECT 1 FROM push_token WHERE user_id = $1', [studentId]);
  const { rowCount: remainingOutbox } = await pool.query('SELECT 1 FROM outbox_event WHERE notification_id = $1', [notif[0].id]);
  assert.equal(remainingNotif, 0);
  assert.equal(remainingTokens, 0);
  assert.equal(remainingOutbox, 0);
});
