import { authService as mockAuthService } from '@/services/auth-mock';
import type { AuthService } from '@/services/auth-types';

/**
 * Single auth client entry point used by UI screens and session state.
 * Swap the mock implementation here when integrating the real backend (SCRUM-42 / C6).
 */
export const authService: AuthService = mockAuthService;

/**
 * Returns whether the app is running against the mock auth service.
 * Evaluates to false when `EXPO_PUBLIC_API_URL` is configured for a backend build.
 */
export function isMockAuth(apiUrl: string | undefined = process.env.EXPO_PUBLIC_API_URL): boolean {
  return !apiUrl?.trim();
}

/**
 * Demo sign-in ("KONTA DEMO") is available only on mock builds where `signInDemo` exists.
 */
export function isDemoSignInAvailable(
  service: Partial<AuthService> = authService,
  apiUrl: string | undefined = process.env.EXPO_PUBLIC_API_URL,
): boolean {
  return isMockAuth(apiUrl) && typeof service.signInDemo === 'function';
}

export type {
  AuthResult,
  AuthService,
  AuthSession,
  AuthUser,
  CodeDispatchResult,
  CodeVerifyError,
  ConfirmPasswordResetInput,
  ConfirmPasswordResetResult,
  CurrentUserResult,
  ResendCodeInput,
  SignInError,
  SignInResult,
  SignUpError,
  SignUpInput,
  SignUpResult,
  UserRole,
  VerificationPurpose,
  VerifyEmailInput,
  VerifyEmailResult,
} from '@/services/auth-types';
