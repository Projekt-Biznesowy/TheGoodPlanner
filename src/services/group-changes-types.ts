import type { GroupChoice } from '@/data/groups';
import type { AuthUser } from '@/services/auth-types';

/**
 * Contract of the group-changes service behind the Grupa tab (SCRUM-62) and the starosta panel (SCRUM-72).
 * The mock in `group-changes-mock.ts` implements it now; the backend replaces the mock behind `group-changes.ts`.
 * Field names follow the ERD draft ("Model danych (ERD)": `grupa`, `czlonkostwo_grupy`, `status_prosby`)
 * and may be aligned once SCRUM-47 adds a table for group change requests.
 */

/** `typ_grupy`: DZIEKANSKA, CWICZENIOWA, LABORATORYJNA, JEZYKOWA. */
export type GroupKind = 'dean' | 'exercise' | 'lab' | 'language';

/** Subgroups a student can ask the starosta to change. */
export type ChangeableKind = 'lab' | 'exercise';

export type GroupChangesUser = Pick<AuthUser, 'id' | 'role' | 'name' | 'groups'>;

export interface GroupInfo {
  code: string;
  kind: GroupKind;
  name: string;
  /** Dean group a subgroup belongs to (`grupa_nadrzedna_id`); null for dean and language groups. */
  parentCode: string | null;
  /** Number of members (`czlonkostwo_grupy`). */
  size: number;
  /** Seat limit (`limit_miejsc`); null when the group has none. */
  capacity: number | null;
}

export interface GroupOption {
  code: string;
  size: number;
  capacity: number;
  full: boolean;
}

export interface MyGroups {
  /** The assignment in force: the session's choice until the service changes it. */
  choice: GroupChoice;
  /** Dean group, lab, exercise and language group, in this order. */
  groups: GroupInfo[];
  /** Other subgroups of the same dean group a request can target. */
  options: Record<ChangeableKind, GroupOption[]>;
  starostaName: string | null;
}

/** `status_prosby`: OCZEKUJE, ZAAKCEPTOWANA, ODRZUCONA, ANULOWANA. */
export type GroupChangeStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export interface GroupChangeRequest {
  id: string;
  studentId: string;
  studentName: string;
  deanGroup: string;
  kind: ChangeableKind;
  fromGroup: string;
  toGroup: string;
  reason: string | null;
  status: GroupChangeStatus;
  /** ISO date-time. */
  createdAt: string;
  /** Who decided (`rozpatrzyl_id`); null while pending or after cancelling. */
  decidedBy: string | null;
  /** ISO date-time of the decision or the cancellation (`rozpatrzono_at`). */
  decidedAt: string | null;
}

export interface GroupMember {
  id: string;
  name: string;
  choice: GroupChoice;
}

export type GroupChangesError =
  | 'no-groups'
  | 'no-starosta'
  | 'request-pending'
  | 'invalid-target'
  | 'not-found'
  | 'not-pending'
  | 'not-allowed'
  | 'own-request'
  | 'group-full';

export type GroupChangesResult<T> = { ok: true; value: T } | { ok: false; error: GroupChangesError };

export interface SendRequestInput {
  kind: ChangeableKind;
  toGroup: string;
  reason: string | null;
}

export interface MoveStudentInput {
  studentId: string;
  kind: ChangeableKind;
  toGroup: string;
}

export interface GroupChangesService {
  /** The student's groups, sizes, request targets and starosta. */
  getMyGroups(user: GroupChangesUser): Promise<GroupChangesResult<MyGroups>>;
  /** Every request of the student, all statuses, newest first. */
  listMyRequests(user: GroupChangesUser): Promise<GroupChangeRequest[]>;
  sendRequest(user: GroupChangesUser, input: SendRequestInput): Promise<GroupChangesResult<GroupChangeRequest>>;
  cancelRequest(user: GroupChangesUser, requestId: string): Promise<GroupChangesResult<GroupChangeRequest>>;
  /** Starosta (SCRUM-72): requests of their dean group, newest first. */
  listRequests(starosta: GroupChangesUser): Promise<GroupChangesResult<GroupChangeRequest[]>>;
  approve(starosta: GroupChangesUser, requestId: string): Promise<GroupChangesResult<GroupChangeRequest>>;
  reject(starosta: GroupChangesUser, requestId: string): Promise<GroupChangesResult<GroupChangeRequest>>;
  moveStudent(starosta: GroupChangesUser, input: MoveStudentInput): Promise<GroupChangesResult<GroupChoice>>;
  /** Starosta (SCRUM-72): members of their dean group for the subgroup assignment list. */
  listMembers(starosta: GroupChangesUser): Promise<GroupChangesResult<GroupMember[]>>;
}
