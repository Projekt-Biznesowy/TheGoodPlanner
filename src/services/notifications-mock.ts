import { buildMockNotifications } from '@/data/mock-notifications';
import { markEveryRead, markOneRead } from '@/data/notifications';
import type { AppNotification, NotificationsService, NotificationsUser } from '@/services/notifications-types';

interface NotificationsMockOptions {
  /** Simulated network delay, so the inbox can show its loading state. */
  delayMs?: number;
  now?: () => Date;
}

/** In-memory notifications service. Each user keeps their own read state until the app restarts. */
export function createNotificationsMock({ delayMs = 300, now = () => new Date() }: NotificationsMockOptions = {}): NotificationsService {
  const inboxes = new Map<string, AppNotification[]>();

  const wait = () => (delayMs > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delayMs)) : Promise.resolve());
  const inboxOf = (user: NotificationsUser): AppNotification[] => {
    const existing = inboxes.get(user.id);
    if (existing) {
      return existing;
    }
    const created = buildMockNotifications(user.role, now());
    inboxes.set(user.id, created);
    return created;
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
  };
}

export const notificationsService = createNotificationsMock();
