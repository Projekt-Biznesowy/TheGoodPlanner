import { describe, expect, test } from '@jest/globals';

import { cohortGroupsStatus } from '@/hooks/use-plan-groups';

describe('cohortGroupsStatus', () => {
  test('no cohort picked yet is idle, not loading', () => {
    expect(cohortGroupsStatus(null, null)).toBe('idle');
  });

  test('a picked cohort loads until its groups arrive, then is ready or failed', () => {
    expect(cohortGroupsStatus('inf-1', null)).toBe('loading');
    expect(cohortGroupsStatus('inf-1', { data: { cohort: { id: 'inf-1', label: 'Informatyka' }, groups: [] } })).toBe(
      'ready',
    );
    expect(cohortGroupsStatus('inf-1', { data: null })).toBe('error');
  });
});
