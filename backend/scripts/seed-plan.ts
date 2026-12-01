import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool, PoolClient } from 'pg';
import { loadConfig } from '../src/config.ts';
import { createPool } from '../src/db.ts';
import { loadLocalEnv } from '../src/env.ts';
import { MIGRATIONS_TABLE } from './migrate.ts';

// ---------------------------------------------------------------------------
// Demo plan seed – Computer Science year 2 (GL1 group) matching
// src/data/mock-schedule.ts so that the student plan screen shows the same
// data once it switches to the backend.
//
// Week: 9–13 November 2026 (Mon–Fri), Week A.
// Groups seeded: GL1, GL2, GL3, GL7 (dean groups); L1–L4 (lab, GL1); C1–C2 (exercise, GL1).
// ---------------------------------------------------------------------------

type Row = Record<string, unknown>;

async function upsert(
  client: PoolClient,
  table: string,
  conflictCols: string,
  data: Row,
): Promise<string> {
  const cols = Object.keys(data);
  const vals = Object.values(data);
  const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
  const setClause = cols
    .filter((c) => !conflictCols.split(', ').includes(c))
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(', ');
  const onConflict =
    setClause.length > 0
      ? `DO UPDATE SET ${setClause}`
      : 'DO NOTHING';
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO ${table} (${cols.join(', ')})
     VALUES (${placeholders})
     ON CONFLICT (${conflictCols}) ${onConflict}
     RETURNING id`,
    vals,
  );
  if (rows.length > 0) return rows[0].id;
  // Row already existed and DO NOTHING was used – fetch the existing id.
  const keyPairs = conflictCols
    .split(', ')
    .map((col, i) => `${col} = $${i + 1}`)
    .join(' AND ');
  const conflictVals = conflictCols.split(', ').map((col) => data[col]);
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM ${table} WHERE ${keyPairs}`,
    conflictVals,
  );
  return existing.rows[0].id;
}

async function assertMigrationsExist(client: PoolClient): Promise<void> {
  const tableCheck = await client.query<{ table_name: string | null }>(
    'SELECT to_regclass($1) AS table_name',
    [`public.${MIGRATIONS_TABLE}`],
  );
  if (!tableCheck.rows[0]?.table_name) {
    throw new Error(
      `Migrations table public.${MIGRATIONS_TABLE} does not exist. Run npm run db:migrate first.`,
    );
  }

  const appliedCheck = await client.query(`SELECT 1 FROM public.${MIGRATIONS_TABLE} LIMIT 1`);
  if (appliedCheck.rowCount === 0) {
    throw new Error('No migrations have been applied yet. Run npm run db:migrate first.');
  }
}

async function upsertSeedSystemUser(client: PoolClient): Promise<string> {
  const email = 'seed-system@thegoodplanner.internal';
  const existing = await client.query<{ id: string }>(
    'SELECT id FROM app_user WHERE lower(email) = lower($1)',
    [email],
  );
  if (existing.rows.length > 0) return existing.rows[0].id;
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO app_user (email, password_hash, base_role)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [email, 'seed-system-placeholder', 'lecturer'],
  );
  return rows[0].id;
}

