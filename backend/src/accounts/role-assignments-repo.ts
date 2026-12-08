import type { Pool, PoolClient } from 'pg';
import type { CallerFactsLoader } from '../auth/guard.ts';
import { normalizeEmail } from './email-domains.ts';

export type GroupRefusal = 'unknown-group' | 'ambiguous-group' | 'not-dean-group';
export type AssignRefusal =
  | 'no-account'
  | 'target-is-admin'
  | 'not-verified-student'
  | GroupRefusal
  | 'group-taken'
  | 'already-starosta';
export type RevokeRefusal = GroupRefusal | 'no-active-starosta';

export type RepoResult<T, E extends string> =
  | { ok: true; value: T }
  | { ok: false; error: E; otherGroup?: string };

export interface ActiveStarosta {
  userId: string;
  email: string;
  assignedBy: string | null;
  assignedByEmail: string | null;
  assignedAt: Date;
}

export interface DeanGroupStarosta {
  groupId: string;
  cohortId: string;
  deanGroup: string;
  starosta: ActiveStarosta | null;
}

export interface RevokedStarosta {
  groupId: string;
  cohortId: string;
  deanGroup: string;
  userId: string;
  revokedBy: string;
  revokedAt: Date;
}

export interface RoleAssignmentsRepo {
  list(): Promise<DeanGroupStarosta[]>;
  assign(input: {
    email: string;
    deanGroup: string;
    groupId?: string;
    assignedBy: string;
  }): Promise<RepoResult<DeanGroupStarosta, AssignRefusal>>;
  revoke(input: {
    deanGroup: string;
    groupId?: string;
    revokedBy: string;
  }): Promise<RepoResult<RevokedStarosta, RevokeRefusal>>;
  activeStarostaGroupIds(userId: string): Promise<string[]>;
}

const UNIQUE_VIOLATION = '23505';
const UNIQUE_REFUSALS: Readonly<Record<string, AssignRefusal>> = {
  role_assignment_active_starosta_group_key: 'group-taken',
  role_assignment_active_starosta_user_key: 'already-starosta',
};

type Queryable = Pick<PoolClient, 'query'>;
type DeanGroup = { id: string; cohort_id: string; code: string };

interface ListRow {
  group_id: string;
  cohort_id: string;
  code: string;
  user_id: string | null;
  email: string | null;
  assigned_by: string | null;
  assigned_by_email: string | null;
  created_at: Date | null;
}

const SELECT_GROUPS = `SELECT g.id AS group_id, g.cohort_id, g.code,
                a.user_id, u.email, a.assigned_by, b.email AS assigned_by_email, a.created_at
           FROM student_group g
           LEFT JOIN role_assignment a
             ON a.student_group_id = g.id AND a.active AND a.role = 'starosta'
           LEFT JOIN app_user u ON u.id = a.user_id
           LEFT JOIN app_user b ON b.id = a.assigned_by
          WHERE g.kind = 'DEAN'`;

function toGroup(row: ListRow): DeanGroupStarosta {
  return {
    groupId: row.group_id,
    cohortId: row.cohort_id,
    deanGroup: row.code,
    starosta:
      row.user_id && row.email && row.created_at
        ? {
            userId: row.user_id,
            email: row.email,
            assignedBy: row.assigned_by,
            assignedByEmail: row.assigned_by_email,
            assignedAt: row.created_at,
          }
        : null,
  };
}

async function resolveDeanGroup(
  db: Queryable,
  code: string,
  groupId?: string,
): Promise<{ ok: true; group: DeanGroup } | { ok: false; error: GroupRefusal }> {
  const trimmed = code.trim();
  if (!trimmed) return { ok: false, error: 'unknown-group' };
  const { rows } = await db.query<DeanGroup & { kind: string }>(
    'SELECT id, cohort_id, code, kind FROM student_group WHERE code = $1',
    [trimmed],
  );
  const dean = rows.filter((row) => row.kind === 'DEAN' && (groupId === undefined || row.id === groupId));
  if (dean.length === 1) return { ok: true, group: dean[0]! };
  if (dean.length > 1) return { ok: false, error: 'ambiguous-group' };
  if (groupId !== undefined && rows.some((row) => row.id === groupId && row.kind !== 'DEAN')) {
    return { ok: false, error: 'not-dean-group' };
  }
  if (groupId !== undefined) return { ok: false, error: 'unknown-group' };
  return { ok: false, error: rows.length > 0 ? 'not-dean-group' : 'unknown-group' };
}

function constraintRefusal(error: unknown): AssignRefusal | undefined {
  const { code, constraint } = error as { code?: string; constraint?: string };
  if (code !== UNIQUE_VIOLATION || !constraint) return undefined;
  return Object.hasOwn(UNIQUE_REFUSALS, constraint) ? UNIQUE_REFUSALS[constraint] : undefined;
}

