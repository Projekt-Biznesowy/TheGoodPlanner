import type { AuthUser } from '@/services/auth-types';

/**
 * Contract of account management outside sign-in (SCRUM-65), kept apart from the auth contract.
 * The mock in `account-mock.ts` implements it now; the backend replaces the mock behind `account.ts`.
 */

export type AccountUser = Pick<AuthUser, 'id' | 'role'>;

export type DeleteAccountResult = { ok: true } | { ok: false; error: 'unavailable' | 'not-allowed' };

export interface AccountService {
  deleteAccount(user: AccountUser): Promise<DeleteAccountResult>;
}
