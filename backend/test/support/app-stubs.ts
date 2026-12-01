import type { AccountsRepo } from '../../src/accounts/accounts-repo.ts';
import type { AppDeps } from '../../src/app.ts';
import { createMemorySessionStore } from './memory-session-store.ts';

const unused = async (): Promise<never> => {
  throw new Error('accounts are not used in this test');
};

export function stubAccountDeps(): Pick<AppDeps, 'accounts' | 'sessionStore'> {
  const accounts: AccountsRepo = {
    findByEmail: unused,
    findPrincipalById: unused,
    findDomainRole: unused,
    createAccount: unused,
  };
  return { accounts, sessionStore: createMemorySessionStore() };
}
