import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seedPlan } from '../scripts/seed-plan.ts';
import { createMigratedTestDatabase } from './support/test-db.ts';

test('seed-plan inserts the demo faculty, field_of_study, cohort, student_group, subjects, rooms, lecturers', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await seedPlan(pool);
  await seedPlan(pool);

  const faculties = await pool.query<{ code: string }>('SELECT code FROM faculty');
  assert.deepEqual(faculties.rows.map((r) => r.code), ['WIiM']);

  const fields = await pool.query<{ name: string }>('SELECT name FROM field_of_study');
  assert.deepEqual(fields.rows.map((r) => r.name), ['Informatyka']);

  const cohorts = await pool.query<{ academic_year: string; semester: number }>(
    'SELECT academic_year, semester FROM cohort',
  );
  assert.deepEqual(cohorts.rows, [{ academic_year: '2026/2027', semester: 3 }]);

  const subjects = await pool.query('SELECT count(*)::int AS cnt FROM subject');
  assert.equal(subjects.rows[0].cnt, 9);

  const lecturers = await pool.query('SELECT count(*)::int AS cnt FROM lecturer');
  assert.equal(lecturers.rows[0].cnt, 8);

  const rooms = await pool.query('SELECT count(*)::int AS cnt FROM room');
  assert.equal(rooms.rows[0].cnt, 12);

  const imports = await pool.query('SELECT count(*)::int AS cnt FROM plan_import');
  assert.equal(imports.rows[0].cnt, 1);
});

test('Computer Science year 2 has GL1-GL3 and GL7 with subgroups L1-L4 (LAB) and C1-C2 (EXERCISE)', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await seedPlan(pool);

  const { rows } = await pool.query<{ code: string; kind: string; parent_code: string | null }>(
    `SELECT sg.code, sg.kind, pg.code AS parent_code
     FROM student_group sg
     LEFT JOIN student_group pg ON pg.id = sg.parent_group_id
     ORDER BY sg.kind, sg.code`,
  );

  assert.deepEqual(rows, [
    { code: 'GL1', kind: 'DEAN', parent_code: null },
    { code: 'GL2', kind: 'DEAN', parent_code: null },
    { code: 'GL3', kind: 'DEAN', parent_code: null },
    { code: 'GL7', kind: 'DEAN', parent_code: null },
    { code: 'C1', kind: 'EXERCISE', parent_code: 'GL1' },
    { code: 'C2', kind: 'EXERCISE', parent_code: 'GL1' },
    { code: 'L1', kind: 'LAB', parent_code: 'GL1' },
    { code: 'L2', kind: 'LAB', parent_code: 'GL1' },
    { code: 'L3', kind: 'LAB', parent_code: 'GL1' },
    { code: 'L4', kind: 'LAB', parent_code: 'GL1' },
  ]);
});

