import { AUTH_ERRORS } from '@/data/auth-messages';

/**
 * On-device validation for sign-in, sign-up, verification codes and password reset (SCRUM-43, SCRUM-54).
 */

export type SignUpRole = 'student' | 'lecturer';

/** University e-mail domain-to-role map derived from SCRUM-41. Change only here. */
export const EMAIL_DOMAIN_ROLES: Record<string, SignUpRole> = {
  'student.pk.edu.pl': 'student',
  'doktorant.pk.edu.pl': 'student',
  'pk.edu.pl': 'lecturer',
};

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 256;
export const VERIFICATION_CODE_LENGTH = 6;
export const MAX_CODE_ATTEMPTS = 5;
export const CODE_TTL_SECONDS = 900;
export const RESEND_COOLDOWN_SECONDS = 60;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOMAIN_ROLE_MAP = new Map<string, SignUpRole>(Object.entries(EMAIL_DOMAIN_ROLES));
const CODE_DIGITS = new RegExp(`^\\d{${VERIFICATION_CODE_LENGTH}}$`);

export type LoginErrors = Partial<Record<'email' | 'password', string>>;
export type SignUpErrors = Partial<Record<'name' | 'email' | 'password', string>>;
export type PasswordResetConfirmErrors = Partial<Record<'code' | 'newPassword', string>>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Derives the sign-up role from a PK university e-mail domain, rejecting non-PK and look-alike domains. */
export function roleForEmail(email: string): SignUpRole | null {
  const normalized = normalizeEmail(email);
  if (!EMAIL_FORMAT.test(normalized)) {
    return null;
  }
  const parts = normalized.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  return DOMAIN_ROLE_MAP.get(parts[1]) ?? null;
}

function emailError(email: string): string | undefined {
  const value = normalizeEmail(email);
  if (!value) {
    return 'Podaj e-mail uczelniany';
  }
  if (!EMAIL_FORMAT.test(value)) {
    return 'Wpisz poprawny adres e-mail';
  }
  return undefined;
}

export function validateLogin({ email, password }: { email: string; password: string }): LoginErrors {
  const errors: LoginErrors = {};
  const emailProblem = emailError(email);
  if (emailProblem) {
    errors.email = emailProblem;
  }
  if (!password) {
    errors.password = 'Podaj hasło';
  }
  return errors;
}

/** Validates sign-up input. The role is derived from the PK e-mail domain. */
export function validateSignUp({
  name,
  email,
  password,
}: {
  name: string;
  email: string;
  password: string;
}): SignUpErrors {
  const errors: SignUpErrors = {};
  if (!name.trim()) {
    errors.name = 'Podaj imię i nazwisko';
  }
  const emailProblem = emailError(email);
  if (emailProblem) {
    errors.email = emailProblem;
  } else if (!roleForEmail(email)) {
    errors.email = AUTH_ERRORS.unsupportedDomain;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków`;
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = `Hasło może mieć co najwyżej ${MAX_PASSWORD_LENGTH} znaków`;
  }
  return errors;
}

export function validateResetEmail(email: string): string | undefined {
  return emailError(email);
}

/** Strips spaces and dashes commonly typed or pasted inside a 6-digit verification code. */
export function normalizeVerificationCode(code: string): string {
  return code.replace(/[\s-]+/g, '');
}

export function validateVerificationCode(code: string): string | undefined {
  const normalized = normalizeVerificationCode(code);
  if (!normalized) {
    return `Podaj ${VERIFICATION_CODE_LENGTH}-cyfrowy kod`;
  }
  if (!CODE_DIGITS.test(normalized)) {
    return `Kod musi składać się z ${VERIFICATION_CODE_LENGTH} cyfr`;
  }
  return undefined;
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) {
    return 'Podaj nowe hasło';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Hasło może mieć co najwyżej ${MAX_PASSWORD_LENGTH} znaków`;
  }
  return undefined;
}

export function validatePasswordResetConfirm({
  code,
  newPassword,
}: {
  code: string;
  newPassword: string;
}): PasswordResetConfirmErrors {
  const errors: PasswordResetConfirmErrors = {};
  const codeProblem = validateVerificationCode(code);
  if (codeProblem) {
    errors.code = codeProblem;
  }
  const passwordProblem = validateNewPassword(newPassword);
  if (passwordProblem) {
    errors.newPassword = passwordProblem;
  }
  return errors;
}
