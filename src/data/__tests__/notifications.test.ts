import { describe, expect, test } from '@jest/globals';

import {
  badgeFor,
  countUnread,
  filterNotifications,
  formatNotificationTime,
  LECTURER_FILTERS,
  LECTURER_FOOTER_NOTE,
  markEveryRead,
  markOneRead,
  NOTIFICATION_KINDS,
  STUDENT_FILTERS,
  unreadLabel,
  waitingProposalsBannerTitle,
} from '@/data/notifications';
import type { AppNotification, NotificationKind } from '@/services/notifications-types';

const at = (year: number, month: number, day: number, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute);

const READ_AT = at(2026, 11, 1).toISOString();

function n(id: string, kind: NotificationKind, readAt: string | null, createdAt = at(2026, 11, 9, 8, 2)): AppNotification {
  return { id, kind, title: `Tytuł ${id}`, body: 'Treść', source: 'TheGoodPlanner', createdAt: createdAt.toISOString(), readAt };
}

const inbox: AppNotification[] = [
  n('change', 'change', null),
  n('cancellation', 'cancellation', null),
  n('reminder', 'reminder', null),
  n('message', 'message', READ_AT),
  n('group', 'group', READ_AT),
  n('plan', 'plan', READ_AT),
  n('saved', 'changeSaved', READ_AT),
  n('proposal', 'roomProposal', READ_AT),
];

const ids = (items: AppNotification[]) => items.map((item) => item.id);

describe('filterNotifications', () => {
  test('the changes filter shows change, cancellation, plan and saved-change entries only', () => {
    expect(ids(filterNotifications(inbox, 'changes'))).toEqual(['change', 'cancellation', 'plan', 'saved']);
  });

  test('the messages filter shows message and group entries only', () => {
    expect(ids(filterNotifications(inbox, 'messages'))).toEqual(['message', 'group']);
  });

  test('the proposals filter shows room proposals only', () => {
    expect(ids(filterNotifications(inbox, 'proposals'))).toEqual(['proposal']);
  });

  test('the unread filter shows entries without a read time', () => {
    expect(ids(filterNotifications(inbox, 'unread'))).toEqual(['change', 'cancellation', 'reminder']);
  });

  test('the all filter shows every entry', () => {
    expect(filterNotifications(inbox, 'all')).toHaveLength(inbox.length);
  });
});

describe('filter sets', () => {
  test('the student filters match the prototype order and labels', () => {
    expect(STUDENT_FILTERS).toEqual([
      { id: 'all', label: 'Wszystkie' },
      { id: 'unread', label: 'Nieprzeczytane' },
      { id: 'changes', label: 'Zmiany' },
      { id: 'messages', label: 'Komunikaty' },
    ]);
  });

  test('the lecturer filters match the prototype order and labels', () => {
    expect(LECTURER_FILTERS).toEqual([
      { id: 'all', label: 'Wszystkie' },
      { id: 'unread', label: 'Nieprzeczytane' },
      { id: 'proposals', label: 'Propozycje' },
      { id: 'changes', label: 'Zmiany' },
    ]);
  });
});

describe('unread count, label and badge', () => {
  test('counts entries without a read time', () => {
    expect(countUnread(inbox)).toBe(3);
  });

  test('the label shows the count or that everything is read', () => {
    expect(unreadLabel(3)).toBe('3 nieprzeczytane');
    expect(unreadLabel(0)).toBe('Wszystko przeczytane');
  });

  test('the tab badge disappears at zero', () => {
    expect(badgeFor(0)).toBeUndefined();
    expect(badgeFor(2)).toBe(2);
  });
});

