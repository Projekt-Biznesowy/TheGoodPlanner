import { describe, expect, test } from '@jest/globals';

import {
  assignErrorMessage,
  checkAssignment,
  effectiveRole,
  groupActionLabel,
  refreshesAfter,
  type RoleAssignment,
} from '@/data/role-assignments';

const starostaGl1: RoleAssignment = { userId: 'u-4', role: 'starosta', scope: 'GL1', assignedBy: 'u-3', active: true };
const jan = { id: 'u-5', role: 'student' as const, groups: { deanGroup: 'GL2' } };

describe('effective role', () => {
  test('an active starosta assignment raises a student', () => {
    expect(effectiveRole('u-4', 'student', [starostaGl1])).toBe('starosta');
  });

  test('a revoked assignment leaves the base role', () => {
    expect(effectiveRole('u-4', 'student', [{ ...starostaGl1, active: false }])).toBe('student');
  });

  test('a demo account seeded as starosta counts as a student without an assignment', () => {
    expect(effectiveRole('u-4', 'starosta', [])).toBe('student');
  });

  test('admin comes before starosta, and other people are not affected', () => {
    const admin: RoleAssignment = { userId: 'u-4', role: 'admin', scope: null, assignedBy: null, active: true };
    expect(effectiveRole('u-4', 'student', [starostaGl1, admin])).toBe('admin');
    expect(effectiveRole('u-2', 'lecturer', [starostaGl1])).toBe('lecturer');
  });
});

describe('checking an assignment', () => {
  const none: RoleAssignment[] = [];

  test('a student with groups from the imported plan is refused until the starosta panel covers them', () => {
    const ola = {
      id: 'u-7',
      role: 'student' as const,
      groups: { deanGroup: 'GL2', plan: { cohortId: 'inf-1', groups: [{ code: 'GL2', kind: 'dean' as const, label: 'GL2' }] } },
    };
    expect(checkAssignment({ email: 'ola@student.pk.edu.pl', deanGroup: 'GL2', account: ola, assignments: none })).toEqual({
      ok: false,
      error: 'plan-groups',
    });
    expect(assignErrorMessage({ error: 'plan-groups' }, 'GL2')).toBe(
      'Ten student ma grupy z wgranego planu, a panel starosty działa na razie tylko na grupach demo.',
    );
    expect(refreshesAfter('plan-groups')).toBe(false);
  });

  test('a student of the group can become its starosta, whatever the letter case and spaces', () => {
    expect(checkAssignment({ email: '  J.Nowak@Student.PK.edu.pl ', deanGroup: 'GL2', account: jan, assignments: none })).toEqual({ ok: true });
  });

  test('a wrong address, a staff address and an unknown account are refused', () => {
    expect(checkAssignment({ email: 'j.nowak', deanGroup: 'GL2', account: null, assignments: none })).toEqual({ ok: false, error: 'invalid-email' });
    expect(checkAssignment({ email: 'anna.nowak@pk.edu.pl', deanGroup: 'GL2', account: null, assignments: none })).toEqual({ ok: false, error: 'not-student' });
    expect(checkAssignment({ email: 'kto@student.pk.edu.pl', deanGroup: 'GL2', account: null, assignments: none })).toEqual({ ok: false, error: 'no-account' });
  });

  test('a student of another group or without groups is refused', () => {
    const kasia = { id: 'u-1', role: 'student' as const, groups: { deanGroup: 'GL1' } };
    const fresh = { id: 'u-9', role: 'student' as const, groups: null };
    expect(checkAssignment({ email: 'kasia.w@student.pk.edu.pl', deanGroup: 'GL2', account: kasia, assignments: none })).toEqual({ ok: false, error: 'other-group' });
    expect(checkAssignment({ email: 'nowy@student.pk.edu.pl', deanGroup: 'GL2', account: fresh, assignments: none })).toEqual({ ok: false, error: 'other-group' });
  });

  test('a group with a starosta and a student who leads another group are refused', () => {
    const marek = { id: 'u-4', role: 'starosta' as const, groups: { deanGroup: 'GL1' } };
    expect(checkAssignment({ email: 'kasia.w@student.pk.edu.pl', deanGroup: 'GL1', account: { ...marek, id: 'u-1' }, assignments: [starostaGl1] })).toEqual({ ok: false, error: 'group-taken' });
    expect(
      checkAssignment({
        email: 'marek.z@student.pk.edu.pl',
        deanGroup: 'GL1',
        account: marek,
        assignments: [{ ...starostaGl1, scope: 'GL3' }],
      }),
    ).toEqual({ ok: false, error: 'already-starosta', otherGroup: 'GL3' });
  });
});

describe('messages', () => {
  test('every refusal has its sentence', () => {
    expect(assignErrorMessage({ error: 'invalid-email' }, 'GL2')).toBe('Wpisz poprawny adres e-mail.');
    expect(assignErrorMessage({ error: 'not-student' }, 'GL2')).toBe('Starostą może zostać tylko student (adres @student.pk.edu.pl).');
    expect(assignErrorMessage({ error: 'no-account' }, 'GL2')).toBe('Nie ma konta z tym adresem. Student musi najpierw założyć konto.');
    expect(assignErrorMessage({ error: 'other-group' }, 'GL2')).toBe('Ten student nie należy do grupy GL2.');
    expect(assignErrorMessage({ error: 'already-starosta', otherGroup: 'GL1' }, 'GL2')).toBe('Ten student jest już starostą grupy GL1.');
    expect(assignErrorMessage({ error: 'group-taken' }, 'GL2')).toBe('Grupa GL2 ma już starostę.');
    expect(assignErrorMessage({ error: 'network' }, 'GL2')).toBe('Nie udało się zapisać roli. Spróbuj ponownie.');
  });
});

describe('screen reader labels', () => {
  test('the row button says what it does in each state', () => {
    expect(groupActionLabel({ deanGroup: 'GL2', leaderName: null, open: false })).toBe('Nadaj rolę starosty w GL2');
    expect(groupActionLabel({ deanGroup: 'GL2', leaderName: null, open: true })).toBe('Anuluj nadawanie roli w GL2');
    expect(groupActionLabel({ deanGroup: 'GL1', leaderName: 'Marek Zieliński', open: false })).toBe('Odbierz rolę: Marek Zieliński, GL1');
    expect(groupActionLabel({ deanGroup: 'GL1', leaderName: 'Marek Zieliński', open: true })).toBe('Anuluj odbieranie roli w GL1');
  });
});

describe('refreshing the list after an action', () => {
  test('a success and a refusal caused by out-of-date data refresh the list', () => {
    expect(refreshesAfter(null)).toBe(true);
    expect(refreshesAfter('group-taken')).toBe(true);
    expect(refreshesAfter('already-starosta')).toBe(true);
    expect(refreshesAfter('not-found')).toBe(true);
  });

  test('a mistake in the form or a lost connection does not', () => {
    expect(refreshesAfter('invalid-email')).toBe(false);
    expect(refreshesAfter('not-student')).toBe(false);
    expect(refreshesAfter('no-account')).toBe(false);
    expect(refreshesAfter('other-group')).toBe(false);
    expect(refreshesAfter('network')).toBe(false);
  });
});
