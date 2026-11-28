import { describe, expect, test } from '@jest/globals';

import { createAccountMock } from '@/services/account-mock';

const fresh = () => createAccountMock({ delayMs: 0 });

describe('deleteAccount', () => {
  test('a student can delete their account', async () => {
    await expect(fresh().deleteAccount({ id: 'u-1', role: 'student' })).resolves.toEqual({ ok: true });
  });

  test('a starosta can delete their account', async () => {
    await expect(fresh().deleteAccount({ id: 'u-4', role: 'starosta' })).resolves.toEqual({ ok: true });
  });

  test('a lecturer and an admin cannot delete their account in the app', async () => {
    const service = fresh();
    await expect(service.deleteAccount({ id: 'u-2', role: 'lecturer' })).resolves.toEqual({ ok: false, error: 'not-allowed' });
    await expect(service.deleteAccount({ id: 'u-3', role: 'admin' })).resolves.toEqual({ ok: false, error: 'not-allowed' });
  });
});
