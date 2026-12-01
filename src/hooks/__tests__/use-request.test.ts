import { describe, expect, test } from '@jest/globals';

import { REQUEST_FAILED } from '@/data/auth-messages';
import { settle } from '@/hooks/use-request';

describe('settle', () => {
  test('a request that finishes counts as done', async () => {
    await expect(settle(async () => {})).resolves.toBe(true);
  });

  test('a request that throws, e.g. a network error, counts as failed instead of rejecting', async () => {
    await expect(
      settle(async () => {
        throw new Error('Network request failed');
      }),
    ).resolves.toBe(false);
  });

  test('a request that reports a failure the screen cannot show at a field counts as failed', async () => {
    await expect(settle(async () => false)).resolves.toBe(false);
  });
});

describe('request failure messages', () => {
  test('each screen says what did not work', () => {
    expect(REQUEST_FAILED).toEqual({
      signIn: 'Nie udało się zalogować. Spróbuj ponownie.',
      passwordReset: 'Nie udało się wysłać kodu. Spróbuj ponownie.',
      passwordResetConfirm: 'Nie udało się ustawić nowego hasła. Spróbuj ponownie.',
      verifyEmail: 'Nie udało się potwierdzić kodu. Spróbuj ponownie.',
      resendCode: 'Nie udało się ponownie wysłać kodu. Spróbuj ponownie.',
      signUp: 'Nie udało się założyć konta. Spróbuj ponownie.',
      saveGroups: 'Nie udało się zapisać wyboru. Spróbuj ponownie.',
    });
  });
});
