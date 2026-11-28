import type { AccountService } from '@/services/account-types';

interface AccountMockOptions {
  /** Simulated network delay, so the dialog can show its busy state. */
  delayMs?: number;
}

/**
 * Mock account management. Students and starostowie may delete their account; lecturer and admin
 * accounts are managed by the university, as the prototype notes say. The demo account itself stays
 * in the auth mock, so it can sign in again.
 */
export function createAccountMock({ delayMs = 400 }: AccountMockOptions = {}): AccountService {
  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  return {
    async deleteAccount(user) {
      await wait();
      return user.role === 'student' || user.role === 'starosta' ? { ok: true } : { ok: false, error: 'not-allowed' };
    },
  };
}

export const accountService = createAccountMock();
