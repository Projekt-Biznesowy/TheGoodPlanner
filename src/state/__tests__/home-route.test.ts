import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { homeFor } from '@/state/home-route';

describe('homeFor', () => {
  test('a student without groups goes to the group choice', () => {
    expect(homeFor({ role: 'student', groups: null })).toBe('/wybor-grupy');
  });

  test('a student with groups goes to the plan', () => {
    expect(homeFor({ role: 'student', groups: INITIAL_CHOICE })).toBe('/plan');
  });

  test('a lecturer and an admin go to their own screens', () => {
    expect(homeFor({ role: 'prowadzacy', groups: null })).toBe('/prowadzacy');
    expect(homeFor({ role: 'admin', groups: null })).toBe('/admin');
  });
});
