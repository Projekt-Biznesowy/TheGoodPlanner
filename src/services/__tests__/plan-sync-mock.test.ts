import { describe, expect, test } from '@jest/globals';

import { createPlanSyncMock, scenarioFromEnv } from '@/services/plan-sync-mock';

const NOW = new Date(2026, 11, 2, 8, 2);

describe('plan sync mock', () => {
  test('the ready scenario saves the plan now', async () => {
    expect(await createPlanSyncMock({ scenario: 'ready', delayMs: 0, now: () => NOW }).refresh()).toEqual({
      ok: true,
      savedAt: NOW.toISOString(),
    });
  });

  test('a refresh error keeps the earlier stored plan', async () => {
    const result = await createPlanSyncMock({ scenario: 'error', delayMs: 0, now: () => NOW }).refresh();
    expect(result.ok).toBe(false);
    expect(result.savedAt).not.toBeNull();
  });

  test('the first start without internet has no stored plan', async () => {
    expect(await createPlanSyncMock({ scenario: 'first-offline', delayMs: 0, now: () => NOW }).refresh()).toEqual({
      ok: false,
      savedAt: null,
    });
  });

  test('the loading scenario never finishes', async () => {
    const pending = createPlanSyncMock({ scenario: 'loading', delayMs: 0, now: () => NOW }).refresh();
    const winner = await Promise.race([pending.then(() => 'done'), new Promise((resolve) => setTimeout(() => resolve('waiting'), 20))]);
    expect(winner).toBe('waiting');
  });

  test('the scenario comes from the environment, ready by default', () => {
    expect(scenarioFromEnv('error')).toBe('error');
    expect(scenarioFromEnv('first-offline')).toBe('first-offline');
    expect(scenarioFromEnv('cokolwiek')).toBe('ready');
    expect(scenarioFromEnv(undefined)).toBe('ready');
  });
});
