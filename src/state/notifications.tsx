import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';

import { countUnread, markEveryRead, markOneRead } from '@/data/notifications';
import { type AppNotification, notificationsService } from '@/services/notifications';
import { useSession } from '@/state/session';

export type NotificationsStatus = 'loading' | 'ready' | 'error';

interface NotificationsValue {
  items: AppNotification[];
  unreadCount: number;
  status: NotificationsStatus;
  markRead: (id: string) => void;
  markAllRead: () => void;
  reload: () => void;
}

/** The inbox loaded for one user; a result for any other user is never shown. */
interface LoadedInbox {
  userId: string;
  items: AppNotification[];
  failed: boolean;
}

const NotificationsContext = createContext<NotificationsValue | null>(null);

/** Inbox of the signed-in user, shared by the inbox screens and the tab and bell badges. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const userId = user?.id ?? null;
  const role = user?.role ?? null;
  const userGroups = user?.groups ?? null;
  const [loaded, setLoaded] = useState<LoadedInbox | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId || !role) {
      return;
    }
    let active = true;
    notificationsService
      .list({ id: userId, role, groups: userGroups })
      .then((result) => {
        if (active) {
          setLoaded(result.ok ? { userId, items: result.items, failed: false } : { userId, items: [], failed: true });
        }
      })
      .catch(() => {
        if (active) {
          setLoaded({ userId, items: [], failed: true });
        }
      });
    return () => {
      active = false;
    };
  }, [userId, role, userGroups, attempt]);

  const current = loaded && userId && loaded.userId === userId ? loaded : null;
  const items = useMemo(() => current?.items ?? [], [current]);
  const status: NotificationsStatus = !userId ? 'ready' : !current ? 'loading' : current.failed ? 'error' : 'ready';

  const value = useMemo<NotificationsValue>(() => {
    const updateItems = (change: (list: AppNotification[]) => AppNotification[]) =>
      setLoaded((prev) => (prev && prev.userId === userId ? { ...prev, items: change(prev.items) } : prev));

    return {
      items,
      unreadCount: countUnread(items),
      status,
      markRead: (id) => {
        if (!userId || !role) {
          return;
        }
        updateItems((list) => markOneRead(list, id, new Date()));
        void notificationsService.markRead({ id: userId, role }, id).catch(() => {});
      },
      markAllRead: () => {
        if (!userId || !role) {
          return;
        }
        updateItems((list) => markEveryRead(list, new Date()));
        void notificationsService.markAllRead({ id: userId, role }).catch(() => {});
      },
      reload: () => {
        setLoaded(null);
        setAttempt((n) => n + 1);
      },
    };
  }, [items, status, userId, role]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) {
    throw new Error('useNotifications must be used inside NotificationsProvider');
  }
  return value;
}
