import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import { createAuthMock } from '@/services/auth-mock';
import { createGroupChangesMock } from '@/services/group-changes-mock';
import { createMockDirectory } from '@/services/mock-directory';
import { createRoleAssignmentsMock } from '@/services/role-assignments-mock';
import type { AuthUser } from '@/services/auth-types';

const admin: AuthUser = { id: 'u-3', role: 'admin', name: 'Administrator planu', email: 'admin.planu@pk.edu.pl', field: 'Informatyka', groups: null };
const jan = MOCK_ACCOUNTS.find((account) => account.email === 'j.nowak@student.pk.edu.pl')!;
const marek = MOCK_ACCOUNTS.find((account) => account.id === 'u-4')!;

function setup() {
  const directory = createMockDirectory();
  const auth = createAuthMock({ delayMs: 0, directory });
  const roles = createRoleAssignmentsMock({ delayMs: 0, directory });
  const groups = createGroupChangesMock({ delayMs: 0, directory });
  return { auth, roles, groups };
}

async function roleAfterSignIn(auth: ReturnType<typeof createAuthMock>, email: string, password: string) {
  const result = await auth.signIn(email, password);
  if (!result.ok) {
    throw new Error(result.error);
  }
  return result.session.user.role;
}

describe('starosta list', () => {
  test('the admin sees the four groups with their starostowie', async () => {
    const result = await setup().roles.listStarostas(admin);

    expect(result.ok && result.value.map((row) => [row.deanGroup, row.starosta?.name ?? null])).toEqual([
      ['GL1', 'Marek Zieliński'],
      ['GL2', null],
      ['GL3', 'Kuba Wrona'],
      ['GL7', 'Bartek Lis'],
    ]);
  });

  test('only the admin may list, grant and revoke', async () => {
    const { roles } = setup();
    const student: AuthUser = { ...admin, id: 'u-1', role: 'student' };

    expect(await roles.listStarostas(student)).toEqual({ ok: false, error: 'not-allowed' });
    expect(await roles.assign(student, { deanGroup: 'GL2', email: jan.email })).toEqual({ ok: false, error: 'not-allowed' });
    expect(await roles.revoke(student, 'GL1')).toEqual({ ok: false, error: 'not-allowed' });
  });
});

describe('granting the role', () => {
  test('Jan of GL2 becomes starosta on his next sign-in and GL2 gets a starosta', async () => {
    const { auth, roles, groups } = setup();
    expect(await roleAfterSignIn(auth, jan.email, jan.password)).toBe('student');

    const granted = await roles.assign(admin, { deanGroup: 'GL2', email: '  J.Nowak@Student.PK.edu.pl ' });
    expect(granted.ok && granted.value.starosta?.name).toBe('Jan Nowak');

    expect(await roleAfterSignIn(auth, jan.email, jan.password)).toBe('starosta');
    const mine = await groups.getMyGroups({ id: jan.id, role: 'starosta', name: jan.name, groups: jan.groups });
    expect(mine.ok && mine.value.starostaName).toBe('Jan Nowak');
  });

  test('a staff address, another group and a taken group are refused', async () => {
    const { roles } = setup();

    expect(await roles.assign(admin, { deanGroup: 'GL2', email: 'anna.nowak@pk.edu.pl' })).toEqual({ ok: false, error: 'not-student' });
    expect(await roles.assign(admin, { deanGroup: 'GL2', email: 'kasia.w@student.pk.edu.pl' })).toEqual({ ok: false, error: 'other-group' });
    expect(await roles.assign(admin, { deanGroup: 'GL1', email: 'kasia.w@student.pk.edu.pl' })).toEqual({ ok: false, error: 'group-taken' });
    expect(await roles.assign(admin, { deanGroup: 'GL9', email: jan.email })).toEqual({ ok: false, error: 'not-found' });
  });
});

describe('revoking the role', () => {
  test('Marek loses the starosta role on his next sign-in and when his session is restored', async () => {
    const { auth, roles } = setup();
    const before = await auth.signIn(marek.email, marek.password);
    expect(before.ok && before.session.user.role).toBe('starosta');

    const revoked = await roles.revoke(admin, 'GL1');
    expect(revoked.ok && revoked.value.starosta).toBeNull();

    expect(await roleAfterSignIn(auth, marek.email, marek.password)).toBe('student');
    const restored = before.ok ? await auth.getCurrentUser(before.session.token) : null;
    expect(restored?.ok && restored.user.role).toBe('student');
  });

  test('a group without a starosta cannot be revoked', async () => {
    expect(await setup().roles.revoke(admin, 'GL2')).toEqual({ ok: false, error: 'not-found' });
  });

  test('after revoking, the group can get its starosta back', async () => {
    const { auth, roles } = setup();
    await roles.revoke(admin, 'GL1');
    const granted = await roles.assign(admin, { deanGroup: 'GL1', email: marek.email });

    expect(granted.ok && granted.value.starosta?.name).toBe('Marek Zieliński');
    expect(await roleAfterSignIn(auth, marek.email, marek.password)).toBe('starosta');
  });

  test('a student without chosen groups cannot take a freed group', async () => {
    const { roles } = setup();
    await roles.revoke(admin, 'GL1');

    expect(await roles.assign(admin, { deanGroup: 'GL1', email: 'kasia.w@student.pk.edu.pl' })).toEqual({ ok: false, error: 'other-group' });
  });
});

describe('demo data', () => {
  test('Jan Nowak is a GL2 student account', () => {
    expect(jan.groups).toEqual({ field: INITIAL_CHOICE.field, deanGroup: 'GL2', lab: 'L5', exercise: 'C3' });
    expect(jan.role).toBe('student');
  });
});
