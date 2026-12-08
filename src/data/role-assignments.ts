import { normalizeEmail, roleForEmail } from '@/data/auth-rules';
import type { UserRole } from '@/services/auth-types';

/** Rules of the starosta role (SCRUM-75), as `role_assignment` in the backend (SCRUM-42 / SCRUM-55). */

export interface RoleAssignment {
  userId: string;
  role: 'starosta' | 'admin';
  /** Dean group of a starosta; null for an admin. */
  scope: string | null;
  /** Admin who made it; null for seeded data. */
  assignedBy: string | null;
  active: boolean;
}

/**
 * The role an account works with: an active admin assignment, then an active starosta assignment, then the base role.
 * Demo accounts seeded as "starosta" have a student base, so without an assignment they are students.
 */
export function effectiveRole(userId: string, baseRole: UserRole, assignments: RoleAssignment[]): UserRole {
  const mine = assignments.filter((assignment) => assignment.active && assignment.userId === userId);
  if (mine.some((assignment) => assignment.role === 'admin')) {
    return 'admin';
  }
  if (mine.some((assignment) => assignment.role === 'starosta')) {
    return 'starosta';
  }
  return baseRole === 'starosta' ? 'student' : baseRole;
}

export type AssignError =
  | 'not-allowed'
  | 'invalid-email'
  | 'not-student'
  | 'no-account'
  | 'other-group'
  | 'plan-groups'
  | 'already-starosta'
  | 'group-taken'
  | 'not-found';

export type AssignFailure = { error: AssignError | 'network'; otherGroup?: string };

export interface AssignCandidate {
  id: string;
  role: UserRole;
  /** `plan`: groups picked from the imported plan, which the starosta panel does not cover yet. */
  groups: { deanGroup: string; plan?: unknown } | null;
}

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Whether `account` (found by `email`) may become the starosta of `deanGroup`. */
export function checkAssignment(input: {
  email: string;
  deanGroup: string;
  account: AssignCandidate | null;
  assignments: RoleAssignment[];
}): { ok: true } | { ok: false; error: AssignError; otherGroup?: string } {
  const { email, deanGroup, account, assignments } = input;
  const normalized = normalizeEmail(email);
  if (!EMAIL_FORMAT.test(normalized)) {
    return { ok: false, error: 'invalid-email' };
  }
  if (roleForEmail(normalized) !== 'student') {
    return { ok: false, error: 'not-student' };
  }
  if (!account) {
    return { ok: false, error: 'no-account' };
  }
  const active = assignments.filter((assignment) => assignment.active && assignment.role === 'starosta');
  if (active.some((assignment) => assignment.scope === deanGroup)) {
    return { ok: false, error: 'group-taken' };
  }
  const leads = active.find((assignment) => assignment.userId === account.id);
  if (leads) {
    return { ok: false, error: 'already-starosta', otherGroup: leads.scope ?? '' };
  }
  if (account.groups?.plan) {
    return { ok: false, error: 'plan-groups' };
  }
  if (account.groups?.deanGroup !== deanGroup) {
    return { ok: false, error: 'other-group' };
  }
  return { ok: true };
}

export function assignErrorMessage(failure: AssignFailure, deanGroup: string): string {
  switch (failure.error) {
    case 'invalid-email':
      return 'Wpisz poprawny adres e-mail.';
    case 'not-student':
      return 'Starostą może zostać tylko student (adres @student.pk.edu.pl).';
    case 'no-account':
      return 'Nie ma konta z tym adresem. Student musi najpierw założyć konto.';
    case 'other-group':
      return `Ten student nie należy do grupy ${deanGroup}.`;
    case 'plan-groups':
      return 'Ten student ma grupy z wgranego planu, a panel starosty działa na razie tylko na grupach demo.';
    case 'already-starosta':
      return `Ten student jest już starostą grupy ${failure.otherGroup ?? ''}.`;
    case 'group-taken':
      return `Grupa ${deanGroup} ma już starostę.`;
    case 'not-allowed':
      return 'Tylko administrator może nadawać role.';
    default:
      return 'Nie udało się zapisać roli. Spróbuj ponownie.';
  }
}

/** Screen reader label of a group row's button; it follows the visible text ("Anuluj" while a form is open). */
export function groupActionLabel(input: { deanGroup: string; leaderName: string | null; open: boolean }): string {
  const { deanGroup, leaderName, open } = input;
  if (leaderName) {
    return open ? `Anuluj odbieranie roli w ${deanGroup}` : `Odbierz rolę: ${leaderName}, ${deanGroup}`;
  }
  return open ? `Anuluj nadawanie roli w ${deanGroup}` : `Nadaj rolę starosty w ${deanGroup}`;
}

/** Whether the list is read again after an action: after a success, or when the refusal means the list on screen is out of date. */
export function refreshesAfter(failure: AssignFailure['error'] | null): boolean {
  return failure === null || failure === 'group-taken' || failure === 'already-starosta' || failure === 'not-found';
}
