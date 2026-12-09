import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { CohortTarget, ParsedClassEntry, ParsePlanResult, Recurrence } from './plan-parser.ts';

export interface CohortMetadata extends CohortTarget {
  id: string;
  studyMode: 'FULL_TIME' | 'PART_TIME';
  academicYear: string;
}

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
  status: 'COMPLETED' | 'ERROR';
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
  findCohort(cohortId: string): Promise<CohortMetadata | null>;
  importPlan(input: ImportPlanInput): Promise<ImportPlanResult>;
}

const MS_PER_DAY = 86_400_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const OCCURRENCE_BATCH_SIZE = 2000;

function parseStartYear(academicYear: string): number {
  const match = academicYear.match(/(\d{4})/);
  return match ? Number(match[1]) : new Date().getUTCFullYear();
}

function parseIsoDate(value: string): Date | null {
  if (!ISO_DATE_RE.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addIsoDays(value: string, days: number): string {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return formatUtcDate(parsed);
}

function isoWeekday(value: string): number {
  const parsed = parseIsoDate(value);
  if (!parsed) {
    throw new Error(`Invalid ISO date: ${value}`);
  }
  const day = parsed.getUTCDay();
  return day === 0 ? 7 : day;
}

function mondayOfWeek(value: string): string {
  return addIsoDays(value, -(isoWeekday(value) - 1));
}

function weekParity(dateStr: string, anchorDateStr: string): 'A' | 'B' {
  const dateMonday = parseIsoDate(mondayOfWeek(dateStr));
  const anchorMonday = parseIsoDate(mondayOfWeek(anchorDateStr));
  if (!dateMonday || !anchorMonday) {
    throw new Error('Invalid date for week parity');
  }
  const diffDays = Math.round((dateMonday.getTime() - anchorMonday.getTime()) / MS_PER_DAY);
  const weekOffset = Math.round(diffDays / 7);
  return ((weekOffset % 2) + 2) % 2 === 0 ? 'A' : 'B';
}

function defaultSemesterWindow(academicYear: string, semester: number): {
  startDate: string;
  endDate: string;
  weekAStart: string;
  daysOff: Set<string>;
} {
  const startYear = parseStartYear(academicYear);
  const isWinter = semester % 2 === 1;

  if (isWinter) {
    const startDate = `${startYear}-10-01`;
    const endDate = `${startYear + 1}-02-02`;
    const weekAStart = mondayOfWeek(startDate);
    const daysOff = new Set<string>([`${startYear}-11-01`, `${startYear}-11-11`]);
    let cur = `${startYear}-12-23`;
    const breakEnd = `${startYear + 1}-01-06`;
    while (cur <= breakEnd) {
      daysOff.add(cur);
      cur = addIsoDays(cur, 1);
    }
    return { startDate, endDate, weekAStart, daysOff };
  }

  const startDate = `${startYear + 1}-02-22`;
  const endDate = `${startYear + 1}-06-20`;
  const weekAStart = mondayOfWeek(startDate);
  const daysOff = new Set<string>([`${startYear + 1}-05-01`, `${startYear + 1}-05-03`]);
  return { startDate, endDate, weekAStart, daysOff };
}

function parseDatesFromNote(note: string, startDate: string, endDate: string): string[] {
  const found = new Set<string>();

  for (const match of note.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? []) {
    if (parseIsoDate(match) && match >= startDate && match <= endDate) {
      found.add(match);
    }
  }

  for (const match of note.match(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/g) ?? []) {
    const [day, month, year] = match.split('.').map(Number);
    const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (parseIsoDate(iso) && iso >= startDate && iso <= endDate) {
      found.add(iso);
    }
  }

  const shortRe = /\b(\d{1,2})\.(\d{1,2})\b(?!\.\d{4})/g;
  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));
  let shortMatch: RegExpExecArray | null;
  while ((shortMatch = shortRe.exec(note)) !== null) {
    const day = Number(shortMatch[1]);
    const month = Number(shortMatch[2]);
    for (let year = startYear; year <= endYear; year += 1) {
      const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (parseIsoDate(iso) && iso >= startDate && iso <= endDate) {
        found.add(iso);
      }
    }
  }

  return [...found].sort();
}

