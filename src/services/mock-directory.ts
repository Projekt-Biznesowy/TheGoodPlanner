import { EXTERNAL_PEOPLE, SEED_ASSIGNMENTS } from '@/data/mock-role-assignments';
import type { RoleAssignment } from '@/data/role-assignments';
import type { AuthUser } from '@/services/auth-types';

/** An account as the other mocks see it; the auth mock owns the accounts. */
export type DirectoryAccount = Pick<AuthUser, 'id' | 'name' | 'email' | 'role' | 'groups'>;

export interface StarostaHolder {
  userId: string;
  name: string;
  email: string;
}

/**
 * State shared by the in-memory mocks, as the backend's tables would be: the role assignments
 * (`role_assignment`) and a read view of the accounts. The auth mock attaches its accounts here,
 * the role-assignments mock writes the assignments, and the auth and group-changes mocks read them.
 */
export interface MockDirectory {
  assignments(): RoleAssignment[];
  setAssignments(next: RoleAssignment[]): void;
  attachAccounts(read: () => DirectoryAccount[]): void;
  accounts(): DirectoryAccount[];
  /** The active starosta of a dean group, or null. */
  starostaOf(deanGroup: string): StarostaHolder | null;
}

export function createMockDirectory(seed: RoleAssignment[] = SEED_ASSIGNMENTS): MockDirectory {
  let assignments = seed.map((assignment) => ({ ...assignment }));
  let readAccounts: () => DirectoryAccount[] = () => [];

  const directory: MockDirectory = {
    assignments: () => assignments.map((assignment) => ({ ...assignment })),
    setAssignments: (next) => {
      assignments = next.map((assignment) => ({ ...assignment }));
    },
    attachAccounts: (read) => {
      readAccounts = read;
    },
    accounts: () => readAccounts(),
    starostaOf: (deanGroup) => {
      const active = assignments.find(
        (assignment) => assignment.active && assignment.role === 'starosta' && assignment.scope === deanGroup,
      );
      if (!active) {
        return null;
      }
      const account = readAccounts().find((candidate) => candidate.id === active.userId);
      const person = account ?? EXTERNAL_PEOPLE[active.userId];
      return person ? { userId: active.userId, name: person.name, email: person.email } : null;
    },
  };
  return directory;
}

/** The directory shared by the app's mock services. */
export const mockDirectory = createMockDirectory();
