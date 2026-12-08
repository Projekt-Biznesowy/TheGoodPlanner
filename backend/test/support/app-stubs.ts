import type { AccountsRepo } from '../../src/accounts/accounts-repo.ts';
import type { AppDeps } from '../../src/app.ts';
import type { VerificationRepo } from '../../src/accounts/verification-repo.ts';
import { createMemoryMailer } from './memory-mailer.ts';
import { createMemorySessionStore } from './memory-session-store.ts';

const unused = async (): Promise<never> => {
  throw new Error('accounts are not used in this test');
};

export function stubAccountDeps(): Pick<AppDeps, 'accounts' | 'sessionStore' | 'mailer' | 'verification'> {
  const accounts: AccountsRepo = {
    findByEmail: unused,
    findByPkEmail: unused,
    findPrincipalById: unused,
    findDomainRole: unused,
    registerPending: unused,
    inTransaction: unused,
    verifyPendingEmail: unused,
    resetPassword: unused,
  };
  const verification: VerificationRepo = {
    issue: unused,
    attempt: unused,
    lastIssuedAt: unused,
    invalidateLive: unused,
  };
  return { accounts, verification, sessionStore: createMemorySessionStore(), mailer: createMemoryMailer() };
}