/**
 * Generates ISO YYYY-MM-DD occurrence dates for a semester based on academic year,
 * semester parity, weekday (1..7), recurrence, and optional recurrenceNote (exclusions,
 * half-semester ranges, biweekly anchors, or explicit date lists).
 */
export function buildOccurrenceDates(
  academicYear: string,
  semester: number,
  weekday: number,
  recurrence: Recurrence,
  recurrenceNote: string | null = null,
): string[] {
  const { startDate, endDate, weekAStart, daysOff } = defaultSemesterWindow(academicYear, semester);

  if (recurrence === 'SELECTED_DATES') {
    if (!recurrenceNote) return [];
    return parseDatesFromNote(recurrenceNote, startDate, endDate).filter((d) => !daysOff.has(d));
  }

  const startWd = isoWeekday(startDate);
  const delta = (weekday - startWd + 7) % 7;
  let current = addIsoDays(startDate, delta);
  let candidates: string[] = [];

  while (current <= endDate) {
    if (!daysOff.has(current)) {
      candidates.push(current);
    }
    current = addIsoDays(current, 7);
  }

  const note = recurrenceNote ?? '';
  const startAnchorMatch = note.match(/\bod\s+(\d{1,2}\.\d{1,2}(?:\.\d{4})?)/i);
  if (startAnchorMatch) {
    const parsedAnchors = parseDatesFromNote(startAnchorMatch[1], startDate, endDate);
    const anchorDate = parsedAnchors[0];
    if (anchorDate) {
      candidates = candidates.filter((d) => d >= anchorDate && weekParity(d, anchorDate) === 'A');
    }
  } else if (recurrence === 'WEEK_A' || recurrence === 'WEEK_B') {
    const expectedParity = recurrence === 'WEEK_A' ? 'A' : 'B';
    candidates = candidates.filter((d) => weekParity(d, weekAStart) === expectedParity);
  }

  if (/\bII\s+połow/i.test(note)) {
    candidates = candidates.slice(Math.floor(candidates.length / 2));
  } else if (/\bI\s+połow/i.test(note)) {
    candidates = candidates.slice(0, Math.ceil(candidates.length / 2));
  }

  const excludedMatch = note.match(/\bbez\s+(.+)$/i);
  if (excludedMatch) {
    const excluded = new Set(parseDatesFromNote(excludedMatch[1], startDate, endDate));
    candidates = candidates.filter((d) => !excluded.has(d));
  }

  return candidates;
}

