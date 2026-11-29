/**
 * Single notifications client entry point used by the inbox state.
 * Swap the mock export here when the backend provides the notifications endpoints.
 */
export { notificationsService } from '@/services/notifications-mock';
export type {
  AppNotification,
  NotificationKind,
  NotificationsListResult,
  NotificationsService,
  NotificationsUser,
} from '@/services/notifications-types';