test('querying the plan for GL1 with lab L3 returns the 14 mock classes with matching rooms and lecturers', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await seedPlan(pool);

  const { rows } = await pool.query<{
    date: string;
    start_time: string;
    end_time: string;
    subject: string;
    class_type: string;
    room: string | null;
    lecturer: string;
    status: string;
    group_code: string;
  }>(
    `SELECT
       to_char(co.date, 'YYYY-MM-DD') AS date,
       to_char(co.start_time, 'HH24:MI') AS start_time,
       to_char(co.end_time, 'HH24:MI') AS end_time,
       s.name AS subject,
       cs.class_type,
       r.code AS room,
       l.display_name AS lecturer,
       co.status,
       sg.code AS group_code
     FROM class_occurrence co
     JOIN class_series cs ON cs.id = co.class_series_id
     JOIN subject s ON s.id = cs.subject_id
     JOIN student_group sg ON sg.id = cs.student_group_id
     JOIN lecturer l ON l.id = cs.lecturer_id
     LEFT JOIN room r ON r.id = co.room_id
     WHERE sg.code IN ('GL1', 'L3', 'C2')
     ORDER BY co.date, co.start_time`,
  );

  assert.equal(rows.length, 14);
  assert.deepEqual(rows[0], {
    date: '2026-11-09',
    start_time: '08:30',
    end_time: '10:00',
    subject: 'Systemy operacyjne',
    class_type: 'LECTURE',
    room: 'aula A-1',
    lecturer: 'dr hab. Marek Wójcik',
    status: 'SCHEDULED',
    group_code: 'GL1',
  });
  assert.deepEqual(rows[1], {
    date: '2026-11-09',
    start_time: '10:15',
    end_time: '11:45',
    subject: 'Bazy danych',
    class_type: 'LAB',
    room: '2.14',
    lecturer: 'dr Anna Nowak',
    status: 'CHANGED',
    group_code: 'L3',
  });
  assert.deepEqual(rows[3], {
    date: '2026-11-09',
    start_time: '14:00',
    end_time: '15:30',
    subject: 'Hurtownie danych',
    class_type: 'LECTURE',
    room: null,
    lecturer: 'dr Anna Nowak',
    status: 'SCHEDULED',
    group_code: 'GL1',
  });
  assert.deepEqual(rows[13], {
    date: '2026-11-13',
    start_time: '10:15',
    end_time: '11:45',
    subject: 'Projekt zespołowy',
    class_type: 'LAB',
    room: '2.14',
    lecturer: 'dr Anna Nowak',
    status: 'SCHEDULED',
    group_code: 'L3',
  });
});

test('changed occurrences store full source_* snapshot and original series values', async (t) => {
  const { pool } = await createMigratedTestDatabase(t);
  await seedPlan(pool);

  const { rows } = await pool.query<{
    subject: string;
    series_start: string;
    series_end: string;
    series_room: string | null;
    occ_start: string;
    occ_end: string;
    occ_room: string | null;
    source_start: string;
    source_end: string;
    source_room: string | null;
    source_delivery: string;
  }>(
    `SELECT
       s.name AS subject,
       to_char(cs.start_time, 'HH24:MI') AS series_start,
       to_char(cs.end_time, 'HH24:MI') AS series_end,
       sr.code AS series_room,
       to_char(co.start_time, 'HH24:MI') AS occ_start,
       to_char(co.end_time, 'HH24:MI') AS occ_end,
       cr.code AS occ_room,
       to_char(co.source_start_time, 'HH24:MI') AS source_start,
       to_char(co.source_end_time, 'HH24:MI') AS source_end,
       src_r.code AS source_room,
       co.source_delivery_mode AS source_delivery
     FROM class_occurrence co
     JOIN class_series cs ON cs.id = co.class_series_id
     JOIN subject s ON s.id = cs.subject_id
     LEFT JOIN room sr ON sr.id = cs.room_id
     LEFT JOIN room cr ON cr.id = co.room_id
     LEFT JOIN room src_r ON src_r.id = co.source_room_id
     WHERE co.status = 'CHANGED'
     ORDER BY co.date, co.start_time`,
  );

  assert.deepEqual(rows, [
    {
      subject: 'Bazy danych',
      series_start: '10:15',
      series_end: '11:45',
      series_room: '1.05',
      occ_start: '10:15',
      occ_end: '11:45',
      occ_room: '2.14',
      source_start: '10:15',
      source_end: '11:45',
      source_room: '1.05',
      source_delivery: 'IN_PERSON',
    },
    {
      subject: 'Programowanie aplikacji mobilnych',
      series_start: '10:15',
      series_end: '11:45',
      series_room: '1.12',
      occ_start: '10:00',
      occ_end: '11:30',
      occ_room: '1.12',
      source_start: '10:15',
      source_end: '11:45',
      source_room: '1.12',
      source_delivery: 'IN_PERSON',
    },
    {
      subject: 'Sieci komputerowe',
      series_start: '10:15',
      series_end: '11:45',
      series_room: '3.05',
      occ_start: '10:15',
      occ_end: '11:45',
      occ_room: '3.09',
      source_start: '10:15',
      source_end: '11:45',
      source_room: '3.05',
      source_delivery: 'IN_PERSON',
    },
  ]);
});
