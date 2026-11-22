import { describe, expect, test } from '@jest/globals';

import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import { INITIAL_CHOICE } from '@/data/groups';
import { createAuthMock } from '@/services/auth-mock';

const student = MOCK_ACCOUNTS.find((a) => a.role === 'student')!;
const fresh = () => createAuthMock({ delayMs: 0 });

const newStudent = {
  role: 'student' as const,
  name: 'Jan Kowalski',
  email: 'jan.k@student.pk.edu.pl',
  password: 'dziesiec10',
  field: 'Informatyka, I st., rok 1',
};

describe('signIn', () => {
  test('the test student signs in and the user has no password', async () => {
    const result = await fresh().signIn(student.email, student.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.email).toBe(student.email);
      expect(result.user.role).toBe('student');
      expect(result.user.groups).toBeNull();
      expect('password' in result.user).toBe(false);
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
    const result = await service.signIn(newStudent.email, newStudent.password);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.name).toBe('Jan Kowalski');
      expect(result.user.field).toBe('Informatyka, I st., rok 1');
      expect(result.user.groups).toBeNull();
    }
  });
});

describe('saveGroupChoice', () => {
  test('the chosen groups come back on the next sign-in', async () => {
    const service = fresh();
    const signedIn = await service.signIn(student.email, student.password);
    if (!signedIn.ok) throw new Error('sign-in failed');
    const saved = await service.saveGroupChoice(signedIn.user.id, INITIAL_CHOICE);
    expect(saved.groups).toEqual(INITIAL_CHOICE);
    const again = await service.signIn(student.email, student.password);
    expect(again.ok && again.user.groups).toEqual(INITIAL_CHOICE);
  });

  test('an unknown user id is an error', async () => {
    await expect(fresh().saveGroupChoice('u-nobody', INITIAL_CHOICE)).rejects.toThrow();
  });
});

test('two instances do not share accounts', async () => {
  const first = fresh();
  const second = fresh();
  await first.signUp(newStudent);
  expect((await second.signIn(newStudent.email, newStudent.password)).ok).toBe(false);
});
