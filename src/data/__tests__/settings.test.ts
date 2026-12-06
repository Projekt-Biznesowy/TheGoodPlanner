import { describe, expect, test } from '@jest/globals';

import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import { DEFAULT_PREFERENCES } from '@/data/preferences';
import {
  ADMIN_SETTINGS,
  initialsOf,
  LECTURER_SETTINGS,
  profileDescription,
  showsReminderLead,
  STUDENT_SETTINGS,
} from '@/data/settings';

const groups = { field: 'Informatyka, I st., rok 2', deanGroup: 'GL1', lab: 'L3', exercise: 'C2' };

describe('initialsOf', () => {
  test('takes the first letters of the first and last name', () => {
    expect(initialsOf('Kasia Wiśniewska')).toBe('KW');
    expect(initialsOf('Barbara Kowal')).toBe('BK');
  });

  test('skips academic titles', () => {
    expect(initialsOf('dr Anna Nowak')).toBe('AN');
    expect(initialsOf('dr hab. Marek Wójcik')).toBe('MW');
  });

  test('a single name gives one letter', () => {
    expect(initialsOf('Ola')).toBe('O');
  });
});

describe('profileDescription', () => {
  test('a student shows the role, field and groups', () => {
    expect(profileDescription({ role: 'student', field: 'Informatyka, I st., rok 2', groups })).toBe(
      'Student · Informatyka, I st., rok 2 · GL1, L3',
    );
  });

  test('a starosta is described as starosta', () => {
    expect(profileDescription({ role: 'starosta', field: 'Informatyka, I st., rok 2', groups })).toMatch(/^Starosta · /);
  });

  test('a student with groups from the plan shows the picked codes', () => {
    const planGroups = {
      ...groups,
      field: 'Informatyka, I st. sem. 1',
      deanGroup: 'GL3',
      lab: 'GL3',
      plan: {
        cohortId: 'inf:i-st-sem-1',
        groups: [
          { code: 'GL3', kind: 'lab' as const, label: 'GL3' },
          { code: 'C2', kind: 'exercise' as const, label: 'C2 (GL3+GL4)' },
        ],
      },
    };
    expect(profileDescription({ role: 'student', field: 'Informatyka, I st. sem. 1', groups: planGroups })).toBe(
      'Student · Informatyka, I st. sem. 1 · GL3, C2',
    );
  });

  test('a student without groups shows the role and field only', () => {
    expect(profileDescription({ role: 'student', field: 'Informatyka, I st., rok 2', groups: null })).toBe(
      'Student · Informatyka, I st., rok 2',
    );
  });

  test('the demo admin is described as in the admin settings', () => {
    const admin = MOCK_ACCOUNTS.find((account) => account.role === 'admin')!;
    expect(profileDescription(admin)).toBe('Administrator · Informatyka');
  });

  test('lecturer and admin show their role', () => {
    expect(profileDescription({ role: 'lecturer', field: null, groups: null })).toBe('Prowadzący');
    expect(
      profileDescription({
        role: 'lecturer',
        field: 'Katedra Informatyki · 3 grupy',
        groups: null,
      }),
    ).toBe('Prowadzący · Katedra Informatyki · 3 grupy');
    expect(
      profileDescription({
        role: 'lecturer',
        field: 'Katedra Informatyki · 2 grupy',
        groups: null,
      }),
    ).toBe('Prowadzący · Katedra Informatyki · 2 grupy');
    expect(profileDescription({ role: 'admin', field: null, groups: null })).toBe('Administrator');
  });
});

describe('showsReminderLead', () => {
  test('the lead time shows for a student with reminders on and hides when they are off', () => {
    expect(showsReminderLead(STUDENT_SETTINGS, DEFAULT_PREFERENCES)).toBe(true);
    const off = { ...DEFAULT_PREFERENCES, notifications: { ...DEFAULT_PREFERENCES.notifications, reminders: false } };
    expect(showsReminderLead(STUDENT_SETTINGS, off)).toBe(false);
  });

  test('the admin has no reminders, so no lead time', () => {
    expect(showsReminderLead(ADMIN_SETTINGS, DEFAULT_PREFERENCES)).toBe(false);
  });

  test('the lecturer shows the reminder lead time while reminders are on and hides it when off', () => {
    expect(showsReminderLead(LECTURER_SETTINGS, DEFAULT_PREFERENCES)).toBe(true);
    const off = { ...DEFAULT_PREFERENCES, notifications: { ...DEFAULT_PREFERENCES.notifications, reminders: false } };
    expect(showsReminderLead(LECTURER_SETTINGS, off)).toBe(false);
  });
});

describe('role variants', () => {
  test('the student has three switches, export, the group link and account deletion', () => {
    expect(STUDENT_SETTINGS.notificationOptions.map((o) => o.key)).toEqual(['planChanges', 'messages', 'reminders']);
    expect(STUDENT_SETTINGS.notificationOptions[0]).toEqual({
      key: 'planChanges',
      title: 'Zmiany w planie',
      description: 'Push, gdy prowadzący zmieni zajęcia · wymaga internetu',
    });
    expect(STUDENT_SETTINGS.exportDescription).toBe('Do Kalendarza Google, Outlooka lub Apple');
    expect(STUDENT_SETTINGS.planLink).toEqual({ label: 'Moje grupy i zmiana grupy', href: '/student/group' });
    expect(STUDENT_SETTINGS.canDeleteAccount).toBe(true);
    expect(STUDENT_SETTINGS.accountNote).toBeUndefined();
    expect(STUDENT_SETTINGS.backLink).toBeUndefined();
  });

  test('the lecturer has proposals and reminders, the Teams link and no account deletion', () => {
    expect(LECTURER_SETTINGS.notificationOptions.map((o) => o.key)).toEqual(['roomProposals', 'reminders']);
    expect(LECTURER_SETTINGS.exportDescription).toBe('Twoje zajęcia do Kalendarza Google, Outlooka lub Apple');
    expect(LECTURER_SETTINGS.planLink).toEqual({ label: 'Moje zajęcia i linki do Teams', href: '/lecturer' });
    expect(LECTURER_SETTINGS.canDeleteAccount).toBe(false);
    expect(LECTURER_SETTINGS.accountNote).toBe('Konto prowadzącego potwierdza uczelnia. Usunięcie konta załatwia administrator.');
  });

  test('the admin has the import result switch, no export and a link back to the panel', () => {
    expect(ADMIN_SETTINGS.notificationOptions.map((o) => o.key)).toEqual(['importResult']);
    expect(ADMIN_SETTINGS.exportDescription).toBeUndefined();
    expect(ADMIN_SETTINGS.planLink).toEqual({ label: 'Plan semestru i starości grup', href: '/admin' });
    expect(ADMIN_SETTINGS.backLink).toEqual({ label: 'Panel administratora', href: '/admin' });
    expect(ADMIN_SETTINGS.canDeleteAccount).toBe(false);
    expect(ADMIN_SETTINGS.accountNote).toBe('Konto administratora zakłada uczelnia. Usunięcie konta załatwia dział IT.');
  });
});
