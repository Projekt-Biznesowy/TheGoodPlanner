import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import {
  buildEffectiveOccurrences,
  mondayOfWeek,
  type ChangeKind,
  type ChangeNoticeRecord,
  type ChangeScope,
  type DateRange,
  type DeliveryMode,
  type OccurrenceRecord,
  type OccurrenceStatus,
  type PlanOccurrence,
  type Recurrence,
  type SemesterCalendar,
  type SeriesRecord,
} from './plan-expander.ts';

export interface PlanVersionData {
  cohortId: string;
  planVersion: number;
  planHash: string;
  updatedAt: string;
}

export type PlanVersionResult =
  | { status: 'no-groups' }
  | ({ status: 'ok' } & PlanVersionData);

export interface MyPlanData {
  etag: string;
  planVersion: number;
  planHash: string;
  savedAt: string;
  cohort: {
    id: string;
    facultyCode: string;
    fieldName: string;
    degree: 'FIRST' | 'SECOND';
    studyMode: 'FULL_TIME' | 'PART_TIME';
    academicYear: string;
    semester: number;
    specialization: string | null;
  };
  groups: {
    deanGroup: string;
    labGroup: string | null;
    exerciseGroup: string | null;
    languageGroup: string | null;
  };
  semester: SemesterCalendar;
  occurrences: PlanOccurrence[];
  personalization: {
    addedSeriesIds: string[];
    hiddenSeriesIds: string[];
  };
}

export type MyPlanResult =
  | { status: 'no-groups' }
  | { status: 'not-modified'; planVersion: number; planHash: string; etag: string }
  | ({ status: 'ok' } & MyPlanData);

export interface PlansRepo {
  getPlanVersion(userId: string): Promise<PlanVersionResult>;
  getMyPlan(
    userId: string,
    range?: DateRange,
    options?: { ifNoneMatch?: string },
  ): Promise<MyPlanResult>;
}

function unquoteEtagToken(value: string): string {
  let token = value.trim();
  if (token.startsWith('W/')) {
    token = token.slice(2).trim();
  }
  if (token.startsWith('"') && token.endsWith('"') && token.length >= 2) {
    token = token.slice(1, -1);
  }
  return token;
}

export function matchesIfNoneMatch(header: string | undefined, currentEtag: string): boolean {
  if (!header) return false;
  const currentToken = unquoteEtagToken(currentEtag);
  if (!currentToken) return false;
  for (const part of header.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed === '*') return true;
    if (unquoteEtagToken(trimmed) === currentToken) {
      return true;
    }
  }
  return false;
}

export function fallbackSemesterCalendar(academicYear: string, semester: number): SemesterCalendar {
  const m = academicYear.match(/(\d{4})/);
  const startYear = m ? Number(m[1]) : new Date().getUTCFullYear();
  const isWinter = semester % 2 === 1;
  if (isWinter) {
    const startDate = `${startYear}-10-01`;
    return {
      startDate,
      endDate: `${startYear + 1}-01-31`,
      weekAStart: mondayOfWeek(startDate),
      daysOff: [],
    };
  }
  const startDate = `${startYear + 1}-02-22`;
  return {
    startDate,
    endDate: `${startYear + 1}-06-30`,
    weekAStart: mondayOfWeek(startDate),
    daysOff: [],
  };
}

