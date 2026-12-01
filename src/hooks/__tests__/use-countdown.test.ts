import { describe, expect, test } from '@jest/globals';

import { countdownTargetFromSeconds, remainingCountdownSeconds } from '@/hooks/use-countdown';

describe('countdownTargetFromSeconds', () => {
  test('returns null for zero, negative, or non-finite durations', () => {
    expect(countdownTargetFromSeconds(0, 10_000)).toBeNull();
    expect(countdownTargetFromSeconds(-5, 10_000)).toBeNull();
    expect(countdownTargetFromSeconds(Number.NaN, 10_000)).toBeNull();
    expect(countdownTargetFromSeconds(Number.POSITIVE_INFINITY, 10_000)).toBeNull();
  });

  test('rounds fractional seconds up and adds them to the current timestamp', () => {
    expect(countdownTargetFromSeconds(60, 1_000)).toBe(61_000);
    expect(countdownTargetFromSeconds(12.2, 5_000)).toBe(18_000);
  });
});

describe('remainingCountdownSeconds', () => {
  test('returns zero when target is null or already reached', () => {
    expect(remainingCountdownSeconds(null, 5_000)).toBe(0);
    expect(remainingCountdownSeconds(5_000, 5_000)).toBe(0);
    expect(remainingCountdownSeconds(5_000, 8_500)).toBe(0);
  });

  test('rounds partial remaining seconds up until the deadline passes', () => {
    const target = countdownTargetFromSeconds(60, 1_000);
    expect(target).toBe(61_000);

    expect(remainingCountdownSeconds(target, 1_000)).toBe(60);
    expect(remainingCountdownSeconds(target, 1_001)).toBe(60);
    expect(remainingCountdownSeconds(target, 2_000)).toBe(59);
    expect(remainingCountdownSeconds(target, 60_001)).toBe(1);
    expect(remainingCountdownSeconds(target, 61_000)).toBe(0);
  });
});
