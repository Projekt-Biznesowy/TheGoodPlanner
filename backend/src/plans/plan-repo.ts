import type { Pool } from 'pg';
import {
  buildEffectiveOccurrences,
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
  | ({ status: 'ok' } & MyPlanData);

export interface PlansRepo {
  getPlanVersion(userId: string): Promise<PlanVersionResult>;
  getMyPlan(userId: string, range?: DateRange): Promise<MyPlanResult>;
}

function fallbackSemesterCalendar(academicYear: string, semester: number): SemesterCalendar {
  const m = academicYear.match(/(\d{4})/);
  const startYear = m ? Number(m[1]) : new Date().getUTCFullYear();
  const isWinter = semester % 2 === 1;
  if (isWinter) {
    return {
      startDate: `${startYear}-10-01`,
      endDate: `${startYear + 1}-01-31`,
      weekAStart: `${startYear}-10-05`,
      daysOff: [],
    };
  }
  return {
    startDate: `${startYear + 1}-02-22`,
    endDate: `${startYear + 1}-06-30`,
    weekAStart: `${startYear + 1}-02-22`,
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
        `SELECT DISTINCT c.id AS cohort_id, c.plan_version, c.plan_hash, c.updated_at
         FROM group_membership gm
         JOIN cohort c ON c.id = gm.cohort_id
         WHERE gm.user_id = $1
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

    async getMyPlan(userId: string, range?: DateRange): Promise<MyPlanResult> {
      const membershipRows = await pool.query<{
        student_group_id: string;
        cohort_id: string;
        group_kind: string;
        group_code: string;
      }>(
        `SELECT gm.student_group_id, gm.cohort_id, gm.group_kind, sg.code AS group_code
         FROM group_membership gm
         JOIN student_group sg ON sg.id = gm.student_group_id
         WHERE gm.user_id = $1`,
        [userId],
      );

      if (membershipRows.rows.length === 0) {
        return { status: 'no-groups' };
      }

      const cohortId = membershipRows.rows[0].cohort_id;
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

      const cohortResult = await pool.query<{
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
         FROM cohort c
         JOIN field_of_study fs ON fs.id = c.field_of_study_id
         JOIN faculty f ON f.id = fs.faculty_id
         WHERE c.id = $1`,
        [cohortId],
      );

      if (cohortResult.rows.length === 0) {
        return { status: 'no-groups' };
      }

      const cohortRow = cohortResult.rows[0];
      const semesterKind = cohortRow.semester % 2 === 1 ? 'WINTER' : 'SUMMER';

      const calResult = await pool.query<{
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
        const daysOffResult = await pool.query<{ date: string; label: string }>(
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

      const seriesResult = await pool.query<{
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
           AND cs.student_group_id = ANY($2::uuid[])`,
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
        groupLabel: r.group_code ?? '',
      }));

      const seriesIds = seriesList.map((s) => s.id);
      let occurrenceRows: OccurrenceRecord[] = [];
      let changeNotices: ChangeNoticeRecord[] = [];

      if (seriesIds.length > 0) {
        const occResult = await pool.query<{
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
        const noticeResult = await pool.query<{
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
           ORDER BY cn.created_at ASC`,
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

      const entryResult = await pool.query<{
        entry_type: string;
        class_series_id: string | null;
      }>(
        `SELECT entry_type::text, class_series_id
         FROM plan_entry
         WHERE user_id = $1 AND class_series_id IS NOT NULL`,
        [userId],
      );

      const addedSeriesIds: string[] = [];
      const hiddenSeriesIds: string[] = [];
      for (const entry of entryResult.rows) {
        if (!entry.class_series_id) continue;
        if (entry.entry_type === 'ADDED_CLASS') addedSeriesIds.push(entry.class_series_id);
        else if (entry.entry_type === 'HIDDEN_CLASS') hiddenSeriesIds.push(entry.class_series_id);
      }

      const occurrences = buildEffectiveOccurrences({
        seriesList,
        occurrenceRows,
        changeNotices,
        calendar,
        range,
      });

      return {
        status: 'ok',
        planVersion: cohortRow.plan_version,
        planHash: cohortRow.plan_hash ?? 'sha256:empty',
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
    },
  };
}
