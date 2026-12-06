import { describe, expect, test } from '@jest/globals';

import { MOCK_PLAN_COHORTS } from '@/data/mock-plan-groups';
import { createPlanGroupsMock } from '@/services/plan-groups-mock';

describe('plan-groups mock', () => {
  test('lists every cohort of the plan files, in plan order', async () => {
    const service = createPlanGroupsMock({ delayMs: 0 });
    const result = await service.listCohorts();
    expect(result).toEqual({ ok: true, value: MOCK_PLAN_COHORTS.map((item) => item.cohort) });
  });

  test('returns the groups of one cohort', async () => {
    const service = createPlanGroupsMock({ delayMs: 0 });
    const result = await service.cohortGroups('inf-zima-2026-2027:i-st-sem-1');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.cohort.label).toBe('Informatyka, I st. sem. 1');
      expect(result.value.groups.map((group) => group.code)).toContain('GL3');
    }
  });

  test('an unknown cohort is not-found', async () => {
    const service = createPlanGroupsMock({ delayMs: 0 });
    expect(await service.cohortGroups('nope')).toEqual({ ok: false, error: 'not-found' });
  });

  test('results are copies, so callers cannot change the served data', async () => {
    const service = createPlanGroupsMock({ delayMs: 0 });
    const first = await service.cohortGroups('inf-zima-2026-2027:i-st-sem-1');
    if (first.ok) {
      first.value.groups[0].parentCodes.push('X');
      first.value.groups.pop();
    }
    const second = await service.cohortGroups('inf-zima-2026-2027:i-st-sem-1');
    expect(second).toEqual({ ok: true, value: MOCK_PLAN_COHORTS[0] });
  });
});
