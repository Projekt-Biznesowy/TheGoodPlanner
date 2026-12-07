import { describe, expect, test } from '@jest/globals';

import {
  AUTH_ERRORS,
  formatWaitDuration,
  REQUEST_FAILED,
  resendCooldownMessage,
  tooManyAttemptsMessage,
} from '@/data/auth-messages';
import {
  CODE_TTL_SECONDS,
  EMAIL_DOMAIN_ROLES,
  MAX_CODE_ATTEMPTS,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  normalizeEmail,
  normalizeVerificationCode,
  RESEND_COOLDOWN_SECONDS,
  roleForEmail,
  VERIFICATION_CODE_LENGTH,
  validateLogin,
  validateNewPassword,
  validatePasswordResetConfirm,
  validateResetEmail,
  validateSignUp,
  validateVerificationCode,
} from '@/data/auth-rules';

const validSignUp = {
  name: 'Kasia Wiśniewska',
  email: 'kasia.w@student.pk.edu.pl',
  password: 'dziesiec10',
};

describe('normalizeEmail', () => {
  test('trims spaces and lowercases', () => {
    expect(normalizeEmail('  Kasia.W@Student.PK.edu.pl ')).toBe('kasia.w@student.pk.edu.pl');
  });
});

describe('roleForEmail', () => {
  test('maps student.pk.edu.pl and doktorant.pk.edu.pl to student and pk.edu.pl to lecturer', () => {
    expect(EMAIL_DOMAIN_ROLES).toEqual({
      'student.pk.edu.pl': 'student',
      'doktorant.pk.edu.pl': 'student',
      'pk.edu.pl': 'lecturer',
    });
    expect(roleForEmail('kasia.w@student.pk.edu.pl')).toBe('student');
    expect(roleForEmail('  jan.kowalski@DOKTORANT.PK.EDU.PL ')).toBe('student');
    expect(roleForEmail('Anna.Nowak@PK.edu.pl')).toBe('lecturer');
  });

  test('rejects non-PK domains, subdomains, look-alikes, and malformed addresses', () => {
    expect(roleForEmail('jan@gmail.com')).toBeNull();
    expect(roleForEmail('jan@pk.edu.pl.evil.com')).toBeNull();
    expect(roleForEmail('jan@student.pk.edu.pl.evil.com')).toBeNull();
    expect(roleForEmail('jan@fakepk.edu.pl')).toBeNull();
    expect(roleForEmail('jan@sub.student.pk.edu.pl')).toBeNull();
    expect(roleForEmail('jan@admin.pk.edu.pl')).toBeNull();
    expect(roleForEmail('a@b@student.pk.edu.pl')).toBeNull();
    expect(roleForEmail('@student.pk.edu.pl')).toBeNull();
    expect(roleForEmail('student.pk.edu.pl')).toBeNull();
    expect(roleForEmail('jan kowalski@student.pk.edu.pl')).toBeNull();
    expect(roleForEmail('')).toBeNull();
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
  test('accepts student, doktorant, and lecturer PK domains without requiring a role parameter', () => {
    expect(validateSignUp(validSignUp)).toEqual({});
    expect(validateSignUp({ ...validSignUp, email: 'jan@doktorant.pk.edu.pl' })).toEqual({});
    expect(validateSignUp({ ...validSignUp, email: 'Anna.Nowak@PK.edu.pl ' })).toEqual({});
  });

  test('rejects non-PK and look-alike domains with the unsupported domain error', () => {
    expect(validateSignUp({ ...validSignUp, email: 'jan@gmail.com' })).toEqual({
      email: AUTH_ERRORS.unsupportedDomain,
    });
    expect(validateSignUp({ ...validSignUp, email: 'jan@pk.edu.pl.evil.com' })).toEqual({
      email: AUTH_ERRORS.unsupportedDomain,
    });
  });

  test('a bad format is reported before the domain', () => {
    expect(validateSignUp({ ...validSignUp, email: 'kasia' }).email).toBe('Wpisz poprawny adres e-mail');
  });

  test('the password needs 10 to 256 characters', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(10);
    expect(MAX_PASSWORD_LENGTH).toBe(256);
    expect(validateSignUp({ ...validSignUp, password: '123456789' })).toEqual({
      password: 'Hasło musi mieć co najmniej 10 znaków',
    });
    expect(validateSignUp({ ...validSignUp, password: '1234567890' })).toEqual({});
    expect(validateSignUp({ ...validSignUp, password: 'a'.repeat(257) })).toEqual({
      password: 'Hasło może mieć co najwyżej 256 znaków',
    });
  });

  test('a name made of spaces is missing', () => {
    expect(validateSignUp({ ...validSignUp, name: '   ' })).toEqual({ name: 'Podaj imię i nazwisko' });
  });
});

describe('validateResetEmail', () => {
  test('empty and malformed addresses are rejected, valid ones pass', () => {
    expect(validateResetEmail('')).toBe('Podaj e-mail uczelniany');
    expect(validateResetEmail('kasia@')).toBe('Wpisz poprawny adres e-mail');
    expect(validateResetEmail('kasia.w@student.pk.edu.pl')).toBeUndefined();
  });
});

describe('verification code rules', () => {
  test('exposes the agreed code constants', () => {
    expect(VERIFICATION_CODE_LENGTH).toBe(6);
    expect(MAX_CODE_ATTEMPTS).toBe(5);
    expect(CODE_TTL_SECONDS).toBe(900);
    expect(RESEND_COOLDOWN_SECONDS).toBe(60);
  });

  test('normalizeVerificationCode removes spaces and dashes without dropping non-digits', () => {
    expect(normalizeVerificationCode(' 123 456 ')).toBe('123456');
    expect(normalizeVerificationCode('123-456')).toBe('123456');
    expect(normalizeVerificationCode('12ab56')).toBe('12ab56');
  });

  test('validateVerificationCode accepts 6 digits and rejects empty, short, long, or non-digit values', () => {
    expect(validateVerificationCode('')).toBe('Podaj 6-cyfrowy kod');
    expect(validateVerificationCode('   ')).toBe('Podaj 6-cyfrowy kod');
    expect(validateVerificationCode('12345')).toBe('Kod musi składać się z 6 cyfr');
    expect(validateVerificationCode('1234567')).toBe('Kod musi składać się z 6 cyfr');
    expect(validateVerificationCode('12345a')).toBe('Kod musi składać się z 6 cyfr');
    expect(validateVerificationCode('123456')).toBeUndefined();
    expect(validateVerificationCode(' 123-456 ')).toBeUndefined();
  });
});

describe('validateNewPassword and validatePasswordResetConfirm', () => {
  test('validateNewPassword requires a non-empty password of 10 to 256 characters', () => {
    expect(validateNewPassword('')).toBe('Podaj nowe hasło');
    expect(validateNewPassword('short123')).toBe('Hasło musi mieć co najmniej 10 znaków');
    expect(validateNewPassword('bezpieczne10')).toBeUndefined();
    expect(validateNewPassword('a'.repeat(257))).toBe('Hasło może mieć co najwyżej 256 znaków');
  });

  test('validatePasswordResetConfirm validates both code and newPassword', () => {
    expect(validatePasswordResetConfirm({ code: '', newPassword: '' })).toEqual({
      code: 'Podaj 6-cyfrowy kod',
      newPassword: 'Podaj nowe hasło',
    });
    expect(validatePasswordResetConfirm({ code: '12345', newPassword: '123456789' })).toEqual({
      code: 'Kod musi składać się z 6 cyfr',
      newPassword: 'Hasło musi mieć co najmniej 10 znaków',
    });
    expect(validatePasswordResetConfirm({ code: ' 123 456 ', newPassword: 'bezpieczne10' })).toEqual({});
  });
});

describe('auth Polish copy', () => {
  test('covers code, domain, unverified, rate limit, and cooldown messages with no mentions of link', () => {
    expect(REQUEST_FAILED.passwordReset).toBe('Nie udało się wysłać kodu. Spróbuj ponownie.');
    expect(AUTH_ERRORS.invalidCode).toBeTruthy();
    expect(AUTH_ERRORS.codeExpired).toBeTruthy();
    expect(AUTH_ERRORS.codeBlocked).toContain('5');
    expect(AUTH_ERRORS.unsupportedDomain).toContain('doktorant.pk.edu.pl');
    expect(AUTH_ERRORS.unverified).toContain('6-cyfrowy kod');
    expect(AUTH_ERRORS.tooManyAttempts).toBeTruthy();
    expect(AUTH_ERRORS.tooManyCodeAttempts).toBeTruthy();
    expect(AUTH_ERRORS.resendCooldown).toBeTruthy();
    expect(AUTH_ERRORS.networkError).toBeTruthy();
    expect(AUTH_ERRORS.serverError).toBeTruthy();
    expect(resendCooldownMessage(42)).toBe('Nowy kod możesz wysłać za 42 s.');
    expect(resendCooldownMessage(0)).toBe('Nowy kod możesz wysłać za 0 s.');
    expect(resendCooldownMessage(-5)).toBe('Nowy kod możesz wysłać za 0 s.');
    expect(resendCooldownMessage(Number.NaN)).toBe('Nowy kod możesz wysłać za 0 s.');
    expect(resendCooldownMessage(60)).toBe('Nowy kod możesz wysłać za 60 s.');
    expect(resendCooldownMessage(61)).toBe('Nowy kod możesz wysłać za 1 min 1 s.');
    expect(resendCooldownMessage(120)).toBe('Nowy kod możesz wysłać za 2 min.');
    expect(resendCooldownMessage(3599)).toBe('Nowy kod możesz wysłać za 59 min 59 s.');
    expect(resendCooldownMessage(3600)).toBe('Nowy kod możesz wysłać za 1 godz.');
    expect(resendCooldownMessage(5400)).toBe('Nowy kod możesz wysłać za 1 godz. 30 min.');
    expect(resendCooldownMessage(7199)).toBe('Nowy kod możesz wysłać za 2 godz.');
    expect(resendCooldownMessage(86400)).toBe('Nowy kod możesz wysłać za 24 godz.');
    expect(formatWaitDuration(90)).toBe('1 min 30 s');
    expect(tooManyAttemptsMessage(undefined, 'sign-in')).toBe(AUTH_ERRORS.tooManyAttempts);
    expect(tooManyAttemptsMessage(undefined, 'code')).toBe(AUTH_ERRORS.tooManyCodeAttempts);
    expect(tooManyAttemptsMessage(180, 'code')).toBe('Za dużo nieudanych prób. Spróbuj ponownie za 3 min.');

    const allMessages = [
      ...Object.values(REQUEST_FAILED),
      ...Object.values(AUTH_ERRORS),
      resendCooldownMessage(15),
      resendCooldownMessage(86400),
      tooManyAttemptsMessage(120, 'sign-in'),
    ];
    for (const message of allMessages) {
      expect(message.toLowerCase()).not.toContain('link');
    }
  });
});
