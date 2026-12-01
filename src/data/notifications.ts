import type { AppNotification, NotificationKind } from '@/services/notifications-types';

export type NotificationTone = 'warning' | 'danger' | 'success' | 'info' | 'neutral';
export type NotificationCategory = 'changes' | 'messages' | 'proposals' | 'reminders';

/** Polish label, filter category and badge tone of each kind, as in the inbox prototype. */
export const NOTIFICATION_KINDS: Record<NotificationKind, { label: string; category: NotificationCategory; tone: NotificationTone }> = {
  change: { label: 'ZMIANA', category: 'changes', tone: 'warning' },
  cancellation: { label: 'ODWOŁANE', category: 'changes', tone: 'danger' },
  plan: { label: 'PLAN', category: 'changes', tone: 'success' },
  changeSaved: { label: 'ZMIANA ZAPISANA', category: 'changes', tone: 'success' },
  message: { label: 'KOMUNIKAT', category: 'messages', tone: 'neutral' },
  group: { label: 'GRUPA', category: 'messages', tone: 'info' },
  roomProposal: { label: 'PROPOZYCJA SALI', category: 'proposals', tone: 'warning' },
  reminder: { label: 'ZA 15 MIN', category: 'reminders', tone: 'success' },
};

export type NotificationFilterId = 'all' | 'unread' | 'changes' | 'messages' | 'proposals';

export interface NotificationFilter {
  id: NotificationFilterId;
  label: string;
}

export const STUDENT_FILTERS: NotificationFilter[] = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'unread', label: 'Nieprzeczytane' },
  { id: 'changes', label: 'Zmiany' },
  { id: 'messages', label: 'Komunikaty' },
];

/** Used by the lecturer variant of the inbox (SCRUM-70). */
export const LECTURER_FILTERS: NotificationFilter[] = [
  { id: 'all', label: 'Wszystkie' },
  { id: 'unread', label: 'Nieprzeczytane' },
  { id: 'proposals', label: 'Propozycje' },
  { id: 'changes', label: 'Zmiany' },
];

export const LECTURER_FOOTER_NOTE =
  'Propozycje sal od starostów wymagają Twojej decyzji. Zmiany zgłoszone przez Ciebie trafiają od razu do planu studentów; powiadomienia push wymagają internetu.';

export const LECTURER_PROPOSALS_BANNER_SUBTITLE =
  'Przejdź do zakładki Propozycje, aby przyjąć lub odrzucić.';

/** Formats the lecturer inbox banner title for pending room proposals, or returns null when zero. */
export function waitingProposalsBannerTitle(pendingCount: number): string | null {
  if (pendingCount <= 0) {
    return null;
  }
  if (pendingCount === 1) {
    return '1 propozycja sali czeka';
  }
  const mod10 = pendingCount % 10;
  const mod100 = pendingCount % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${pendingCount} propozycje sal czekają`;
  }
  return `${pendingCount} propozycji sal czeka`;
}

export function filterNotifications(items: AppNotification[], filter: NotificationFilterId): AppNotification[] {
  switch (filter) {
    case 'all':
      return items;
    case 'unread':
      return items.filter((item) => item.readAt === null);
    default:
      return items.filter((item) => NOTIFICATION_KINDS[item.kind].category === filter);
  }
}

export function countUnread(items: AppNotification[]): number {
  return items.filter((item) => item.readAt === null).length;
}

export function unreadLabel(count: number): string {
  return count > 0 ? `${count} nieprzeczytane` : 'Wszystko przeczytane';
}

/** Tab badge value: no badge at zero. */
export function badgeFor(count: number): number | undefined {
  return count > 0 ? count : undefined;
}

/** Marks one entry as read; an entry that is already read keeps its first read time. */
export function markOneRead(items: AppNotification[], id: string, at: Date): AppNotification[] {
  return items.map((item) => (item.id === id && item.readAt === null ? { ...item, readAt: at.toISOString() } : item));
}

export function markEveryRead(items: AppNotification[], at: Date): AppNotification[] {
  return items.map((item) => (item.readAt === null ? { ...item, readAt: at.toISOString() } : item));
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Time label of an entry in local time: "8:02" today, "wczoraj" yesterday, "20.10" earlier. */
export function formatNotificationTime(createdAt: string, now: Date): string {
  const date = new Date(createdAt);
  const today = startOfDay(now);
  const day = startOfDay(date);

  if (day === today) {
    return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  if (day === yesterday) {
    return 'wczoraj';
  }

  return `${date.getDate()}.${String(date.getMonth() + 1).padStart(2, '0')}`;
}
