/**
 * Single auth client entry point used by UI screens and session state.
 * Swap the mock export here when integrating the real backend (SCRUM-42).
 */
export { authService } from '@/services/auth-mock';
export type {
  AuthResult,
  AuthService,
  AuthSession,
  AuthUser,
  SignUpInput,
  UserRole,
} from '@/services/auth-types';
