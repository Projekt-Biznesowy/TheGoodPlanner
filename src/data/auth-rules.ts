/**
 * On-device validation for sign-in, sign-up and password reset (SCRUM-43).
 * The allowed domains are temporary until the SCRUM-41 spike settles them.
 */

export type SignUpRole = 'student' | 'prowadzacy';

/** University e-mail domain per role. Change only here. */
export const EMAIL_DOMAINS: Record<SignUpRole, string> = {
  student: 'student.pk.edu.pl',
  prowadzacy: 'pk.edu.pl',
};

export const MIN_PASSWORD_LENGTH = 10;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type LoginErrors = Partial<Record<'email' | 'password', string>>;
export type SignUpErrors = Partial<Record<'name' | 'email' | 'password', string>>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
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

export function validateSignUp({
  role,
  name,
  email,
  password,
}: {
  role: SignUpRole;
  name: string;
  email: string;
  password: string;
}): SignUpErrors {
  const errors: SignUpErrors = {};
  if (!name.trim()) {
    errors.name = 'Podaj imię i nazwisko';
  }
  const domain = EMAIL_DOMAINS[role];
  const emailProblem = emailError(email);
  if (emailProblem) {
    errors.email = emailProblem;
  } else if (!normalizeEmail(email).endsWith(`@${domain}`)) {
    errors.email = `Użyj maila uczelnianego w domenie @${domain}`;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków`;
  }
  return errors;
}

export function validateResetEmail(email: string): string | undefined {
  return emailError(email);
}
