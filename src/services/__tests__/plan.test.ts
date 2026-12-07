import { afterEach, describe, expect, jest, test } from '@jest/globals';

import type { HttpFetch } from '@/services/http-client';

declare function require(id: '@/services/plan'): typeof import('@/services/plan');
declare function require(id: '@/services/plan-mock'): typeof import('@/services/plan-mock');
declare function require(id: '@/services/plan-http'): typeof import('@/services/plan-http');

function loadPlanModules() {
  jest.resetModules();
  const plan = require('@/services/plan');
  const planMock = require('@/services/plan-mock');
  const planHttp = require('@/services/plan-http');
  return { plan, planMock, planHttp };
}

describe('plan service entry point', () => {
  const originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    if (originalApiUrl === undefined) {
      delete process.env.EXPO_PUBLIC_API_URL;
    } else {
      process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
    }
    globalThis.fetch = originalFetch;
    jest.resetModules();
  });

  test('selects mockPlanService when EXPO_PUBLIC_API_URL is unset or blank', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const unsetModules = loadPlanModules();
    expect(unsetModules.plan.planService).toBe(unsetModules.planMock.planService);
    expect(unsetModules.plan.isMockPlan()).toBe(true);

    for (const blankUrl of ['', '   ', '\t\n']) {
      process.env.EXPO_PUBLIC_API_URL = blankUrl;
      const blankModules = loadPlanModules();
      expect(blankModules.plan.planService).toBe(blankModules.planMock.planService);
      expect(blankModules.plan.isMockPlan()).toBe(true);
    }
  });

  test('selects httpPlanService and calls configured backend when EXPO_PUBLIC_API_URL is set', async () => {
    process.env.EXPO_PUBLIC_API_URL = '  http://127.0.0.1:3000/  ';
    const { plan, planHttp } = loadPlanModules();

    expect(plan.planService).toBe(planHttp.planService);
    expect(plan.isMockPlan()).toBe(false);

    const fetchMock = jest.fn<HttpFetch>(async () => {
      return {
        status: 200,
        ok: true,
        headers: {
          get: (name: string) => {
            const lower = name.toLowerCase();
            if (lower === 'x-plan-version') return '4';
            if (lower === 'x-plan-hash') return 'sha256:live';
            return null;
          },
        } as unknown as Headers,
        text: async () =>
          JSON.stringify({
            cohortId: 'cohort-1',
            planVersion: 4,
            planHash: 'sha256:live',
            updatedAt: '2026-12-07T09:30:00.000Z',
          }),
      } as unknown as Response;
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await plan.planService.getPlanVersion('tok-live');
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:3000/plans/version',
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer tok-live' },
      }),
    );
    expect(result).toEqual({
      ok: true,
      planVersion: 4,
      planHash: 'sha256:live',
      data: {
        cohortId: 'cohort-1',
        planVersion: 4,
        planHash: 'sha256:live',
        updatedAt: '2026-12-07T09:30:00.000Z',
      },
    });
  });

  test('selects httpPlanService without falling back to mock when EXPO_PUBLIC_API_URL is non-blank but invalid', async () => {
    process.env.EXPO_PUBLIC_API_URL = 'not-a-valid-url';
    const { plan, planHttp } = loadPlanModules();

    expect(plan.planService).toBe(planHttp.planService);
    expect(plan.isMockPlan()).toBe(false);
    await expect(plan.planService.getMyPlan('tok-live')).resolves.toEqual({
      ok: false,
      error: 'network-error',
    });
  });
});
