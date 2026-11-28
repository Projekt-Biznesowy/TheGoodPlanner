/**
 * Single account management entry point used by the settings screen.
 * Swap the mock export here when the backend provides account deletion.
 */
export { accountService } from '@/services/account-mock';
export type { AccountService, AccountUser, DeleteAccountResult } from '@/services/account-types';