export async function seedPlan(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await assertMigrationsExist(client);
    await client.query('BEGIN');

    // ── 1. University structure ───────────────────────────────────────────────

    const facultyId = await upsert(client, 'faculty', 'code', {
      code: 'WIiM',
      name: 'Wydział Informatyki i Matematyki',
    });

    const fieldId = await upsert(
      client,
      'field_of_study',
      'faculty_id, name, degree, study_mode',
      {
        faculty_id: facultyId,
        name: 'Informatyka',
        degree: 'FIRST',
        study_mode: 'FULL_TIME',
      },
    );

    const existingCohort = await client.query<{ id: string }>(
      `SELECT id FROM cohort
       WHERE field_of_study_id = $1 AND academic_year = $2 AND semester = $3 AND specialization IS NULL`,
      [fieldId, '2026/2027', 3],
    );
    const cohortId =
      existingCohort.rows.length > 0
        ? existingCohort.rows[0].id
        : (
            await client.query<{ id: string }>(
              `INSERT INTO cohort (field_of_study_id, academic_year, semester, specialization)
               VALUES ($1, $2, $3, NULL)
               RETURNING id`,
              [fieldId, '2026/2027', 3],
            )
          ).rows[0].id;

    // ── 2. Student groups ─────────────────────────────────────────────────────

    const gl1Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, code: 'GL1', kind: 'DEAN',
    });
    await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, code: 'GL2', kind: 'DEAN',
    });
    await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, code: 'GL3', kind: 'DEAN',
    });
    await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, code: 'GL7', kind: 'DEAN',
    });

    // Lab subgroups for GL1 (L1–L4)
    const l1Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, parent_group_id: gl1Id, code: 'L1', kind: 'LAB',
    });
    const l2Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, parent_group_id: gl1Id, code: 'L2', kind: 'LAB',
    });
    const l3Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, parent_group_id: gl1Id, code: 'L3', kind: 'LAB',
    });
    const l4Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, parent_group_id: gl1Id, code: 'L4', kind: 'LAB',
    });
    void l1Id; void l2Id; void l4Id; // seeded but not used in class assignments below

    // Exercise subgroups for GL1 (C1–C2)
    const c1Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, parent_group_id: gl1Id, code: 'C1', kind: 'EXERCISE',
    });
    const c2Id = await upsert(client, 'student_group', 'cohort_id, code', {
      cohort_id: cohortId, parent_group_id: gl1Id, code: 'C2', kind: 'EXERCISE',
    });
    void c1Id;

    // ── 3. Subjects ───────────────────────────────────────────────────────────

    const subjects: Record<string, string> = {};
    for (const [name, code] of [
      ['Systemy operacyjne',                'SO'],
      ['Bazy danych',                       'BD'],
      ['Sieci komputerowe',                 'SK'],
      ['Hurtownie danych',                  'HD'],
      ['Algorytmy i struktury danych',      'AiSD'],
      ['Programowanie aplikacji mobilnych', 'PAM'],
      ['Matematyka dyskretna',              'MD'],
      ['Inżynieria oprogramowania',         'IO'],
      ['Projekt zespołowy',                 'PZ'],
    ] as const) {
      subjects[name] = await upsert(client, 'subject', 'name', { name, code });
    }

    // ── 4. Rooms ──────────────────────────────────────────────────────────────

    const rooms: Record<string, string> = {};
    for (const code of [
      'aula A-1', '2.14', '3.05',
      'aula A-2', '1.12', '4.02',
      '2.11', '2.08', 'aula B-1',
      '3.09', '1.04', '1.05',
    ]) {
      rooms[code] = await upsert(client, 'room', 'code', { code });
    }

    // ── 5. Lecturers ──────────────────────────────────────────────────────────

    const lec: Record<string, string> = {};
    for (const [display_name, first_name, last_name] of [
      ['dr hab. Marek Wójcik',          'Marek',     'Wójcik'],
      ['dr Anna Nowak',                 'Anna',      'Nowak'],
      ['mgr Piotr Zieliński',           'Piotr',     'Zieliński'],
      ['prof. dr hab. Jan Kamiński',    'Jan',       'Kamiński'],
      ['mgr inż. Katarzyna Wiśniewska', 'Katarzyna', 'Wiśniewska'],
      ['dr Michał Lewandowski',         'Michał',    'Lewandowski'],
      ['mgr Paweł Dąbrowski',           'Paweł',     'Dąbrowski'],
      ['dr inż. Tomasz Kowalczyk',      'Tomasz',    'Kowalczyk'],
    ] as const) {
      const existingLec = await client.query<{ id: string }>(
        'SELECT id FROM lecturer WHERE display_name = $1',
        [display_name],
      );
      if (existingLec.rows.length > 0) {
        lec[display_name] = existingLec.rows[0].id;
      } else {
        const { rows } = await client.query<{ id: string }>(
          `INSERT INTO lecturer (first_name, last_name, display_name)
           VALUES ($1, $2, $3)
           RETURNING id`,
          [first_name, last_name, display_name],
        );
        lec[display_name] = rows[0].id;
      }
    }

    // ── 6. Plan import record ─────────────────────────────────────────────────

    const systemUserId = await upsertSeedSystemUser(client);

    const existingImport = await client.query<{ id: string }>(
      `SELECT id FROM plan_import WHERE cohort_id = $1 AND file_sha256 = 'mock-seed'`,
      [cohortId],
    );
    let importId: string;
    if (existingImport.rows.length > 0) {
      importId = existingImport.rows[0].id;
    } else {
      const { rows: importRows } = await client.query<{ id: string }>(
        `INSERT INTO plan_import
           (cohort_id, uploaded_by, status, file_name, file_size, file_sha256, new_count)
         VALUES ($1, $2, 'COMPLETED', 'mock-seed.xlsx', 1, 'mock-seed', 14)
         RETURNING id`,
        [cohortId, systemUserId],
      );
      importId = importRows[0].id;
    }

    // ── 7. Class series + occurrences ─────────────────────────────────────────
    //
    // Each series represents a recurring slot with the original imported values;
    // each occurrence is one week's concrete meeting with live effective values
    // and a full source_* snapshot from the last import.
    // The mock week is 9–13 Nov 2026 (Monday=1 … Friday=5).

    type SeriesSpec = {
      sourceKey: string;
      subjectName: string;
      groupId: string | null;
      lecturerName: string;
      classType: string;
      weekday: number;
      startTime: string;
      endTime: string;
      roomCode: string | null;
      deliveryMode: string;
    };

    type OccurrenceSpec = {
      date: string;
      startTime: string;
      endTime: string;
      roomCode: string | null;
      deliveryMode: string;
      status: string;
    };

    type ClassSpec = SeriesSpec & { occurrence: OccurrenceSpec };

    const classes: ClassSpec[] = [
      // Monday 9 Nov
      {
        sourceKey: 'mock-SO-GL1-1-0830',
        subjectName: 'Systemy operacyjne',
        groupId: gl1Id,
        lecturerName: 'dr hab. Marek Wójcik',
        classType: 'LECTURE',
        weekday: 1,
        startTime: '08:30', endTime: '10:00',
        roomCode: 'aula A-1', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-09', startTime: '08:30', endTime: '10:00',
          roomCode: 'aula A-1', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      {
        sourceKey: 'mock-BD-L3-1-1015',
        subjectName: 'Bazy danych',
        groupId: l3Id,
        lecturerName: 'dr Anna Nowak',
        classType: 'LAB',
        weekday: 1,
        startTime: '10:15', endTime: '11:45',
        roomCode: '1.05', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-09', startTime: '10:15', endTime: '11:45',
          roomCode: '2.14', deliveryMode: 'IN_PERSON',
          status: 'CHANGED',
        },
      },
      {
        sourceKey: 'mock-SK-C2-1-1215',
        subjectName: 'Sieci komputerowe',
        groupId: c2Id,
        lecturerName: 'mgr Piotr Zieliński',
        classType: 'EXERCISE',
        weekday: 1,
        startTime: '12:15', endTime: '13:45',
        roomCode: '3.05', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-09', startTime: '12:15', endTime: '13:45',
          roomCode: '3.05', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      {
        sourceKey: 'mock-HD-GL1-1-1400',
        subjectName: 'Hurtownie danych',
        groupId: gl1Id,
        lecturerName: 'dr Anna Nowak',
        classType: 'LECTURE',
        weekday: 1,
        startTime: '14:00', endTime: '15:30',
        roomCode: null, deliveryMode: 'ONLINE',
        occurrence: {
          date: '2026-11-09', startTime: '14:00', endTime: '15:30',
          roomCode: null, deliveryMode: 'ONLINE', status: 'SCHEDULED',
        },
      },
      // Tuesday 10 Nov
      {
        sourceKey: 'mock-AiSD-GL1-2-0815',
        subjectName: 'Algorytmy i struktury danych',
        groupId: gl1Id,
        lecturerName: 'prof. dr hab. Jan Kamiński',
        classType: 'LECTURE',
        weekday: 2,
        startTime: '08:15', endTime: '09:45',
        roomCode: 'aula A-2', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-10', startTime: '08:15', endTime: '09:45',
          roomCode: 'aula A-2', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      {
        sourceKey: 'mock-PAM-L3-2-1015',
        subjectName: 'Programowanie aplikacji mobilnych',
        groupId: l3Id,
        lecturerName: 'mgr inż. Katarzyna Wiśniewska',
        classType: 'LAB',
        weekday: 2,
        startTime: '10:15', endTime: '11:45',
        roomCode: '1.12', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-10', startTime: '10:00', endTime: '11:30',
          roomCode: '1.12', deliveryMode: 'IN_PERSON',
          status: 'CHANGED',
        },
      },
      {
        sourceKey: 'mock-MD-C2-2-1200',
        subjectName: 'Matematyka dyskretna',
        groupId: c2Id,
        lecturerName: 'dr Michał Lewandowski',
        classType: 'EXERCISE',
        weekday: 2,
        startTime: '12:00', endTime: '13:30',
        roomCode: '4.02', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-10', startTime: '12:00', endTime: '13:30',
          roomCode: '4.02', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      // Wednesday 11 Nov
      {
        sourceKey: 'mock-BD-GL1-3-0900',
        subjectName: 'Bazy danych',
        groupId: gl1Id,
        lecturerName: 'dr Anna Nowak',
        classType: 'LECTURE',
        weekday: 3,
        startTime: '09:00', endTime: '10:30',
        roomCode: 'aula A-1', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-11', startTime: '09:00', endTime: '10:30',
          roomCode: 'aula A-1', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      {
        sourceKey: 'mock-SO-L3-3-1045',
        subjectName: 'Systemy operacyjne',
        groupId: l3Id,
        lecturerName: 'dr hab. Marek Wójcik',
        classType: 'LAB',
        weekday: 3,
        startTime: '10:45', endTime: '12:15',
        roomCode: '2.11', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-11', startTime: '10:45', endTime: '12:15',
          roomCode: '2.11', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      {
        sourceKey: 'mock-IO-L3-3-1230',
        subjectName: 'Inżynieria oprogramowania',
        groupId: l3Id,
        lecturerName: 'dr inż. Tomasz Kowalczyk',
        classType: 'LAB',
        weekday: 3,
        startTime: '12:30', endTime: '14:00',
        roomCode: '2.08', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-11', startTime: '12:30', endTime: '14:00',
          roomCode: '2.08', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      // Thursday 12 Nov
      {
        sourceKey: 'mock-SK-L3-4-1015',
        subjectName: 'Sieci komputerowe',
        groupId: l3Id,
        lecturerName: 'mgr Piotr Zieliński',
        classType: 'LAB',
        weekday: 4,
        startTime: '10:15', endTime: '11:45',
        roomCode: '3.05', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-12', startTime: '10:15', endTime: '11:45',
          roomCode: '3.09', deliveryMode: 'IN_PERSON',
          status: 'CHANGED',
        },
      },
      {
        sourceKey: 'mock-IO-GL1-4-1215',
        subjectName: 'Inżynieria oprogramowania',
        groupId: gl1Id,
        lecturerName: 'dr inż. Tomasz Kowalczyk',
        classType: 'LECTURE',
        weekday: 4,
        startTime: '12:15', endTime: '13:45',
        roomCode: 'aula B-1', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-12', startTime: '12:15', endTime: '13:45',
          roomCode: 'aula B-1', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      // Friday 13 Nov
      {
        sourceKey: 'mock-AiSD-C2-5-0830',
        subjectName: 'Algorytmy i struktury danych',
        groupId: c2Id,
        lecturerName: 'mgr Paweł Dąbrowski',
        classType: 'EXERCISE',
        weekday: 5,
        startTime: '08:30', endTime: '10:00',
        roomCode: '1.04', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-13', startTime: '08:30', endTime: '10:00',
          roomCode: '1.04', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
      {
        sourceKey: 'mock-PZ-L3-5-1015',
        subjectName: 'Projekt zespołowy',
        groupId: l3Id,
        lecturerName: 'dr Anna Nowak',
        classType: 'LAB',
        weekday: 5,
        startTime: '10:15', endTime: '11:45',
        roomCode: '2.14', deliveryMode: 'IN_PERSON',
        occurrence: {
          date: '2026-11-13', startTime: '10:15', endTime: '11:45',
          roomCode: '2.14', deliveryMode: 'IN_PERSON', status: 'SCHEDULED',
        },
      },
    ];

    for (const cls of classes) {
      const { rows: seriesRows } = await client.query<{ id: string }>(
        `INSERT INTO class_series
           (plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id,
            room_id, class_type, weekday, start_time, end_time, delivery_mode,
            recurrence, source_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'WEEKLY', $12)
         ON CONFLICT (cohort_id, source_key) WHERE source_key IS NOT NULL DO NOTHING
         RETURNING id`,
        [
          importId,
          cohortId,
          subjects[cls.subjectName],
          cls.groupId,
          lec[cls.lecturerName],
          cls.roomCode ? rooms[cls.roomCode] : null,
          cls.classType,
          cls.weekday,
          cls.startTime,
          cls.endTime,
          cls.deliveryMode,
          cls.sourceKey,
        ],
      );

      let seriesId: string;
      if (seriesRows.length > 0) {
        seriesId = seriesRows[0].id;
      } else {
        const existing = await client.query<{ id: string }>(
          'SELECT id FROM class_series WHERE cohort_id = $1 AND source_key = $2',
          [cohortId, cls.sourceKey],
        );
        seriesId = existing.rows[0].id;
      }

      const occ = cls.occurrence;
      const sourceRoomId = cls.roomCode ? rooms[cls.roomCode] : null;

      const existingOcc = await client.query<{ id: string }>(
        'SELECT id FROM class_occurrence WHERE class_series_id = $1 AND date = $2',
        [seriesId, occ.date],
      );
      if (existingOcc.rows.length === 0) {
        await client.query(
          `INSERT INTO class_occurrence
             (class_series_id, date, start_time, end_time, room_id, delivery_mode,
              status, has_conflict, source_start_time, source_end_time,
              source_room_id, source_delivery_mode)
           VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8, $9, $10, $11)`,
          [
            seriesId,
            occ.date,
            occ.startTime,
            occ.endTime,
            occ.roomCode ? rooms[occ.roomCode] : null,
            occ.deliveryMode,
            occ.status,
            cls.startTime,
            cls.endTime,
            sourceRoomId,
            cls.deliveryMode,
          ],
        );
      }
    }

    await client.query('COMMIT');
    console.log('seed-plan: demo plan inserted successfully.');
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* preserve original */ }
    throw error;
  } finally {
    client.release();
  }
}

function isExecutedDirectly(): boolean {
  return Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isExecutedDirectly()) {
  loadLocalEnv();
  try {
    const config = loadConfig();
    const pool = createPool(config.databaseUrl);
    try {
      await seedPlan(pool);
    } finally {
      await pool.end();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`db:seed-plan failed: ${message}`);
    process.exit(1);
  }
}
