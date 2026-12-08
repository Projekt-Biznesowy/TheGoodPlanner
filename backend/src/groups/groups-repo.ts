import type { Pool, PoolClient } from 'pg';
import type { EffectiveRole } from '../accounts/effective-role.ts';
import { can } from '../auth/permissions.ts';
import {
  isGroupKind,
  isUuid,
  toGroupInfo,
  validateGroupSelection,
  type GroupChoiceCodes,
  type GroupInfo,
  type GroupKind,
  type StudentGroupRecord,
} from './group-rules.ts';

export interface ListGroupsQuery {
  callerUserId: string;
  cohortId?: string | null;
  kind?: string | null;
  parentGroupId?: string | null;
}

export type ListGroupsResult =
  | {
      ok: true;
      cohortId: string;
      groups: GroupInfo[];
    }
  | {
      ok: false;
      error: 'invalid-input' | 'not-found';
    };

export interface SaveMyGroupsInput {
  userId: string;
  role: EffectiveRole;
  cohortId: string;
  deanGroupId: string;
  labGroupId?: string | null;
  exerciseGroupId?: string | null;
  languageGroupId?: string | null;
}

export type SaveMyGroupsResult =
  | {
      ok: true;
      choice: GroupChoiceCodes;
      planVersion: number;
      planHash: string;
    }
  | {
      ok: false;
      error: 'invalid-input' | 'not-found' | 'forbidden' | 'already-chosen';
    };

export interface GroupsRepo {
  listGroups(query: ListGroupsQuery): Promise<ListGroupsResult>;
  saveMyGroups(input: SaveMyGroupsInput): Promise<SaveMyGroupsResult>;
}

interface GroupListRow {
  id: string;
  code: string;
  kind: GroupKind;
  parent_group_id: string | null;
  parent_code: string | null;
  size: number;
}

interface StudentGroupRow {
  id: string;
  cohort_id: string;
  parent_group_id: string | null;
  code: string;
  kind: GroupKind;
}

async function inTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((rollbackError) => {
      broken = rollbackError as Error;
    });
    throw error;
  } finally {
    client.release(broken);
  }
}

