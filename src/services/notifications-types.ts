import type { GroupChoice } from '@/data/groups';
import type { AuthUser } from '@/services/auth-types';

/**
 * Contract of the notifications service behind the inbox (SCRUM-64).
 * The mock in `notifications-mock.ts` implements it now; the backend replaces the mock behind `notifications.ts`.
 * Field names follow the MVP data model (SCRUM-47) and may be aligned once its draft exists.
 */

export type NotificationKind =
  | 'change'
  | 'cancellation'
  | 'reminder'
  | 'message'
  | 'group'
  | 'plan'
  | 'roomProposal'
  | 'changeSaved';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Who or what sent it, e.g. "dr Anna Nowak · push". */
  source: string;
  /** ISO date-time. */
  createdAt: string;
  /** ISO date-time, null while unread. */
  readAt: string | null;
}

export type NotificationsUser = Pick<AuthUser, 'id' | 'role'> & {
  groups?: GroupChoice | null;
};

export type NotificationsListResult =
  | { ok: true; items: AppNotification[] }
  | { ok: false; error: 'unavailable' };

export interface NotificationsService {
  list(user: NotificationsUser): Promise<NotificationsListResult>;
  markRead(user: NotificationsUser, id: string): Promise<void>;
  markAllRead(user: NotificationsUser): Promise<void>;
}
