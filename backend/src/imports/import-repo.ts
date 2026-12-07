import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { ParsedClassEntry, ParsePlanResult, Recurrence } from './plan-parser.ts';

export interface ImportPlanInput {
  cohortId: string;
  uploadedBy: string;
  fileName: string;
  fileBuffer: Buffer;
  parsed: ParsePlanResult;
}

export interface ImportPlanSuccess {
  found: true;
  importId: string;
  cohortId: string;
  status: 'COMPLETED';
  fileName: string;
  fileSize: number;
  fileSha256: string;
  newCount: number;
  changedCount: number;
  conflictCount: number;
  planVersion: number;
  planHash: string;
  report: {
    warnings: string[];
    errors: string[];
  };
  completedAt: string;
}

export type ImportPlanResult = { found: false } | ImportPlanSuccess;

export interface PlanImportRepo {
  importPlan(input: ImportPlanInput): Promise<ImportPlanResult>;
}

const SEMESTER_WEEKS = 15;

function parseStartYear(academicYear: string): number {
  const m = academicYear.match(/(\d{4})/);
  return m ? Number(m[1]) : new Date().getUTCFullYear();
}

function addUtcDays(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Generates ISO YYYY-MM-DD occurrence dates for a semester based on academic year,
 * semester parity (odd = winter Oct start, even = summer Feb start), weekday (1..7),
 * and recurrence.
 */
export function buildOccurrenceDates(
  academicYear: string,
  semester: number,
  weekday: number,
  recurrence: Recurrence,
): string[] {
  const startYear = parseStartYear(academicYear);
  const isWinter = semester % 2 === 1;
  const anchor = isWinter
    ? new Date(Date.UTC(startYear, 9, 1))
    : new Date(Date.UTC(startYear + 1, 1, 22));

  // JS getUTCDay(): Sun=0..Sat=6; convert to ISO weekday Mon=1..Sun=7
  const anchorIsoDay = anchor.getUTCDay() === 0 ? 7 : anchor.getUTCDay();
  const offsetToMonday = anchorIsoDay === 1 ? 0 : 8 - anchorIsoDay;
  const firstMonday = addUtcDays(anchor, offsetToMonday);
  const firstClassDay = addUtcDays(firstMonday, weekday - 1);

  const dates: string[] = [];
  for (let week = 0; week < SEMESTER_WEEKS; week += 1) {
    if (recurrence === 'WEEK_A' && week % 2 !== 0) continue;
    if (recurrence === 'WEEK_B' && week % 2 !== 1) continue;
    dates.push(formatUtcDate(addUtcDays(firstClassDay, week * 7)));
  }
  return dates;
}

async function upsertGroups(
  client: PoolClient,
  cohortId: string,
  groups: ParsePlanResult['groups'],
): Promise<Map<string, string>> {
  const groupIds = new Map<string, string>();

  for (const group of groups) {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO student_group (cohort_id, code, kind)
       VALUES ($1, $2, $3)
       ON CONFLICT (cohort_id, code) DO UPDATE SET code = EXCLUDED.code
       RETURNING id`,
      [cohortId, group.code, group.kind],
    );
    groupIds.set(group.code, rows[0].id);
  }

  for (const group of groups) {
    if (!group.parentCode || group.parentCode === group.code) continue;
    const childId = groupIds.get(group.code);
    const parentId = groupIds.get(group.parentCode);
    if (!childId || !parentId || childId === parentId) continue;

    await client.query(
      `UPDATE student_group
       SET parent_group_id = $1
       WHERE id = $2 AND cohort_id = $3 AND parent_group_id IS NULL`,
      [parentId, childId, cohortId],
    );
  }

  return groupIds;
}

async function upsertSubject(
  client: PoolClient,
  name: string,
  preferredCode: string,
  cache: Map<string, string>,
): Promise<string> {
  const cached = cache.get(name);
  if (cached) return cached;

  const existing = await client.query<{ id: string }>(
    'SELECT id FROM subject WHERE name = $1',
    [name],
  );
  if (existing.rows.length > 0) {
    cache.set(name, existing.rows[0].id);
    return existing.rows[0].id;
  }

  let candidateCode = preferredCode;
  let suffix = 2;
  while (true) {
    const collision = await client.query<{ id: string }>(
      'SELECT id FROM subject WHERE code = $1',
      [candidateCode],
    );
    if (collision.rows.length === 0) break;
    candidateCode = `${preferredCode}${suffix}`;
    suffix += 1;
  }

  const inserted = await client.query<{ id: string }>(
    `INSERT INTO subject (name, code)
     VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [name, candidateCode],
  );
  cache.set(name, inserted.rows[0].id);
  return inserted.rows[0].id;
}

async function upsertRoom(
  client: PoolClient,
  code: string | null,
  cache: Map<string, string>,
): Promise<string | null> {
  if (!code) return null;
  const cached = cache.get(code);
  if (cached) return cached;

  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO room (code)
     VALUES ($1)
     ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
     RETURNING id`,
    [code],
  );
  cache.set(code, rows[0].id);
  return rows[0].id;
}

async function upsertLecturer(
  client: PoolClient,
  entry: ParsedClassEntry,
  cache: Map<string, string>,
): Promise<string> {
  const cached = cache.get(entry.lecturerDisplayName);
  if (cached) return cached;

  const existing = await client.query<{ id: string }>(
    'SELECT id FROM lecturer WHERE display_name = $1 LIMIT 1',
    [entry.lecturerDisplayName],
  );
  if (existing.rows.length > 0) {
    cache.set(entry.lecturerDisplayName, existing.rows[0].id);
    return existing.rows[0].id;
  }

  const inserted = await client.query<{ id: string }>(
    `INSERT INTO lecturer (first_name, last_name, display_name)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [entry.lecturerFirstName, entry.lecturerLastName, entry.lecturerDisplayName],
  );
  cache.set(entry.lecturerDisplayName, inserted.rows[0].id);
  return inserted.rows[0].id;
}