async function assignIn(
  db: Queryable,
  {
    email,
    deanGroup,
    groupId,
    assignedBy,
  }: { email: string; deanGroup: string; groupId?: string; assignedBy: string },
): Promise<RepoResult<DeanGroupStarosta, AssignRefusal>> {
  const normalized = normalizeEmail(email);
  if (!normalized) return { ok: false, error: 'no-account' };
  const { rows: users } = await db.query<{
    id: string;
    email: string;
    base_role: string;
    email_verified_at: Date | null;
    is_admin: boolean;
  }>(
    `SELECT u.id, u.email, u.base_role, u.email_verified_at,
            EXISTS (SELECT 1 FROM role_assignment a
                     WHERE a.user_id = u.id AND a.active AND a.role = 'admin') AS is_admin
       FROM app_user u WHERE lower(u.email) = $1 FOR SHARE OF u`,
    [normalized],
  );
  const user = users[0];
  if (!user) return { ok: false, error: 'no-account' };
  if (user.is_admin) return { ok: false, error: 'target-is-admin' };
  if (user.base_role !== 'student' || !user.email_verified_at) {
    return { ok: false, error: 'not-verified-student' };
  }

  const resolved = await resolveDeanGroup(db, deanGroup, groupId);
  if (!resolved.ok) return resolved;
  const { group } = resolved;

  const { rows: taken } = await db.query(
    "SELECT 1 FROM role_assignment WHERE student_group_id = $1 AND active AND role = 'starosta'",
    [group.id],
  );
  if (taken.length > 0) return { ok: false, error: 'group-taken' };

  const { rows: elsewhere } = await db.query<{ code: string }>(
    `SELECT g.code FROM role_assignment a JOIN student_group g ON g.id = a.student_group_id
      WHERE a.user_id = $1 AND a.active AND a.role = 'starosta'`,
    [user.id],
  );
  if (elsewhere[0]) return { ok: false, error: 'already-starosta', otherGroup: elsewhere[0].code };

  const { rows: inserted } = await db.query<{ created_at: Date; assigned_by_email: string | null }>(
    `WITH ins AS (
       INSERT INTO role_assignment (user_id, role, student_group_id, assigned_by)
       VALUES ($1, 'starosta', $2, $3) RETURNING created_at, assigned_by
     )
     SELECT ins.created_at, b.email AS assigned_by_email
       FROM ins LEFT JOIN app_user b ON b.id = ins.assigned_by`,
    [user.id, group.id, assignedBy],
  );
  return {
    ok: true,
    value: {
      groupId: group.id,
      cohortId: group.cohort_id,
      deanGroup: group.code,
      starosta: {
        userId: user.id,
        email: user.email,
        assignedBy,
        assignedByEmail: inserted[0]!.assigned_by_email,
        assignedAt: inserted[0]!.created_at,
      },
    },
  };
}

export function createRoleAssignmentsRepo(pool: Pool): RoleAssignmentsRepo {
  return {
    async list() {
      const { rows } = await pool.query<ListRow>(`${SELECT_GROUPS} ORDER BY g.code, g.cohort_id`);
      return rows.map(toGroup);
    },
    async assign(input) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await assignIn(client, input);
        await client.query(result.ok ? 'COMMIT' : 'ROLLBACK');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        const refusal = constraintRefusal(error);
        if (refusal) return { ok: false, error: refusal };
        throw error;
      } finally {
        client.release();
      }
    },
    async revoke({ deanGroup, groupId, revokedBy }) {
      const resolved = await resolveDeanGroup(pool, deanGroup, groupId);
      if (!resolved.ok) return resolved;
      const { group } = resolved;
      const { rows } = await pool.query<{ user_id: string; revoked_at: Date }>(
        `UPDATE role_assignment SET active = false, revoked_by = $2, revoked_at = now()
          WHERE student_group_id = $1 AND active AND role = 'starosta'
          RETURNING user_id, revoked_at`,
        [group.id, revokedBy],
      );
      const row = rows[0];
      if (!row) return { ok: false, error: 'no-active-starosta' };
      return {
        ok: true,
        value: {
          groupId: group.id,
          cohortId: group.cohort_id,
          deanGroup: group.code,
          userId: row.user_id,
          revokedBy,
          revokedAt: row.revoked_at,
        },
      };
    },
    async activeStarostaGroupIds(userId) {
      const { rows } = await pool.query<{ student_group_id: string }>(
        `SELECT student_group_id FROM role_assignment
          WHERE user_id = $1 AND active AND role = 'starosta'`,
        [userId],
      );
      return rows.map((row) => row.student_group_id);
    },
  };
}

export function createStarostaCallerFacts(
  repo: Pick<RoleAssignmentsRepo, 'activeStarostaGroupIds'>,
): CallerFactsLoader {
  return async (principal) => {
    if (principal.role !== 'starosta') return {};
    return { scopeGroupIds: await repo.activeStarostaGroupIds(principal.id), scopeCohortIds: [] };
  };
}
