import { normalizeEmail } from '@/data/auth-rules';
import { DEAN_GROUPS } from '@/data/mock-role-assignments';
import { checkAssignment } from '@/data/role-assignments';
import { type MockDirectory, mockDirectory } from '@/services/mock-directory';
import type { RoleAssignmentsService, StarostaRow } from '@/services/role-assignments-types';

interface RoleAssignmentsMockOptions {
  directory?: MockDirectory;
  /** Simulated network delay, so the panel can show its loading state. */
  delayMs?: number;
}

/** In-memory role assignments on the shared mock directory; a reload restores the demo data. */
export function createRoleAssignmentsMock({
  directory = mockDirectory,
  delayMs = 300,
}: RoleAssignmentsMockOptions = {}): RoleAssignmentsService {
  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());
  const row = (code: string): StarostaRow | null => {
    const group = DEAN_GROUPS.find((candidate) => candidate.code === code);
    return group ? { deanGroup: group.code, info: group.info, starosta: directory.starostaOf(group.code) } : null;
  };

  return {
    async listStarostas(admin) {
      await wait();
      if (admin.role !== 'admin') {
        return { ok: false, error: 'not-allowed' };
      }
      return { ok: true, value: DEAN_GROUPS.map((group) => row(group.code)!) };
    },

    async assign(admin, { deanGroup, email }) {
      await wait();
      if (admin.role !== 'admin') {
        return { ok: false, error: 'not-allowed' };
      }
      if (!row(deanGroup)) {
        return { ok: false, error: 'not-found' };
      }
      const account = directory.accounts().find((candidate) => candidate.email === normalizeEmail(email)) ?? null;
      const assignments = directory.assignments();
      const check = checkAssignment({ email, deanGroup, account, assignments });
      if (!check.ok) {
        return check;
      }
      directory.setAssignments([
        ...assignments,
        { userId: account!.id, role: 'starosta', scope: deanGroup, assignedBy: admin.id, active: true },
      ]);
      return { ok: true, value: row(deanGroup)! };
    },

    async revoke(admin, deanGroup) {
      await wait();
      if (admin.role !== 'admin') {
        return { ok: false, error: 'not-allowed' };
      }
      const assignments = directory.assignments();
      const index = assignments.findIndex(
        (assignment) => assignment.active && assignment.role === 'starosta' && assignment.scope === deanGroup,
      );
      if (index < 0) {
        return { ok: false, error: 'not-found' };
      }
      directory.setAssignments(assignments.map((assignment, i) => (i === index ? { ...assignment, active: false } : assignment)));
      return { ok: true, value: row(deanGroup)! };
    },
  };
}

export const roleAssignmentsService = createRoleAssignmentsMock();
