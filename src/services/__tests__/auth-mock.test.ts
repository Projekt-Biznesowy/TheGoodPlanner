import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import { createAuthMock } from '@/services/auth-mock';

const student = MOCK_ACCOUNTS.find((a) => a.role === 'student')!;
const starosta = MOCK_ACCOUNTS.find((a) => a.role === 'starosta')!;
const fresh = () => createAuthMock({ delayMs: 0 });

const newStudent = {
  role: 'student' as const,
  name: 'Jan Kowalski',
  email: 'jan.k@student.pk.edu.pl',
  password: 'dziesiec10',
  field: 'Informatyka, I st., rok 1',
};

describe('signIn', () => {
  test('the test student signs in with a token and the user has no password', async () => {
    const result = await fresh().signIn(student.email, student.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session.token).toBeTruthy();
      expect(result.session.user.email).toBe(student.email);
      expect(result.session.user.role).toBe('student');
      expect(result.session.user.groups).toBeNull();
      expect('password' in result.session.user).toBe(false);
    }
  });

  test('the starosta account signs in with starosta role and groups', async () => {
    const result = await fresh().signIn(starosta.email, starosta.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session.token).toBeTruthy();
      expect(result.session.user.role).toBe('starosta');
      expect(result.session.user.groups).toEqual(INITIAL_CHOICE);
    }
  });

  test('spaces and capitals in the e-mail still sign in', async () => {
    const result = await fresh().signIn(`  ${student.email.toUpperCase()} `, student.password);
    expect(result.ok).toBe(true);
  });

  test('a wrong password and an unknown e-mail give the same error', async () => {
    const service = fresh();
    expect(await service.signIn(student.email, 'zle-haslo-123')).toEqual({ ok: false, error: 'invalid-credentials' });
    expect(await service.signIn('nikt@student.pk.edu.pl', student.password)).toEqual({
      ok: false,
      error: 'invalid-credentials',
    });
  });
});

describe('signInDemo', () => {
  test('returns a session with a token for all four roles and gives the demo student initial groups', async () => {
    const service = fresh();
    const studentSession = await service.signInDemo('student');
    expect(studentSession.token).toBeTruthy();
    expect(studentSession.user.role).toBe('student');
    expect(studentSession.user.groups).toEqual(INITIAL_CHOICE);

    const starostaSession = await service.signInDemo('starosta');
    expect(starostaSession.token).toBeTruthy();
    expect(starostaSession.user.role).toBe('starosta');

    const lecturerSession = await service.signInDemo('prowadzacy');
    expect(lecturerSession.token).toBeTruthy();
    expect(lecturerSession.user.role).toBe('prowadzacy');

    const adminSession = await service.signInDemo('admin');
    expect(adminSession.token).toBeTruthy();
    expect(adminSession.user.role).toBe('admin');
  });
});

describe('signUp', () => {
  test('an address outside the university domain is refused', async () => {
    const result = await fresh().signUp({ ...newStudent, email: 'jan@gmail.com' });
    expect(result).toEqual({ ok: false, error: 'invalid-input' });
  });

  test('an existing e-mail is refused and the account is not overwritten', async () => {
    const service = fresh();
    const result = await service.signUp({ ...newStudent, email: ` ${student.email.toUpperCase()}` });
    expect(result).toEqual({ ok: false, error: 'email-taken' });
    expect((await service.signIn(student.email, student.password)).ok).toBe(true);
  });

  test('a new account signs in with its password and has no groups yet', async () => {
    const service = fresh();
    const created = await service.signUp(newStudent);
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(created.session.token).toBeTruthy();
    }
    const result = await service.signIn(newStudent.email, newStudent.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.session.user.name).toBe('Jan Kowalski');
      expect(result.session.user.field).toBe('Informatyka, I st., rok 1');
      expect(result.session.user.groups).toBeNull();
    }
  });
});

describe('saveGroupChoice and signOut', () => {
  test('the chosen groups come back on the next sign-in', async () => {
    const service = fresh();
    const signedIn = await service.signIn(student.email, student.password);
    if (!signedIn.ok) throw new Error('sign-in failed');
    const saved = await service.saveGroupChoice(signedIn.session.user.id, INITIAL_CHOICE);
    expect(saved.groups).toEqual(INITIAL_CHOICE);
    const again = await service.signIn(student.email, student.password);
    expect(again.ok && again.session.user.groups).toEqual(INITIAL_CHOICE);
  });

  test('an unknown user id is an error', async () => {
    await expect(fresh().saveGroupChoice('u-nobody', INITIAL_CHOICE)).rejects.toThrow();
  });

  test('signOut resolves cleanly', async () => {
    await expect(fresh().signOut('mock-token-u-1-1')).resolves.toBeUndefined();
  });
});

test('two instances do not share accounts', async () => {
  const first = fresh();
  const second = fresh();
  await first.signUp(newStudent);
  expect((await second.signIn(newStudent.email, newStudent.password)).ok).toBe(false);
});
