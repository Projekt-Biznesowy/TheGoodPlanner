import type { SignUpRole } from '@/data/auth-rules';
import type { GroupChoice } from '@/data/groups';

/**
 * Contract of the auth service used by the login, verification, reset, and session layers.
 * The mock in `auth-mock.ts` implements it now; the real HTTP client replaces the mock behind `auth.ts`.
 */

export type UserRole = 'student' | 'starosta' | 'lecturer' | 'admin';

export type VerificationPurpose = 'email-verify' | 'password-reset';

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

export type SignInError = 'invalid-credentials' | 'unverified' | 'too-many-attempts' | 'invalid-input';

export type SignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: SignInError };

/** Alias kept for backward compatibility with existing sign-in callers. */
export type AuthResult = SignInResult;

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  field: string | null;
}

export type SignUpError = 'unsupported-domain' | 'email-taken' | 'invalid-input';

export type SignUpResult =
  | {
      ok: true;
      status: 'pending-verification';
      email: string;
      role: SignUpRole;
      expiresInSeconds: number;
      resendAfterSeconds: number;
    }
  | { ok: false; error: SignUpError };

export interface VerifyEmailInput {
  email: string;
  code: string;
}

export type CodeVerifyError = 'invalid-code' | 'code-expired' | 'code-blocked' | 'invalid-input';

export type VerifyEmailResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: CodeVerifyError };

export interface ResendCodeInput {
  email: string;
  purpose: VerificationPurpose;
}

export type CodeDispatchResult =
  | {
      ok: true;
      email: string;
      expiresInSeconds: number;
      resendAfterSeconds: number;
    }
  | { ok: false; error: 'invalid-input' }
  | { ok: false; error: 'resend-cooldown'; retryAfterSeconds: number };

export interface ConfirmPasswordResetInput {
  email: string;
  code: string;
  newPassword: string;
}

export type ConfirmPasswordResetResult =
  | { ok: true }
  | { ok: false; error: CodeVerifyError };

export type CurrentUserResult =
  | { ok: true; user: AuthUser }
  | { ok: false; error: 'unauthorized' };

export interface AuthService {
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Mock-only demo shortcut; omitted by real backend implementations. */
  signInDemo?(role: UserRole): Promise<AuthSession>;
  signUp(input: SignUpInput): Promise<SignUpResult>;
  verifyEmail(input: VerifyEmailInput): Promise<VerifyEmailResult>;
  resendCode(input: ResendCodeInput): Promise<CodeDispatchResult>;
  signOut(token: string): Promise<void>;
  getCurrentUser(token: string): Promise<CurrentUserResult>;
  requestPasswordReset(email: string): Promise<CodeDispatchResult>;
  confirmPasswordReset(input: ConfirmPasswordResetInput): Promise<ConfirmPasswordResetResult>;
  saveGroupChoice(userId: string, choice: GroupChoice): Promise<AuthUser>;
}