export function createPlanImportRepo(pool: Pool): PlanImportRepo {
  return {
    async importPlan({ cohortId, uploadedBy, fileName, fileBuffer, parsed }) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const cohortResult = await client.query<{
          id: string;
          academic_year: string;
          semester: number;
          plan_version: number;
        }>(
          `SELECT id, academic_year, semester, plan_version
           FROM cohort
           WHERE id = $1
           FOR UPDATE`,
          [cohortId],
        );
        if (cohortResult.rows.length === 0) {
          await client.query('ROLLBACK');
          return { found: false };
        }
        const cohort = cohortResult.rows[0];

        const fileSha256 = createHash('sha256').update(fileBuffer).digest('hex');
        const importInsert = await client.query<{ id: string }>(
          `INSERT INTO plan_import
             (cohort_id, uploaded_by, status, file_name, file_size, file_sha256, file_bytes)
           VALUES ($1, $2, 'IN_PROGRESS', $3, $4, $5, $6)
           RETURNING id`,
          [cohortId, uploadedBy, fileName, fileBuffer.length, fileSha256, fileBuffer],
        );
        const importId = importInsert.rows[0].id;

        // Replace existing semester plan for this cohort while keeping student_group & memberships.
        await client.query('DELETE FROM class_series WHERE cohort_id = $1', [cohortId]);

        const groupIds = await upsertGroups(client, cohortId, parsed.groups);
        const subjectCache = new Map<string, string>();
        const roomCache = new Map<string, string>();
        const lecturerCache = new Map<string, string>();
        const sourceKeyCounts = new Map<string, number>();

        let newCount = 0;

        for (const entry of parsed.entries) {
          const subjectId = await upsertSubject(client, entry.subjectName, entry.subjectCode, subjectCache);
          const roomId = await upsertRoom(client, entry.roomCode, roomCache);
          const lecturerId = await upsertLecturer(client, entry, lecturerCache);
          const groupId = groupIds.get(entry.groupCode) ?? null;

          const baseKey = `${entry.subjectCode}:${entry.classType}:${entry.groupCode}:${entry.weekday}:${entry.startTime}:${entry.endTime}`;
          const seenCount = sourceKeyCounts.get(baseKey) ?? 0;
          sourceKeyCounts.set(baseKey, seenCount + 1);
          const sourceKey = seenCount === 0 ? baseKey : `${baseKey}:${seenCount}`;

          const seriesResult = await client.query<{ id: string }>(
            `INSERT INTO class_series (
               plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
               class_type, class_type_raw, weekday, start_time, end_time,
               delivery_mode, recurrence, recurrence_note, source_key
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
             RETURNING id`,
            [
              importId,
              cohortId,
              subjectId,
              groupId,
              lecturerId,
              roomId,
              entry.classType,
              entry.classTypeRaw,
              entry.weekday,
              entry.startTime,
              entry.endTime,
              entry.deliveryMode,
              entry.recurrence,
              entry.recurrenceNote,
              sourceKey,
            ],
          );
          const seriesId = seriesResult.rows[0].id;
          newCount += 1;

          const dates = buildOccurrenceDates(
            cohort.academic_year,
            cohort.semester,
            entry.weekday,
            entry.recurrence,
          );
          if (dates.length > 0) {
            await client.query(
              `INSERT INTO class_occurrence (
                 class_series_id, date, start_time, end_time, room_id, delivery_mode, status,
                 source_start_time, source_end_time, source_room_id, source_delivery_mode
               )
               SELECT $1, d::date, $2::time, $3::time, $4, $5, 'SCHEDULED',
                      $2::time, $3::time, $4, $5
               FROM unnest($6::date[]) AS d`,
              [seriesId, entry.startTime, entry.endTime, roomId, entry.deliveryMode, dates],
            );
          }
        }

        const planHash =
          'sha256:' +
          createHash('sha256').update(JSON.stringify(parsed.entries)).digest('hex');

        const cohortUpdate = await client.query<{ plan_version: number }>(
          `UPDATE cohort
           SET plan_version = plan_version + 1,
               plan_hash = $2,
               updated_at = now()
           WHERE id = $1
           RETURNING plan_version`,
          [cohortId, planHash],
        );
        const planVersion = cohortUpdate.rows[0].plan_version;

        const report = {
          warnings: parsed.warnings,
          errors: parsed.errors,
        };

        const importUpdate = await client.query<{ completed_at: Date }>(
          `UPDATE plan_import
           SET status = 'COMPLETED',
               new_count = $2,
               changed_count = 0,
               conflict_count = 0,
               report = $3::jsonb,
               completed_at = now()
           WHERE id = $1
           RETURNING completed_at`,
          [importId, newCount, JSON.stringify(report)],
        );

        await client.query('COMMIT');

        return {
          found: true,
          importId,
          cohortId,
          status: 'COMPLETED',
          fileName,
          fileSize: fileBuffer.length,
          fileSha256,
          newCount,
          changedCount: 0,
          conflictCount: 0,
          planVersion,
          planHash,
          report,
          completedAt: importUpdate.rows[0].completed_at.toISOString(),
        };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
