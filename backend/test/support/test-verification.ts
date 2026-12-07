import type { Pool } from 'pg';
import { createVerificationRepo, type VerificationRepo } from '../../src/accounts/verification-repo.ts';

export const TEST_VERIFICATION_KEY = Buffer.alloc(32, 7);

export function createTestVerification(pool: Pool): VerificationRepo {
  return createVerificationRepo(pool, { key: TEST_VERIFICATION_KEY });
}