export function createPlansRepo(pool: Pool): PlansRepo {
  return {
    async getPlanVersion(userId: string): Promise<PlanVersionResult> {
      const { rows } = await pool.query<{
        cohort_id: string;
        plan_version: number;
        plan_hash: string | null;
        updated_at: Date;
      }>(
        `SELECT c.id AS cohort_id, c.plan_version, c.plan_hash, c.updated_at
         FROM group_membership gm
         JOIN cohort c ON c.id = gm.cohort_id
         WHERE gm.user_id = $1
         ORDER BY c.academic_year DESC, c.semester DESC, c.created_at DESC, c.id ASC
         LIMIT 1`,
        [userId],
      );

      if (rows.length === 0) {
        return { status: 'no-groups' };
      }

      const row = rows[0];
      return {
        status: 'ok',
        cohortId: row.cohort_id,
        planVersion: row.plan_version,
        planHash: row.plan_hash ?? 'sha256:empty',
        updatedAt: row.updated_at.toISOString(),
      };
    },

    async getMyPlan(
      userId: string,
      range?: DateRange,
      options?: { ifNoneMatch?: string },
    ): Promise<MyPlanResult> {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

        const cohortResult = await client.query<{
          id: string;
          faculty_code: string;
          field_name: string;
          degree: 'FIRST' | 'SECOND';
          study_mode: 'FULL_TIME' | 'PART_TIME';
          academic_year: string;
          semester: number;
          specialization: string | null;
          plan_version: number;
          plan_hash: string | null;
        }>(
          `SELECT c.id, f.code AS faculty_code, fs.name AS field_name,
                  fs.degree, fs.study_mode, c.academic_year, c.semester,
                  c.specialization, c.plan_version, c.plan_hash
           FROM group_membership gm
           JOIN cohort c ON c.id = gm.cohort_id
           JOIN field_of_study fs ON fs.id = c.field_of_study_id
           JOIN faculty f ON f.id = fs.faculty_id
           WHERE gm.user_id = $1
           ORDER BY c.academic_year DESC, c.semester DESC, c.created_at DESC, c.id ASC
           LIMIT 1`,
          [userId],
        );

        if (cohortResult.rows.length === 0) {
          await client.query('COMMIT');
          return { status: 'no-groups' };
        }

        const cohortRow = cohortResult.rows[0];
        const cohortId = cohortRow.id;

        const membershipRows = await client.query<{
          student_group_id: string;
          group_kind: string;
          group_code: string;
        }>(
          `SELECT gm.student_group_id, gm.group_kind, sg.code AS group_code
           FROM group_membership gm
           JOIN student_group sg ON sg.id = gm.student_group_id
           WHERE gm.user_id = $1 AND gm.cohort_id = $2
           ORDER BY sg.code ASC`,
          [userId, cohortId],
        );

        if (membershipRows.rows.length === 0) {
          await client.query('COMMIT');
          return { status: 'no-groups' };
        }

        const groupIds = membershipRows.rows.map((r) => r.student_group_id);

        let deanGroup = '';
        let labGroup: string | null = null;
        let exerciseGroup: string | null = null;
        let languageGroup: string | null = null;

        for (const m of membershipRows.rows) {
          if (m.group_kind === 'DEAN') deanGroup = m.group_code;
          else if (m.group_kind === 'LAB') labGroup = m.group_code;
          else if (m.group_kind === 'EXERCISE') exerciseGroup = m.group_code;
          else if (m.group_kind === 'LANGUAGE') languageGroup = m.group_code;
        }

        const semesterKind = cohortRow.semester % 2 === 1 ? 'WINTER' : 'SUMMER';

        const calResult = await client.query<{
          id: string;
          start_date: string;
          end_date: string;
          week_a_start: string;
        }>(
          `SELECT id, start_date::text, end_date::text, week_a_start::text
           FROM semester_calendar
           WHERE academic_year = $1 AND semester_kind = $2::semester_kind`,
          [cohortRow.academic_year, semesterKind],
        );

        let calendar: SemesterCalendar;
        if (calResult.rows.length > 0) {
          const calRow = calResult.rows[0];
          const daysOffResult = await client.query<{ date: string; label: string }>(
            `SELECT date::text, label
             FROM semester_day_off
             WHERE semester_calendar_id = $1
             ORDER BY date ASC`,
            [calRow.id],
          );
          calendar = {
            startDate: calRow.start_date,
            endDate: calRow.end_date,
            weekAStart: calRow.week_a_start,
            daysOff: daysOffResult.rows,
          };
        } else {
          calendar = fallbackSemesterCalendar(cohortRow.academic_year, cohortRow.semester);
        }

        const entryResult = await client.query<{
          entry_type: string;
          class_series_id: string | null;
        }>(
          `SELECT DISTINCT pe.entry_type::text, pe.class_series_id
           FROM plan_entry pe
           JOIN class_series cs ON cs.id = pe.class_series_id
           WHERE pe.user_id = $1 AND cs.cohort_id = $2
           ORDER BY pe.class_series_id ASC, pe.entry_type::text ASC`,
          [userId, cohortId],
        );

        const addedSeriesIds: string[] = [];
        const hiddenSeriesIds: string[] = [];
        for (const entry of entryResult.rows) {
          if (!entry.class_series_id) continue;
          if (entry.entry_type === 'ADDED_CLASS') addedSeriesIds.push(entry.class_series_id);
          else if (entry.entry_type === 'HIDDEN_CLASS') hiddenSeriesIds.push(entry.class_series_id);
        }

        const sigResult = await client.query<{
          series_sig: string;
          occ_sig: string;
          notice_sig: string;
        }>(
          `WITH visible_series AS (
             SELECT cs.id, cs.created_at
             FROM class_series cs
             WHERE cs.cohort_id = $1
               AND (cs.student_group_id = ANY($2::uuid[]) OR cs.student_group_id IS NULL)
           ),
           visible_occ AS (
             SELECT co.id, co.updated_at
             FROM class_occurrence co
             JOIN visible_series vs ON vs.id = co.class_series_id
           ),
           visible_notices AS (
             SELECT cn.id, cn.status::text AS status
             FROM change_notice cn
             WHERE cn.status = 'ACTIVE'
               AND (
                 cn.class_series_id IN (SELECT id FROM visible_series)
                 OR cn.class_occurrence_id IN (SELECT id FROM visible_occ)
               )
           )
           SELECT
             (SELECT count(*)::text || ':' || coalesce(max(created_at)::text, '') FROM visible_series) AS series_sig,
             (SELECT count(*)::text || ':' || coalesce(max(updated_at)::text, '') FROM visible_occ) AS occ_sig,
             (SELECT coalesce(string_agg(id::text || ':' || status, ',' ORDER BY id ASC), '') FROM visible_notices) AS notice_sig`,
          [cohortId, groupIds],
        );

        const planHash = cohortRow.plan_hash ?? 'sha256:empty';
        const sigRow = sigResult.rows[0];
        const etagDigest = createHash('sha256')
          .update(
            JSON.stringify({
              cohortId,
              planVersion: cohortRow.plan_version,
              planHash,
              groupIds,
              range: range ?? null,
              calendar,
              personalization: { addedSeriesIds, hiddenSeriesIds },
              seriesSig: sigRow.series_sig,
              occSig: sigRow.occ_sig,
              noticeSig: sigRow.notice_sig,
            }),
          )
          .digest('hex');
        const etag = `"sha256:${etagDigest}"`;

        if (matchesIfNoneMatch(options?.ifNoneMatch, etag)) {
          await client.query('COMMIT');
          return {
            status: 'not-modified',
            planVersion: cohortRow.plan_version,
            planHash,
            etag,
          };
        }

        const seriesResult = await client.query<{
          id: string;
          subject_name: string;
          subject_code: string;
          class_type: string;
          weekday: number;
          start_time: string;
          end_time: string;
          room_code: string | null;
          lecturer_name: string | null;
          delivery_mode: DeliveryMode;
          recurrence: Recurrence;
          recurrence_note: string | null;
          teams_link: string | null;
          group_code: string | null;
        }>(
          `SELECT cs.id,
                  sub.name AS subject_name,
                  sub.code AS subject_code,
                  cs.class_type::text,
                  cs.weekday,
                  cs.start_time::text,
                  cs.end_time::text,
                  r.code AS room_code,
                  l.display_name AS lecturer_name,
                  cs.delivery_mode::text,
                  cs.recurrence::text,
                  cs.recurrence_note,
                  cs.teams_link,
                  sg.code AS group_code
           FROM class_series cs
           JOIN subject sub ON sub.id = cs.subject_id
           LEFT JOIN room r ON r.id = cs.room_id
           LEFT JOIN lecturer l ON l.id = cs.lecturer_id
           LEFT JOIN student_group sg ON sg.id = cs.student_group_id
           WHERE cs.cohort_id = $1
             AND (cs.student_group_id = ANY($2::uuid[]) OR cs.student_group_id IS NULL)`,
          [cohortId, groupIds],
        );

        const seriesList: SeriesRecord[] = seriesResult.rows.map((r) => ({
          id: r.id,
          subjectName: r.subject_name,
          subjectCode: r.subject_code,
          classType: r.class_type,
          weekday: r.weekday,
          startTime: r.start_time,
          endTime: r.end_time,
          roomCode: r.room_code,
          lecturerName: r.lecturer_name,
          deliveryMode: r.delivery_mode,
          recurrence: r.recurrence,
          recurrenceNote: r.recurrence_note,
          teamsLink: r.teams_link,
          groupLabel: r.group_code ?? 'Cały rocznik',
        }));

        const seriesIds = seriesList.map((s) => s.id);
        let occurrenceRows: OccurrenceRecord[] = [];
        let changeNotices: ChangeNoticeRecord[] = [];

        if (seriesIds.length > 0) {
          const occResult = await client.query<{
            id: string;
            class_series_id: string;
            date: string;
            start_time: string;
            end_time: string;
            room_code: string | null;
            delivery_mode: DeliveryMode;
            status: OccurrenceStatus;
            teams_link: string | null;
          }>(
            `SELECT co.id,
                    co.class_series_id,
                    co.date::text,
                    co.start_time::text,
                    co.end_time::text,
                    r.code AS room_code,
                    co.delivery_mode::text,
                    co.status::text,
                    co.teams_link
             FROM class_occurrence co
             LEFT JOIN room r ON r.id = co.room_id
             WHERE co.class_series_id = ANY($1::uuid[])`,
            [seriesIds],
          );

          occurrenceRows = occResult.rows.map((r) => ({
            id: r.id,
            classSeriesId: r.class_series_id,
            date: r.date,
            startTime: r.start_time,
            endTime: r.end_time,
            roomCode: r.room_code,
            deliveryMode: r.delivery_mode,
            status: r.status,
            teamsLink: r.teams_link,
          }));

          const occurrenceIds = occurrenceRows.map((o) => o.id);
          const noticeResult = await client.query<{
            id: string;
            kind: ChangeKind;
            scope: ChangeScope;
            class_occurrence_id: string | null;
            class_series_id: string | null;
            new_room_code: string | null;
            new_date: string | null;
            new_start_time: string | null;
            new_end_time: string | null;
            comment: string | null;
            created_at: Date;
          }>(
            `SELECT cn.id,
                    cn.kind::text,
                    cn.scope::text,
                    cn.class_occurrence_id,
                    cn.class_series_id,
                    r.code AS new_room_code,
                    cn.new_date::text,
                    cn.new_start_time::text,
                    cn.new_end_time::text,
                    cn.comment,
                    cn.created_at
             FROM change_notice cn
             LEFT JOIN room r ON r.id = cn.new_room_id
             WHERE cn.status = 'ACTIVE'
               AND (
                 cn.class_series_id = ANY($1::uuid[])
                 OR cn.class_occurrence_id = ANY($2::uuid[])
               )
             ORDER BY cn.created_at ASC, cn.id ASC`,
            [seriesIds, occurrenceIds],
          );

          changeNotices = noticeResult.rows.map((r) => ({
            id: r.id,
            kind: r.kind,
            scope: r.scope,
            classOccurrenceId: r.class_occurrence_id,
            classSeriesId: r.class_series_id,
            newRoomCode: r.new_room_code,
            newDate: r.new_date,
            newStartTime: r.new_start_time,
            newEndTime: r.new_end_time,
            comment: r.comment,
            createdAt: r.created_at.toISOString(),
          }));
        }

        await client.query('COMMIT');

        const occurrences = buildEffectiveOccurrences({
          seriesList,
          occurrenceRows,
          changeNotices,
          calendar,
          range,
        });

        return {
          status: 'ok',
          etag,
          planVersion: cohortRow.plan_version,
          planHash,
          savedAt: new Date().toISOString(),
          cohort: {
            id: cohortRow.id,
            facultyCode: cohortRow.faculty_code,
            fieldName: cohortRow.field_name,
            degree: cohortRow.degree,
            studyMode: cohortRow.study_mode,
            academicYear: cohortRow.academic_year,
            semester: cohortRow.semester,
            specialization: cohortRow.specialization,
          },
          groups: {
            deanGroup,
            labGroup,
            exerciseGroup,
            languageGroup,
          },
          semester: calendar,
          occurrences,
          personalization: {
            addedSeriesIds,
            hiddenSeriesIds,
          },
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