describe('marking as read', () => {
  const now = at(2026, 11, 27, 13, 0);

  test('marking one entry sets its read time and leaves the others', () => {
    const result = markOneRead(inbox, 'change', now);
    expect(result.find((item) => item.id === 'change')?.readAt).toBe(now.toISOString());
    expect(result.find((item) => item.id === 'cancellation')?.readAt).toBeNull();
    expect(countUnread(result)).toBe(2);
  });

  test('marking an entry that is already read keeps its first read time', () => {
    const result = markOneRead(inbox, 'message', now);
    expect(result.find((item) => item.id === 'message')?.readAt).toBe(READ_AT);
    expect(countUnread(result)).toBe(3);
  });

  test('an entry marked as read leaves the unread filter at once', () => {
    const result = markOneRead(inbox, 'change', now);
    expect(ids(filterNotifications(result, 'unread'))).toEqual(['cancellation', 'reminder']);
  });

  test('marking every entry leaves no unread ones and keeps earlier read times', () => {
    const result = markEveryRead(inbox, now);
    expect(countUnread(result)).toBe(0);
    expect(result.find((item) => item.id === 'message')?.readAt).toBe(READ_AT);
    expect(result.find((item) => item.id === 'change')?.readAt).toBe(now.toISOString());
  });

  test('marking does not change the original list', () => {
    markEveryRead(inbox, now);
    expect(countUnread(inbox)).toBe(3);
  });
});

describe('formatNotificationTime', () => {
  const iso = (date: Date) => date.toISOString();

  test('an entry from today shows the hour without a leading zero', () => {
    expect(formatNotificationTime(iso(at(2026, 11, 27, 8, 2)), at(2026, 11, 27, 10, 0))).toBe('8:02');
  });

  test('an entry from just after midnight today shows the hour', () => {
    expect(formatNotificationTime(iso(at(2026, 11, 27, 0, 5)), at(2026, 11, 27, 10, 0))).toBe('0:05');
  });

  test('an entry from late yesterday seen just after midnight is from yesterday', () => {
    expect(formatNotificationTime(iso(at(2026, 11, 26, 23, 30)), at(2026, 11, 27, 0, 10))).toBe('wczoraj');
  });

  test('an entry from the last day of the year seen on new year is from yesterday', () => {
    expect(formatNotificationTime(iso(at(2025, 12, 31, 14, 0)), at(2026, 1, 1, 9, 0))).toBe('wczoraj');
  });

  test('older entries show the day and a two-digit month', () => {
    expect(formatNotificationTime(iso(at(2026, 10, 20, 9, 0)), at(2026, 11, 27, 10, 0))).toBe('20.10');
    expect(formatNotificationTime(iso(at(2026, 10, 1, 9, 0)), at(2026, 11, 27, 10, 0))).toBe('1.10');
  });
});

describe('NOTIFICATION_KINDS', () => {
  test('every kind has the label from the prototype', () => {
    expect(Object.fromEntries(Object.entries(NOTIFICATION_KINDS).map(([kind, meta]) => [kind, meta.label]))).toEqual({
      change: 'ZMIANA',
      cancellation: 'ODWOŁANE',
      plan: 'PLAN',
      changeSaved: 'ZMIANA ZAPISANA',
      message: 'KOMUNIKAT',
      group: 'GRUPA',
      roomProposal: 'PROPOZYCJA SALI',
      reminder: 'ZA 15 MIN',
    });
  });
});

describe('lecturer inbox helpers', () => {
  test('waitingProposalsBannerTitle hides at zero and uses Polish plural forms', () => {
    expect(waitingProposalsBannerTitle(0)).toBeNull();
    expect(waitingProposalsBannerTitle(-1)).toBeNull();
    expect(waitingProposalsBannerTitle(1)).toBe('1 propozycja sali czeka');
    expect(waitingProposalsBannerTitle(2)).toBe('2 propozycje sal czekają');
    expect(waitingProposalsBannerTitle(4)).toBe('4 propozycje sal czekają');
    expect(waitingProposalsBannerTitle(5)).toBe('5 propozycji sal czeka');
    expect(waitingProposalsBannerTitle(11)).toBe('11 propozycji sal czeka');
    expect(waitingProposalsBannerTitle(12)).toBe('12 propozycji sal czeka');
    expect(waitingProposalsBannerTitle(14)).toBe('14 propozycji sal czeka');
    expect(waitingProposalsBannerTitle(22)).toBe('22 propozycje sal czekają');
  });

  test('LECTURER_FOOTER_NOTE explains proposal decisions and push connectivity', () => {
    expect(LECTURER_FOOTER_NOTE).toContain('Propozycje sal');
    expect(LECTURER_FOOTER_NOTE).toContain('internetu');
  });
});
