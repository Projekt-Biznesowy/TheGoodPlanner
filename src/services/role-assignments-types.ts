import type { AssignError } from '@/data/role-assignments';
import type { AuthUser } from '@/services/auth-types';
import type { StarostaHolder } from '@/services/mock-directory';

/**
 * Contract of the starosta role assignments (SCRUM-75), matching `role_assignment` (SCRUM-42)
 * and the admin endpoints planned in SCRUM-55. The mock implements it now.
 */

export type RoleAdmin = Pick<AuthUser, 'id' | 'role'>;

export interface StarostaRow {
  deanGroup: string;
  /** Line under the name, e.g. "Informatyka, rok 2 · 62 osoby". */
  info: string;
  starosta: StarostaHolder | null;
}

export type RoleAssignmentsResult<T> = { ok: true; value: T } | { ok: false; error: AssignError; otherGroup?: string };

export interface RoleAssignmentsService {
  /** Every dean group with its active starosta, in the panel's order. */
  listStarostas(admin: RoleAdmin): Promise<RoleAssignmentsResult<StarostaRow[]>>;
  /** Makes the student with `email` the starosta of `deanGroup`. */
  assign(admin: RoleAdmin, input: { deanGroup: string; email: string }): Promise<RoleAssignmentsResult<StarostaRow>>;
  /** Ends the active starosta assignment of `deanGroup`. */
  revoke(admin: RoleAdmin, deanGroup: string): Promise<RoleAssignmentsResult<StarostaRow>>;
}
