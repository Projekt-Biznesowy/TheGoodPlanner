import { describe, expect, test } from '@jest/globals';

import { INITIAL_CHOICE } from '@/data/groups';
import { homeFor, redirectTargetFor, routeAccessFor } from '@/state/home-route';

describe('homeFor', () => {
  test('a student or starosta without groups goes to the group choice', () => {
    expect(homeFor({ role: 'student', groups: null })).toBe('/group-choice');
    expect(homeFor({ role: 'starosta', groups: null })).toBe('/group-choice');
  });

  test('a student and starosta with groups go to the student plan', () => {
    expect(homeFor({ role: 'student', groups: INITIAL_CHOICE })).toBe('/student/plan');
    expect(homeFor({ role: 'starosta', groups: INITIAL_CHOICE })).toBe('/student/plan');
  });

  test('a lecturer and an admin go to their own screens', () => {
    expect(homeFor({ role: 'lecturer', groups: null })).toBe('/lecturer');
    expect(homeFor({ role: 'admin', groups: null })).toBe('/admin');
  });
});

describe('routeAccessFor and redirectTargetFor', () => {
  test('signed-out users only access auth screens and redirect to login', () => {
    expect(routeAccessFor(null)).toEqual({
      auth: true,
      groupChoice: false,
      student: false,
      starosta: false,
      lecturer: false,
      admin: false,
    });
    expect(redirectTargetFor(null)).toBe('/');
  });

  test('a student without groups only accesses group choice', () => {
    const user = { role: 'student' as const, groups: null };
    expect(routeAccessFor(user)).toEqual({
      auth: false,
      groupChoice: true,
      student: false,
      starosta: false,
      lecturer: false,
      admin: false,
    });
    expect(redirectTargetFor(user)).toBe('/group-choice');
  });

  test('a signed-in student only accesses student routes and is blocked from starosta, lecturer, and admin', () => {
    const user = { role: 'student' as const, groups: INITIAL_CHOICE };
    expect(routeAccessFor(user)).toEqual({
      auth: false,
      groupChoice: false,
      student: true,
      starosta: false,
      lecturer: false,
      admin: false,
    });
    expect(redirectTargetFor(user)).toBe('/student/plan');
  });

  test('a signed-in starosta with groups accesses student and starosta routes, not lecturer or admin', () => {
    const user = { role: 'starosta' as const, groups: INITIAL_CHOICE };
    expect(routeAccessFor(user)).toEqual({
      auth: false,
      groupChoice: false,
      student: true,
      starosta: true,
      lecturer: false,
      admin: false,
    });
    expect(redirectTargetFor(user)).toBe('/student/plan');
  });

  test('a lecturer only accesses lecturer routes', () => {
    const user = { role: 'lecturer' as const, groups: null };
    expect(routeAccessFor(user)).toEqual({
      auth: false,
      groupChoice: false,
      student: false,
      starosta: false,
      lecturer: true,
      admin: false,
    });
    expect(redirectTargetFor(user)).toBe('/lecturer');
  });

  test('an admin only accesses admin routes', () => {
    const user = { role: 'admin' as const, groups: null };
    expect(routeAccessFor(user)).toEqual({
      auth: false,
      groupChoice: false,
      student: false,
      starosta: false,
      lecturer: false,
      admin: true,
    });
    expect(redirectTargetFor(user)).toBe('/admin');
  });
});
