import type { NotificationPreferenceKey, Preferences } from '@/data/preferences';
import type { AuthUser } from '@/services/auth-types';

export interface NotificationOption {
  key: NotificationPreferenceKey;
  title: string;
  description: string;
}

/** What one role's settings screen shows (StudentKonto.dc.html with its "rola" tweak). */
export interface SettingsVariant {
  /** Link above the title, e.g. the admin's way back to the panel. */
  backLink?: { label: string; href: '/admin' };
  notificationOptions: NotificationOption[];
  /** Subtitle of the ".ics" export row; no export row when missing. */
  exportDescription?: string;
  planLink: { label: string; href: '/student/group' | '/lecturer' | '/admin' };
  canDeleteAccount: boolean;
  /** Note under the account card when the account cannot be deleted in the app. */
  accountNote?: string;
}

const REMINDERS: NotificationOption = {
  key: 'reminders',
  title: 'Przypomnienia o zajęciach',
  description: 'Z telefonu · działają też offline',
};

export const STUDENT_SETTINGS: SettingsVariant = {
  notificationOptions: [
    { key: 'planChanges', title: 'Zmiany w planie', description: 'Push, gdy prowadzący zmieni zajęcia · wymaga internetu' },
    { key: 'messages', title: 'Komunikaty', description: 'Od starosty i prowadzących Twoich grup' },
    REMINDERS,
  ],
  exportDescription: 'Do Kalendarza Google, Outlooka lub Apple',
  planLink: { label: 'Moje grupy i zmiana grupy', href: '/student/group' },
  canDeleteAccount: true,
};

/** Used by the lecturer settings screen (SCRUM-71). */
export const LECTURER_SETTINGS: SettingsVariant = {
  notificationOptions: [
    { key: 'roomProposals', title: 'Propozycje zmiany sali', description: 'Od starostów Twoich grup · wymaga internetu' },
    REMINDERS,
  ],
  exportDescription: 'Twoje zajęcia do Kalendarza Google, Outlooka lub Apple',
  planLink: { label: 'Moje zajęcia i linki do Teams', href: '/lecturer' },
  canDeleteAccount: false,
  accountNote: 'Konto prowadzącego potwierdza uczelnia. Usunięcie konta załatwia administrator.',
};

/** Used by the admin settings screen (SCRUM-77). */
export const ADMIN_SETTINGS: SettingsVariant = {
  backLink: { label: 'Panel administratora', href: '/admin' },
  notificationOptions: [
    { key: 'importResult', title: 'Wynik importu planu', description: 'Gdy parser sprawdzi wgrany plik XLSX' },
  ],
  planLink: { label: 'Plan semestru i starości grup', href: '/admin' },
  canDeleteAccount: false,
  accountNote: 'Konto administratora zakłada uczelnia. Usunięcie konta załatwia dział IT.',
};

const TITLES = new Set(['dr', 'hab.', 'inż.', 'mgr', 'prof.', 'lic.']);

/** Initials for the profile circle, skipping academic titles ("dr Anna Nowak" → "AN"). */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !TITLES.has(word.toLowerCase()));
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => word.charAt(0).toUpperCase()).join('');
}

const ROLE_LABELS: Record<AuthUser['role'], string> = {
  student: 'Student',
  starosta: 'Starosta',
  lecturer: 'Prowadzący',
  admin: 'Administrator',
};

function lecturerRoleLabel(name?: string): string {
  if (!name) {
    return ROLE_LABELS.lecturer;
  }
  const firstWord = name
    .split(/\s+/)
    .find((word) => word && !TITLES.has(word.toLowerCase()));
  if (firstWord && firstWord.toLowerCase().endsWith('a')) {
    return 'Prowadząca';
  }
  return ROLE_LABELS.lecturer;
}

/** Profile line under the name, e.g. "Student · Informatyka, I st., rok 2 · GL1, L3". */
export function profileDescription(
  user: Pick<AuthUser, 'role' | 'field' | 'groups'> & { name?: string },
): string {
  const roleLabel = user.role === 'lecturer' ? lecturerRoleLabel(user.name) : ROLE_LABELS[user.role];
  const parts = [roleLabel];
  if (user.field) {
    parts.push(user.field);
  }
  if (user.groups) {
    parts.push(`${user.groups.deanGroup}, ${user.groups.lab}`);
  }
  return parts.join(' · ');
}

/** The "Przypomnij przed zajęciami" picker shows only while reminders exist for the role and are on. */
export function showsReminderLead(variant: SettingsVariant, preferences: Preferences): boolean {
  return variant.notificationOptions.some((option) => option.key === 'reminders') && preferences.notifications.reminders;
}
