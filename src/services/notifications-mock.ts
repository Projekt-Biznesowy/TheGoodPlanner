import { INITIAL_CHOICE } from '@/data/groups';
import { MOCK_ACCOUNTS } from '@/data/mock-accounts';
import { buildMockNotifications } from '@/data/mock-notifications';
import { markEveryRead, markOneRead } from '@/data/notifications';
import type { AppNotification, NotificationsService, NotificationsUser } from '@/services/notifications-types';

interface NotificationsMockOptions {
  /** Simulated network delay, so the inbox can show its loading state. */
  delayMs?: number;
  now?: () => Date;
}

interface DeliveredEntry {
  item: AppNotification;
  groupCodes: string[];
}

export type MockNotificationsService = NotificationsService & {
  deliver: (item: AppNotification, groupCodes: string[]) => void;
};

function groupCodesForUser(user: NotificationsUser): string[] {
  if (user.role !== 'student' && user.role !== 'starosta') {
    return [];
  }
  const choice = user.groups ?? MOCK_ACCOUNTS.find((account) => account.id === user.id)?.groups ?? INITIAL_CHOICE;
  return [choice.deanGroup, choice.lab, choice.exercise];
}

function sortNewestFirst(items: AppNotification[]): AppNotification[] {
  return [...items].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** In-memory notifications service. Each user keeps their own read state until the app restarts. */
export function createNotificationsMock({
  delayMs = 300,
  now = () => new Date(),
}: NotificationsMockOptions = {}): MockNotificationsService {
  const inboxes = new Map<string, AppNotification[]>();
  const delivered: DeliveredEntry[] = [];

  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());

  const inboxOf = (user: NotificationsUser): AppNotification[] => {
    const base = inboxes.get(user.id) ?? buildMockNotifications(user.role, now());
    const userCodes = groupCodesForUser(user);

    if (userCodes.length === 0) {
      inboxes.set(user.id, base);
      return base;
    }

    const existingIds = new Set(base.map((item) => item.id));
    const extras = delivered
      .filter(
        (entry) =>
          !existingIds.has(entry.item.id) &&
          entry.groupCodes.some((code) => userCodes.includes(code)),
      )
      .map((entry) => ({ ...entry.item }));

    const merged = extras.length > 0 ? sortNewestFirst([...extras, ...base]) : base;
    inboxes.set(user.id, merged);
    return merged;
  };

  return {
    async list(user) {
      await wait();
      return { ok: true, items: inboxOf(user).map((item) => ({ ...item })) };
    },

    async markRead(user, id) {
      await wait();
      inboxes.set(user.id, markOneRead(inboxOf(user), id, now()));
    },

    async markAllRead(user) {
      await wait();
      inboxes.set(user.id, markEveryRead(inboxOf(user), now()));
    },

    deliver(item, groupCodes) {
      delivered.push({ item: { ...item }, groupCodes: [...groupCodes] });
    },
  };
}

export const notificationsService = createNotificationsMock();

/** Pushes a mock notification (e.g. a sent group message) into matching users' inboxes. */
export function deliverMockNotification(item: AppNotification, groupCodes: string[]): void {
  notificationsService.deliver(item, groupCodes);
}
