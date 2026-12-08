import type { SignUpRole } from '@/data/auth-rules';
import type { GroupChoice } from '@/data/groups';

/**
 * Contract of the auth service used by the login, verification, reset, and session layers.
 * The mock in `auth-mock.ts` implements it now; the real HTTP client replaces the mock behind `auth.ts`.
 */

export type UserRole = 'student' | 'starosta' | 'lecturer' | 'admin';

export type VerificationPurpose = 'email-verify' | 'password-reset';

export type AuthTransportError = 'network-error' | 'server-error';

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

export type SignInError =
  | 'invalid-credentials'
  | 'unverified'
  | 'too-many-attempts'
  | 'invalid-input'
  | AuthTransportError;

export type SignInResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: 'too-many-attempts'; retryAfterSeconds?: number }
  | { ok: false; error: Exclude<SignInError, 'too-many-attempts'> };

/** Alias kept for backward compatibility with existing sign-in callers. */
export type AuthResult = SignInResult;

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  field: string | null;
}

export type SignUpError =
  | 'unsupported-domain'
  | 'email-taken'
  | 'resend-cooldown'
  | 'invalid-input'
  | AuthTransportError;

export type SignUpResult =
  | {
      ok: true;
      status: 'pending-verification';
      email: string;
      role: SignUpRole;
      expiresInSeconds: number;
      resendAfterSeconds: number;
    }
  | { ok: false; error: 'resend-cooldown'; retryAfterSeconds: number }
  | { ok: false; error: Exclude<SignUpError, 'resend-cooldown'> };

export interface VerifyEmailInput {
  email: string;
  code: string;
  /** Sign-up password required by backend POST /auth/verify-email; kept optional for `auth-mock.test.ts` missing-password coverage. */
  password?: string;
}

export type CodeVerifyError =
  | 'invalid-code'
  | 'code-expired'
  | 'code-blocked'
  | 'too-many-attempts'
  | 'invalid-input'
  | AuthTransportError;

export type VerifyEmailResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: 'too-many-attempts'; retryAfterSeconds?: number }
  | { ok: false; error: Exclude<CodeVerifyError, 'too-many-attempts'> };

export interface ResendCodeInput {
  email: string;
  purpose: VerificationPurpose;
}

export type CodeDispatchError = 'invalid-input' | 'resend-cooldown' | AuthTransportError;

export type CodeDispatchResult =
  | {
      ok: true;
      email: string;
      expiresInSeconds: number;
      resendAfterSeconds: number;
    }
  | { ok: false; error: 'resend-cooldown'; retryAfterSeconds: number }
  | { ok: false; error: Exclude<CodeDispatchError, 'resend-cooldown'> };

export interface ConfirmPasswordResetInput {
  email: string;
  code: string;
  newPassword: string;
}

export type ConfirmPasswordResetResult =
  | { ok: true }
  | { ok: false; error: 'too-many-attempts'; retryAfterSeconds?: number }
  | { ok: false; error: Exclude<CodeVerifyError, 'too-many-attempts'> };

export type CurrentUserError = 'unauthorized' | AuthTransportError;

export type CurrentUserResult =
  | { ok: true; user: AuthUser; profileSource?: 'full' | 'minimal' }
  | { ok: false; error: CurrentUserError };

export type SignOutError = 'unauthorized' | AuthTransportError;

export type SignOutResult =
  | { ok: true }
  | { ok: false; error: SignOutError };

export interface AuthService {
  signIn(email: string, password: string): Promise<SignInResult>;
  /** Mock-only demo shortcut; omitted by real backend implementations. */
  signInDemo?(role: UserRole): Promise<AuthSession>;
  signUp(input: SignUpInput): Promise<SignUpResult>;
  verifyEmail(input: VerifyEmailInput): Promise<VerifyEmailResult>;
  resendCode(input: ResendCodeInput): Promise<CodeDispatchResult>;
  signOut(token: string): Promise<SignOutResult>;
  getCurrentUser(token: string): Promise<CurrentUserResult>;
  requestPasswordReset(email: string): Promise<CodeDispatchResult>;
  confirmPasswordReset(input: ConfirmPasswordResetInput): Promise<ConfirmPasswordResetResult>;
  saveGroupChoice(userId: string, choice: GroupChoice): Promise<AuthUser>;
}