export function createGroupsRepo(pool: Pool): GroupsRepo {
  return {
    async listGroups(query) {
      const hasCohortParam = query.cohortId !== undefined && query.cohortId !== null;
      const hasKindParam = query.kind !== undefined && query.kind !== null;
      const hasParentParam = query.parentGroupId !== undefined && query.parentGroupId !== null;

      if (hasCohortParam && !isUuid(query.cohortId)) {
        return { ok: false, error: 'invalid-input' };
      }
      if (hasKindParam && !isGroupKind(query.kind)) {
        return { ok: false, error: 'invalid-input' };
      }
      if (hasParentParam && !isUuid(query.parentGroupId)) {
        return { ok: false, error: 'invalid-input' };
      }

      let resolvedCohortId: string;
      if (hasCohortParam) {
        const requestedCohortId = query.cohortId as string;
        const cohortCheck = await pool.query<{ id: string }>(
          'SELECT id FROM cohort WHERE id = $1',
          [requestedCohortId],
        );
        if (cohortCheck.rows.length === 0) {
          return { ok: false, error: 'not-found' };
        }
        resolvedCohortId = requestedCohortId;
      } else {
        if (!isUuid(query.callerUserId)) {
          return { ok: false, error: 'invalid-input' };
        }
        const membershipCohort = await pool.query<{ cohort_id: string }>(
          `SELECT cohort_id
           FROM group_membership
           WHERE user_id = $1
           ORDER BY created_at ASC
           LIMIT 1`,
          [query.callerUserId],
        );
        if (membershipCohort.rows.length === 0) {
          return { ok: false, error: 'invalid-input' };
        }
        resolvedCohortId = membershipCohort.rows[0].cohort_id;
      }

      const kindFilter: GroupKind | null = hasKindParam ? (query.kind as GroupKind) : null;
      const parentFilter: string | null = hasParentParam ? (query.parentGroupId as string) : null;

      const { rows } = await pool.query<GroupListRow>(
        `SELECT
           sg.id,
           sg.code,
           sg.kind,
           sg.parent_group_id,
           parent.code AS parent_code,
           COUNT(gm.id)::int AS size
         FROM student_group sg
         LEFT JOIN student_group parent
           ON parent.id = sg.parent_group_id
          AND parent.cohort_id = sg.cohort_id
         LEFT JOIN group_membership gm
           ON gm.student_group_id = sg.id
          AND gm.cohort_id = sg.cohort_id
         WHERE sg.cohort_id = $1
           AND ($2::group_kind IS NULL OR sg.kind = $2::group_kind)
           AND ($3::uuid IS NULL OR sg.parent_group_id = $3::uuid)
         GROUP BY sg.id, sg.code, sg.kind, sg.parent_group_id, parent.code
         ORDER BY
           CASE sg.kind
             WHEN 'DEAN' THEN 1
             WHEN 'EXERCISE' THEN 2
             WHEN 'LAB' THEN 3
             WHEN 'LANGUAGE' THEN 4
             WHEN 'ELECTIVE' THEN 5
             ELSE 6
           END,
           sg.code ASC`,
        [resolvedCohortId, kindFilter, parentFilter],
      );

      return {
        ok: true,
        cohortId: resolvedCohortId,
        groups: rows.map((row) =>
          toGroupInfo({
            id: row.id,
            code: row.code,
            kind: row.kind,
            parentGroupId: row.parent_group_id,
            parentCode: row.parent_code,
            size: row.size,
            capacity: null,
          }),
        ),
      };
    },

    async saveMyGroups(input) {
      const labGroupId = input.labGroupId ?? null;
      const exerciseGroupId = input.exerciseGroupId ?? null;
      const languageGroupId = input.languageGroupId ?? null;

      if (
        !isUuid(input.userId) ||
        !isUuid(input.cohortId) ||
        !isUuid(input.deanGroupId) ||
        (labGroupId !== null && !isUuid(labGroupId)) ||
        (exerciseGroupId !== null && !isUuid(exerciseGroupId)) ||
        (languageGroupId !== null && !isUuid(languageGroupId))
      ) {
        return { ok: false, error: 'invalid-input' };
      }

      return inTransaction(pool, async (client) => {
        const userResult = await client.query<{ id: string }>(
          'SELECT id FROM app_user WHERE id = $1 FOR UPDATE',
          [input.userId],
        );
        if (userResult.rows.length === 0) {
          return { ok: false, error: 'not-found' };
        }

        const existingMemberships = await client.query(
          'SELECT 1 FROM group_membership WHERE user_id = $1 LIMIT 1',
          [input.userId],
        );
        const hasChosenGroups = existingMemberships.rows.length > 0;
        const allowed = can(
          { userId: input.userId, role: input.role, hasChosenGroups },
          'choose-own-groups',
          { target: { userId: input.userId } },
        );
        if (!allowed) {
          if (input.role !== 'student' && input.role !== 'starosta') {
            return { ok: false, error: 'forbidden' };
          }
          return { ok: false, error: 'already-chosen' };
        }

        const cohortResult = await client.query<{
          id: string;
          plan_version: number;
          plan_hash: string | null;
        }>(
          'SELECT id, plan_version, plan_hash FROM cohort WHERE id = $1',
          [input.cohortId],
        );
        if (cohortResult.rows.length === 0) {
          return { ok: false, error: 'not-found' };
        }
        const cohort = cohortResult.rows[0];

        const requestedIds = [
          ...new Set(
            [input.deanGroupId, labGroupId, exerciseGroupId, languageGroupId].filter(
              (id): id is string => id !== null,
            ),
          ),
        ];

        const groupRows = await client.query<StudentGroupRow>(
          `SELECT id, cohort_id, parent_group_id, code, kind
           FROM student_group
           WHERE id = ANY($1::uuid[])`,
          [requestedIds],
        );
        const groupsById = new Map<string, StudentGroupRecord>();
        for (const row of groupRows.rows) {
          groupsById.set(row.id, {
            id: row.id,
            cohortId: row.cohort_id,
            parentGroupId: row.parent_group_id,
            code: row.code,
            kind: row.kind,
          });
        }

        const validation = validateGroupSelection(
          {
            cohortId: input.cohortId,
            deanGroupId: input.deanGroupId,
            labGroupId,
            exerciseGroupId,
            languageGroupId,
          },
          groupsById,
        );
        if (!validation.ok) {
          return validation;
        }

        const groupIds = validation.memberships.map((m) => m.studentGroupId);
        const cohortIds = validation.memberships.map((m) => m.cohortId);
        const groupKinds = validation.memberships.map((m) => m.groupKind);

        await client.query(
          `INSERT INTO group_membership (user_id, student_group_id, cohort_id, group_kind)
           SELECT $1, u.student_group_id, u.cohort_id, u.group_kind::group_kind
           FROM unnest($2::uuid[], $3::uuid[], $4::text[]) AS u(student_group_id, cohort_id, group_kind)`,
          [input.userId, groupIds, cohortIds, groupKinds],
        );

        return {
          ok: true,
          choice: validation.choice,
          planVersion: cohort.plan_version,
          planHash: cohort.plan_hash ?? 'sha256:empty',
        };
      });
    },
  };
}
