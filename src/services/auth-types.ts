import type { SignUpRole } from '@/data/auth-rules';
import type { GroupChoice } from '@/data/groups';

/**
 * Contract of the auth service used by the login, onboarding, and session layers.
 * The mock in `auth-mock.ts` implements it now; the real backend service (SCRUM-42) replaces the mock behind `auth.ts`.
 */

export type UserRole = 'student' | 'starosta' | 'prowadzacy' | 'admin';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  /** Field of study and year, students and starostowie only. */
  field: string | null;
  /** Chosen groups; null until the student finishes the group choice. */
  groups: GroupChoice | null;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export type AuthResult =
  | { ok: true; session: AuthSession }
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
  signInDemo(role: UserRole): Promise<AuthSession>;
  signUp(input: SignUpInput): Promise<AuthResult>;
  signOut(token: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  saveGroupChoice(userId: string, choice: GroupChoice): Promise<AuthUser>;
}
