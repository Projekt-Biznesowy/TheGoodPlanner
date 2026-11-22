import { describe, expect, test } from '@jest/globals';

import {
  EMAIL_DOMAINS,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  validateLogin,
  validateResetEmail,
  validateSignUp,
} from '@/data/auth-rules';

const validSignUp = {
  role: 'student' as const,
  name: 'Kasia Wiśniewska',
  email: 'kasia.w@student.pk.edu.pl',
  password: 'dziesiec10',
};

describe('normalizeEmail', () => {
  test('trims spaces and lowercases', () => {
    expect(normalizeEmail('  Kasia.W@Student.PK.edu.pl ')).toBe('kasia.w@student.pk.edu.pl');
  });
});

describe('validateLogin', () => {
  test('empty fields give both errors', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Podaj e-mail uczelniany',
      password: 'Podaj hasło',
    });
  });

  test('an address without @ gives a format error', () => {
    expect(validateLogin({ email: 'kasia', password: 'cokolwiek' })).toEqual({
      email: 'Wpisz poprawny adres e-mail',
    });
  });

  test('spaces and capitals around a valid address are fine', () => {
    expect(validateLogin({ email: ' Kasia.W@Student.pk.edu.pl ', password: 'cokolwiek' })).toEqual({});
  });

  test('login does not check the university domain', () => {
    expect(validateLogin({ email: 'ktos@gmail.com', password: 'cokolwiek' })).toEqual({});
  });
});

describe('validateSignUp', () => {
  test('a valid student passes', () => {
    expect(validateSignUp(validSignUp)).toEqual({});
  });

  test('a student needs the student domain', () => {
    expect(validateSignUp({ ...validSignUp, email: 'jan@pk.edu.pl' })).toEqual({
      email: 'Użyj maila uczelnianego w domenie @student.pk.edu.pl',
    });
  });

  test('a lecturer cannot use the student domain', () => {
    expect(validateSignUp({ ...validSignUp, role: 'prowadzacy', email: 'jan@student.pk.edu.pl' })).toEqual({
      email: 'Użyj maila uczelnianego w domenie @pk.edu.pl',
    });
  });

  test('a lecturer address on the staff domain passes', () => {
    expect(validateSignUp({ ...validSignUp, role: 'prowadzacy', email: 'Anna.Nowak@PK.edu.pl ' })).toEqual({});
  });

  test('a domain look-alike is rejected', () => {
    expect(validateSignUp({ ...validSignUp, role: 'prowadzacy', email: 'jan@pk.edu.pl.evil.com' }).email).toBe(
      'Użyj maila uczelnianego w domenie @pk.edu.pl',
    );
  });

  test('a bad format is reported before the domain', () => {
    expect(validateSignUp({ ...validSignUp, email: 'kasia' }).email).toBe('Wpisz poprawny adres e-mail');
  });

  test('the password needs at least 10 characters', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(10);
    expect(validateSignUp({ ...validSignUp, password: '123456789' })).toEqual({
      password: 'Hasło musi mieć co najmniej 10 znaków',
    });
    expect(validateSignUp({ ...validSignUp, password: '1234567890' })).toEqual({});
  });

  test('a name made of spaces is missing', () => {
    expect(validateSignUp({ ...validSignUp, name: '   ' })).toEqual({ name: 'Podaj imię i nazwisko' });
  });

  test('domains live in one constant', () => {
    expect(EMAIL_DOMAINS).toEqual({ student: 'student.pk.edu.pl', prowadzacy: 'pk.edu.pl' });
  });
});

describe('validateResetEmail', () => {
  test('empty and malformed addresses are rejected, valid ones pass', () => {
    expect(validateResetEmail('')).toBe('Podaj e-mail uczelniany');
    expect(validateResetEmail('kasia@')).toBe('Wpisz poprawny adres e-mail');
    expect(validateResetEmail('kasia.w@student.pk.edu.pl')).toBeUndefined();
  });
});
