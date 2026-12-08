import { authService as httpAuthService } from '@/services/auth-http';
import { authService as mockAuthService } from '@/services/auth-mock';
import type { AuthService } from '@/services/auth-types';

/**
 * Returns whether the app is running against the mock auth service.
 * Evaluates to false when `EXPO_PUBLIC_API_URL` is configured for a backend build.
 */
export function isMockAuth(apiUrl: string | undefined = process.env.EXPO_PUBLIC_API_URL): boolean {
  return !apiUrl?.trim();
}

/**
 * Single auth client entry point used by UI screens and session state.
 * Selects the mock or HTTP implementation in one line based on `EXPO_PUBLIC_API_URL`.
 */
export const authService: AuthService = isMockAuth() ? mockAuthService : httpAuthService;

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
  AuthTransportError,
  AuthUser,
  CodeDispatchError,
  CodeDispatchResult,
  CodeVerifyError,
  ConfirmPasswordResetInput,
  ConfirmPasswordResetResult,
  CurrentUserError,
  CurrentUserResult,
  ResendCodeInput,
  SignInError,
  SignInResult,
  SignOutError,
  SignOutResult,
  SignUpError,
  SignUpInput,
  SignUpResult,
  UserRole,
  VerificationPurpose,
  VerifyEmailInput,
  VerifyEmailResult,
} from '@/services/auth-types';