function buildPlanHash(entries: readonly ParsedClassEntry[]): string {
  const canonical = entries.map((entry) => ({
    weekday: entry.weekday,
    subjectName: entry.subjectName,
    subjectCode: entry.subjectCode,
    lecturerDisplayName: entry.lecturerDisplayName,
    classType: entry.classType,
    classTypeRaw: entry.classTypeRaw,
    groupCode: entry.groupCode,
    parentGroupCode: entry.parentGroupCode,
    groupKind: entry.groupKind,
    roomCode: entry.roomCode,
    deliveryMode: entry.deliveryMode,
    startTime: entry.startTime,
    endTime: entry.endTime,
    recurrence: entry.recurrence,
    recurrenceNote: entry.recurrenceNote,
  }));
  return 'sha256:' + createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

async function upsertGroups(
  client: PoolClient,
  cohortId: string,
  groups: ParsePlanResult['groups'],
): Promise<Map<string, string>> {
  const groupIds = new Map<string, string>();
  if (groups.length === 0) return groupIds;

  const codes = groups.map((g) => g.code);
  const kinds = groups.map((g) => g.kind);

  const { rows } = await client.query<{ id: string; code: string }>(
    `INSERT INTO student_group (cohort_id, code, kind)
     SELECT $1, u.code, u.kind::group_kind
     FROM unnest($2::text[], $3::text[]) AS u(code, kind)
     ON CONFLICT (cohort_id, code) DO UPDATE SET code = EXCLUDED.code
     RETURNING id, code`,
    [cohortId, codes, kinds],
  );
  for (const row of rows) {
    groupIds.set(row.code, row.id);
  }

  const childIds: string[] = [];
  const parentIds: string[] = [];
  const clearParentIds: string[] = [];

  for (const group of groups) {
    const childId = groupIds.get(group.code);
    if (!childId || group.parentCode === undefined) continue;

    if (group.parentCode && group.parentCode !== group.code) {
      const parentId = groupIds.get(group.parentCode);
      if (parentId && parentId !== childId) {
        childIds.push(childId);
        parentIds.push(parentId);
        continue;
      }
    }
    clearParentIds.push(childId);
  }

  if (childIds.length > 0) {
    await client.query(
      `UPDATE student_group AS sg
       SET parent_group_id = u.parent_id
       FROM unnest($1::uuid[], $2::uuid[]) AS u(child_id, parent_id)
       WHERE sg.id = u.child_id
         AND sg.cohort_id = $3
         AND sg.parent_group_id IS DISTINCT FROM u.parent_id`,
      [childIds, parentIds, cohortId],
    );
  }

  if (clearParentIds.length > 0) {
    await client.query(
      `UPDATE student_group
       SET parent_group_id = NULL
       WHERE id = ANY($1::uuid[])
         AND cohort_id = $2
         AND parent_group_id IS NOT NULL`,
      [clearParentIds, cohortId],
    );
  }

  return groupIds;
}

async function upsertSubjects(
  client: PoolClient,
  entries: readonly ParsedClassEntry[],
): Promise<Map<string, string>> {
  const subjectIds = new Map<string, string>();
  const preferredByName = new Map<string, string>();
  for (const entry of entries) {
    if (!preferredByName.has(entry.subjectName)) {
      preferredByName.set(entry.subjectName, entry.subjectCode);
    }
  }
  if (preferredByName.size === 0) return subjectIds;

  const allNames = [...preferredByName.keys()];
  const existing = await client.query<{ id: string; name: string }>(
    'SELECT id, name FROM subject WHERE name = ANY($1::text[])',
    [allNames],
  );
  for (const row of existing.rows) {
    subjectIds.set(row.name, row.id);
  }

  const missingNames = allNames.filter((name) => !subjectIds.has(name));
  if (missingNames.length === 0) return subjectIds;

  const usedCodesResult = await client.query<{ code: string }>('SELECT code FROM subject');
  const usedCodes = new Set(usedCodesResult.rows.map((r) => r.code));

  const insertNames: string[] = [];
  const insertCodes: string[] = [];
  for (const name of missingNames) {
    const baseCode = preferredByName.get(name)!;
    let candidate = baseCode;
    let suffix = 2;
    while (usedCodes.has(candidate)) {
      candidate = `${baseCode}${suffix}`;
      suffix += 1;
    }
    usedCodes.add(candidate);
    insertNames.push(name);
    insertCodes.push(candidate);
  }

  const inserted = await client.query<{ id: string; name: string }>(
    `INSERT INTO subject (name, code)
     SELECT u.name, u.code
     FROM unnest($1::text[], $2::text[]) AS u(name, code)
     ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, name`,
    [insertNames, insertCodes],
  );
  for (const row of inserted.rows) {
    subjectIds.set(row.name, row.id);
  }

  return subjectIds;
}

async function upsertRooms(
  client: PoolClient,
  entries: readonly ParsedClassEntry[],
): Promise<Map<string, string>> {
  const roomIds = new Map<string, string>();
  const uniqueCodes = [...new Set(entries.map((e) => e.roomCode).filter((c): c is string => Boolean(c)))];
  if (uniqueCodes.length === 0) return roomIds;

  const { rows } = await client.query<{ id: string; code: string }>(
    `INSERT INTO room (code)
     SELECT u.code
     FROM unnest($1::text[]) AS u(code)
     ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code
     RETURNING id, code`,
    [uniqueCodes],
  );
  for (const row of rows) {
    roomIds.set(row.code, row.id);
  }

  return roomIds;
}

async function upsertLecturers(
  client: PoolClient,
  entries: readonly ParsedClassEntry[],
): Promise<Map<string, string>> {
  const lecturerIds = new Map<string, string>();
  const byDisplayName = new Map<string, { firstName: string; lastName: string }>();

  for (const entry of entries) {
    if (!entry.lecturerDisplayName) continue;
    if (!byDisplayName.has(entry.lecturerDisplayName)) {
      byDisplayName.set(entry.lecturerDisplayName, {
        firstName: entry.lecturerFirstName ?? '',
        lastName: entry.lecturerLastName ?? '',
      });
    }
  }
  if (byDisplayName.size === 0) return lecturerIds;

  const displayNames = [...byDisplayName.keys()];
  const existing = await client.query<{ id: string; display_name: string }>(
    'SELECT id, display_name FROM lecturer WHERE display_name = ANY($1::text[])',
    [displayNames],
  );
  for (const row of existing.rows) {
    if (!lecturerIds.has(row.display_name)) {
      lecturerIds.set(row.display_name, row.id);
    }
  }

  const missingDisplay: string[] = [];
  const missingFirst: string[] = [];
  const missingLast: string[] = [];
  for (const displayName of displayNames) {
    if (lecturerIds.has(displayName)) continue;
    const names = byDisplayName.get(displayName)!;
    missingDisplay.push(displayName);
    missingFirst.push(names.firstName);
    missingLast.push(names.lastName);
  }

  if (missingDisplay.length > 0) {
    const inserted = await client.query<{ id: string; display_name: string }>(
      `INSERT INTO lecturer (first_name, last_name, display_name)
       SELECT u.first_name, u.last_name, u.display_name
       FROM unnest($1::text[], $2::text[], $3::text[]) AS u(first_name, last_name, display_name)
       RETURNING id, display_name`,
      [missingFirst, missingLast, missingDisplay],
    );
    for (const row of inserted.rows) {
      lecturerIds.set(row.display_name, row.id);
    }
  }

  return lecturerIds;
}

export function createPlanImportRepo(pool: Pool): PlanImportRepo {
  return {
    async findCohort(cohortId) {
      const { rows } = await pool.query<{
        id: string;
        field_name: string;
        degree: 'FIRST' | 'SECOND';
        study_mode: 'FULL_TIME' | 'PART_TIME';
        academic_year: string;
        semester: number;
        specialization: string | null;
      }>(
        `SELECT c.id, fs.name AS field_name, fs.degree, fs.study_mode,
                c.academic_year, c.semester, c.specialization
         FROM cohort c
         JOIN field_of_study fs ON fs.id = c.field_of_study_id
         WHERE c.id = $1`,
        [cohortId],
      );
      if (rows.length === 0) return null;
      const row = rows[0];
      return {
        id: row.id,
        fieldName: row.field_name,
        degree: row.degree,
        studyMode: row.study_mode,
        academicYear: row.academic_year,
        semester: row.semester,
        specialization: row.specialization,
      };
    },

    async importPlan({ cohortId, uploadedBy, fileName, fileBuffer, parsed }) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('BEGIN');

        const cohortResult = await client.query<{
          id: string;
          academic_year: string;
          semester: number;
          plan_version: number;
          plan_hash: string | null;
        }>(
          `SELECT id, academic_year, semester, plan_version, plan_hash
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
        const report = {
          warnings: parsed.warnings,
          errors: parsed.errors,
        };

        if (parsed.entries.length === 0) {
          const errorUpdate = await client.query<{ completed_at: Date }>(
            `UPDATE plan_import
             SET status = 'ERROR',
                 new_count = 0,
                 changed_count = 0,
                 conflict_count = 0,
                 report = $2::jsonb,
                 completed_at = now()
             WHERE id = $1
             RETURNING completed_at`,
            [importId, JSON.stringify(report)],
          );

          await client.query('COMMIT');

          return {
            found: true,
            importId,
            cohortId,
            status: 'ERROR',
            fileName,
            fileSize: fileBuffer.length,
            fileSha256,
            newCount: 0,
            changedCount: 0,
            conflictCount: 0,
            planVersion: cohort.plan_version,
            planHash: cohort.plan_hash ?? 'sha256:empty',
            report,
            completedAt: errorUpdate.rows[0].completed_at.toISOString(),
          };
        }

        // Replace existing semester plan for this cohort while keeping student_group & memberships.
        await client.query('DELETE FROM class_series WHERE cohort_id = $1', [cohortId]);

        const groupIds = await upsertGroups(client, cohortId, parsed.groups);
        const subjectIds = await upsertSubjects(client, parsed.entries);
        const roomIds = await upsertRooms(client, parsed.entries);
        const lecturerIds = await upsertLecturers(client, parsed.entries);

        const sourceKeyCounts = new Map<string, number>();
        const seriesSubjectIds: string[] = [];
        const seriesGroupIds: Array<string | null> = [];
        const seriesLecturerIds: Array<string | null> = [];
        const seriesRoomIds: Array<string | null> = [];
        const seriesClassTypes: string[] = [];
        const seriesClassTypeRaws: Array<string | null> = [];
        const seriesWeekdays: number[] = [];
        const seriesStartTimes: string[] = [];
        const seriesEndTimes: string[] = [];
        const seriesDeliveryModes: string[] = [];
        const seriesRecurrences: string[] = [];
        const seriesRecurrenceNotes: Array<string | null> = [];
        const seriesSourceKeys: string[] = [];

        const preparedEntries: Array<{
          entry: ParsedClassEntry;
          sourceKey: string;
          roomId: string | null;
        }> = [];

        for (const entry of parsed.entries) {
          const subjectId = subjectIds.get(entry.subjectName)!;
          const roomId = entry.roomCode ? (roomIds.get(entry.roomCode) ?? null) : null;
          const lecturerId = entry.lecturerDisplayName
            ? (lecturerIds.get(entry.lecturerDisplayName) ?? null)
            : null;
          const groupId = entry.groupCode ? (groupIds.get(entry.groupCode) ?? null) : null;

          const baseKey = `${entry.subjectCode}:${entry.classType}:${entry.groupCode ?? 'ALL'}:${entry.weekday}:${entry.startTime}:${entry.endTime}`;
          const seenCount = sourceKeyCounts.get(baseKey) ?? 0;
          sourceKeyCounts.set(baseKey, seenCount + 1);
          const sourceKey = seenCount === 0 ? baseKey : `${baseKey}:${seenCount}`;

          seriesSubjectIds.push(subjectId);
          seriesGroupIds.push(groupId);
          seriesLecturerIds.push(lecturerId);
          seriesRoomIds.push(roomId);
          seriesClassTypes.push(entry.classType);
          seriesClassTypeRaws.push(entry.classTypeRaw);
          seriesWeekdays.push(entry.weekday);
          seriesStartTimes.push(entry.startTime);
          seriesEndTimes.push(entry.endTime);
          seriesDeliveryModes.push(entry.deliveryMode);
          seriesRecurrences.push(entry.recurrence);
          seriesRecurrenceNotes.push(entry.recurrenceNote);
          seriesSourceKeys.push(sourceKey);

          preparedEntries.push({ entry, sourceKey, roomId });
        }

        const seriesResult = await client.query<{ id: string; source_key: string }>(
          `INSERT INTO class_series (
             plan_import_id, cohort_id, subject_id, student_group_id, lecturer_id, room_id,
             class_type, class_type_raw, weekday, start_time, end_time,
             delivery_mode, recurrence, recurrence_note, source_key
           )
           SELECT $1, $2, u.subject_id, u.student_group_id, u.lecturer_id, u.room_id,
                  u.class_type::class_type, u.class_type_raw, u.weekday, u.start_time, u.end_time,
                  u.delivery_mode::delivery_mode, u.recurrence::recurrence, u.recurrence_note, u.source_key
           FROM unnest(
             $3::uuid[], $4::uuid[], $5::uuid[], $6::uuid[], $7::text[], $8::text[],
             $9::smallint[], $10::time[], $11::time[], $12::text[], $13::text[], $14::text[], $15::text[]
           ) AS u(
             subject_id, student_group_id, lecturer_id, room_id, class_type, class_type_raw,
             weekday, start_time, end_time, delivery_mode, recurrence, recurrence_note, source_key
           )
           RETURNING id, source_key`,
          [
            importId,
            cohortId,
            seriesSubjectIds,
            seriesGroupIds,
            seriesLecturerIds,
            seriesRoomIds,
            seriesClassTypes,
            seriesClassTypeRaws,
            seriesWeekdays,
            seriesStartTimes,
            seriesEndTimes,
            seriesDeliveryModes,
            seriesRecurrences,
            seriesRecurrenceNotes,
            seriesSourceKeys,
          ],
        );

        const seriesIdBySourceKey = new Map<string, string>();
        for (const row of seriesResult.rows) {
          seriesIdBySourceKey.set(row.source_key, row.id);
        }

        const occSeriesIds: string[] = [];
        const occDates: string[] = [];
        const occStartTimes: string[] = [];
        const occEndTimes: string[] = [];
        const occRoomIds: Array<string | null> = [];
        const occDeliveryModes: string[] = [];

        for (const { entry, sourceKey, roomId } of preparedEntries) {
          const seriesId = seriesIdBySourceKey.get(sourceKey)!;
          const dates = buildOccurrenceDates(
            cohort.academic_year,
            cohort.semester,
            entry.weekday,
            entry.recurrence,
            entry.recurrenceNote,
          );
          for (const date of dates) {
            occSeriesIds.push(seriesId);
            occDates.push(date);
            occStartTimes.push(entry.startTime);
            occEndTimes.push(entry.endTime);
            occRoomIds.push(roomId);
            occDeliveryModes.push(entry.deliveryMode);
          }
        }

        for (let offset = 0; offset < occSeriesIds.length; offset += OCCURRENCE_BATCH_SIZE) {
          const end = offset + OCCURRENCE_BATCH_SIZE;
          await client.query(
            `INSERT INTO class_occurrence (
               class_series_id, date, start_time, end_time, room_id, delivery_mode, status,
               source_start_time, source_end_time, source_room_id, source_delivery_mode
             )
             SELECT u.series_id, u.occ_date, u.start_time, u.end_time, u.room_id,
                    u.delivery_mode::delivery_mode, 'SCHEDULED'::occurrence_status,
                    u.start_time, u.end_time, u.room_id, u.delivery_mode::delivery_mode
             FROM unnest(
               $1::uuid[], $2::date[], $3::time[], $4::time[], $5::uuid[], $6::text[]
             ) AS u(series_id, occ_date, start_time, end_time, room_id, delivery_mode)`,
            [
              occSeriesIds.slice(offset, end),
              occDates.slice(offset, end),
              occStartTimes.slice(offset, end),
              occEndTimes.slice(offset, end),
              occRoomIds.slice(offset, end),
              occDeliveryModes.slice(offset, end),
            ],
          );
        }

        const newCount = preparedEntries.length;
        const planHash = buildPlanHash(parsed.entries);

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
        await client.query('ROLLBACK').catch((rollbackError) => {
          broken = rollbackError as Error;
        });
        throw error;
      } finally {
        client.release(broken);
      }
    },
  };
}
