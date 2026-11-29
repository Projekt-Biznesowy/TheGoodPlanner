import type { ThemePreference } from '@/state/theme-preference';

export type NotificationPreferenceKey = 'planChanges' | 'messages' | 'reminders' | 'roomProposals' | 'importResult';
export type ReminderLeadMinutes = 10 | 15 | 30;

export interface Preferences {
  notifications: Record<NotificationPreferenceKey, boolean>;
  reminderLeadMinutes: ReminderLeadMinutes;
}

export const DEFAULT_PREFERENCES: Preferences = {
  notifications: { planChanges: true, messages: true, reminders: true, roomProposals: true, importResult: true },
  reminderLeadMinutes: 15,
};

export const REMINDER_LEAD_OPTIONS: readonly { value: ReminderLeadMinutes; label: string }[] = [
  { value: 10, label: '10 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
];

export const PREFERENCES_STORAGE_KEY = 'thegoodplanner.preferences.v1';
export const THEME_STORAGE_KEY = 'thegoodplanner.theme.v1';

const NOTIFICATION_KEYS = Object.keys(DEFAULT_PREFERENCES.notifications) as NotificationPreferenceKey[];
const LEAD_VALUES = REMINDER_LEAD_OPTIONS.map((option) => option.value);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Reads saved preferences; anything missing, unknown or broken falls back to the defaults. */
export function parsePreferences(raw: string | null): Preferences {
  if (!raw) {
    return DEFAULT_PREFERENCES;
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return DEFAULT_PREFERENCES;
  }
  if (!isRecord(data)) {
    return DEFAULT_PREFERENCES;
  }

  const saved = isRecord(data.notifications) ? data.notifications : {};
  const notifications = Object.fromEntries(
    NOTIFICATION_KEYS.map((key) => [key, typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_PREFERENCES.notifications[key]]),
  ) as Record<NotificationPreferenceKey, boolean>;
  const lead = LEAD_VALUES.find((value) => value === data.reminderLeadMinutes) ?? DEFAULT_PREFERENCES.reminderLeadMinutes;

  return { notifications, reminderLeadMinutes: lead };
}

export function serializePreferences(preferences: Preferences): string {
  return JSON.stringify(preferences);
}

/** Reads the saved appearance choice; anything else means "Systemowy". */
export function parseThemePreference(raw: string | null): ThemePreference {
  return raw === 'light' || raw === 'dark' ? raw : 'system';
}
