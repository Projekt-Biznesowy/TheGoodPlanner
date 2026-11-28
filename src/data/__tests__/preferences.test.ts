import { describe, expect, test } from '@jest/globals';

import {
  DEFAULT_PREFERENCES,
  parsePreferences,
  parseThemePreference,
  REMINDER_LEAD_OPTIONS,
  serializePreferences,
} from '@/data/preferences';

describe('parsePreferences', () => {
  test('nothing saved gives the defaults with every notification on and 15 minutes', () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(Object.values(DEFAULT_PREFERENCES.notifications).every(Boolean)).toBe(true);
    expect(DEFAULT_PREFERENCES.reminderLeadMinutes).toBe(15);
  });

  test('text that is not JSON gives the defaults', () => {
    expect(parsePreferences('nie-json')).toEqual(DEFAULT_PREFERENCES);
  });

  test('a partial save keeps its value and fills the rest with defaults', () => {
    const result = parsePreferences('{"notifications":{"messages":false}}');
    expect(result.notifications.messages).toBe(false);
    expect(result.notifications.planChanges).toBe(true);
    expect(result.notifications.reminders).toBe(true);
    expect(result.reminderLeadMinutes).toBe(15);
  });

  test('a lead time outside 10, 15 and 30 minutes falls back to 15', () => {
    expect(parsePreferences('{"reminderLeadMinutes":20}').reminderLeadMinutes).toBe(15);
  });

  test('a switch saved as something other than true or false falls back to on', () => {
    expect(parsePreferences('{"notifications":{"reminders":"no"}}').notifications.reminders).toBe(true);
  });

  test('saved preferences read back unchanged', () => {
    const custom = {
      notifications: { ...DEFAULT_PREFERENCES.notifications, messages: false, reminders: false },
      reminderLeadMinutes: 30 as const,
    };
    expect(parsePreferences(serializePreferences(custom))).toEqual(custom);
  });
});

describe('parseThemePreference', () => {
  test('a saved scheme is kept and anything else means system', () => {
    expect(parseThemePreference('dark')).toBe('dark');
    expect(parseThemePreference('light')).toBe('light');
    expect(parseThemePreference('blue')).toBe('system');
    expect(parseThemePreference(null)).toBe('system');
  });
});

describe('REMINDER_LEAD_OPTIONS', () => {
  test('offers 10, 15 and 30 minutes as in the prototype', () => {
    expect(REMINDER_LEAD_OPTIONS).toEqual([
      { value: 10, label: '10 min' },
      { value: 15, label: '15 min' },
      { value: 30, label: '30 min' },
    ]);
  });
});
