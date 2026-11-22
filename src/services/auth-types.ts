import type { SignUpRole } from '@/data/auth-rules';
import type { GroupChoice } from '@/data/groups';

/**
 * Contract of the auth service used by the login and onboarding screens (SCRUM-43).
 * The mock in `auth-mock.ts` implements it now; the real backend service (SCRUM-44) replaces the mock.
 */

export type UserRole = 'student' | 'prowadzacy' | 'admin';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  /** Field of study and year, students only. */
  field: string | null;
  /** Chosen groups; null until the student finishes the group choice. */
  groups: GroupChoice | null;
}

export type AuthResult =
  | { ok: true; user: AuthUser }
  | { ok: false; error: 'invalid-credentials' | 'email-taken' | 'invalid-input' };

export interface SignUpInput {
  role: SignUpRole;
  name: string;
  email: string;
  password: string;
  field: string | null;
}

export interface AuthService {
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(input: SignUpInput): Promise<AuthResult>;
  requestPasswordReset(email: string): Promise<void>;
  saveGroupChoice(userId: string, choice: GroupChoice): Promise<AuthUser>;
}
