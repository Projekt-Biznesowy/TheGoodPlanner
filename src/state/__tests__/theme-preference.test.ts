import { describe, expect, test } from '@jest/globals';

import { resolveColorScheme } from '@/state/theme-preference';

describe('resolveColorScheme', () => {
  test('explicit light preference always resolves to light', () => {
    expect(resolveColorScheme('light', 'dark')).toBe('light');
    expect(resolveColorScheme('light', 'light')).toBe('light');
    expect(resolveColorScheme('light', null)).toBe('light');
    expect(resolveColorScheme('light', undefined)).toBe('light');
  });

  test('explicit dark preference always resolves to dark', () => {
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
    expect(resolveColorScheme('dark', 'dark')).toBe('dark');
    expect(resolveColorScheme('dark', null)).toBe('dark');
    expect(resolveColorScheme('dark', undefined)).toBe('dark');
  });

  test('system preference follows the OS scheme and falls back to light', () => {
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', null)).toBe('light');
    expect(resolveColorScheme('system', undefined)).toBe('light');
  });
});
