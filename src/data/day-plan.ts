import type { ScheduleClassItem, ScheduleDay } from '@/data/mock-schedule';
import type { SemesterCalendar } from '@/data/mock-semester';
import { dayOffLabel } from '@/data/semester';
import type { AppNotification } from '@/services/notifications-types';
import type { PlanError } from '@/services/plan-types';

/** Rules of the student's day plan (StudentPlan.dc.html, SCRUM-60). */

export type DayContent =
  | { kind: 'day-off'; label: string }
  | { kind: 'classes'; items: ScheduleClassItem[] }
  | { kind: 'empty'; title: string; description: string };

/** What the day view shows: a day off wins over classes; then the tab filter and the hidden classes. */
export function dayContent(input: {
  day: ScheduleDay;
  tab: 'main' | 'labs';
  hiddenIds: readonly string[];
  calendar: SemesterCalendar;
}): DayContent {
  const { day, tab, hiddenIds, calendar } = input;
  const holiday = day.date ? dayOffLabel(calendar, day.date) : null;
  if (holiday) {
    return { kind: 'day-off', label: holiday };
  }
  const inTab = tab === 'labs' ? day.classes.filter((item) => item.kind === 'lab') : day.classes;
  const items = inTab.filter((item) => !hiddenIds.includes(item.id));
  if (items.length > 0) {
    return { kind: 'classes', items };
  }
  if (inTab.length > 0) {
    return {
      kind: 'empty',
      title: 'Wszystkie zajęcia tego dnia ukryte',
      description: 'Ukryte zajęcia przywrócisz przyciskiem „Przywróć”.',
    };
  }
  if (tab === 'labs') {
    return {
      kind: 'empty',
      title: 'Brak laboratoriów tego dnia',
      description: 'Zakładka „Tylko laby” pokazuje zajęcia typu LAB z Twojego planu.',
    };
  }
  return { kind: 'empty', title: 'Brak zajęć tego dnia', description: '' };
}

/** "Ukryte u Ciebie: 3 zajęcia" / "5 zajęć". */
export function hiddenCountLabel(n: number): string {
  const lastTwo = n % 100;
  const last = n % 10;
  const few = last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14);
  return `Ukryte u Ciebie: ${n} ${n === 1 || few ? 'zajęcia' : 'zajęć'}`;
}

export type PlanSyncStatus = 'loading' | 'ok' | 'failed';
export type PlanViewState = 'ready' | 'loading' | 'no-network' | 'offline' | 'error';

/**
 * The sync status the screen goes by. A failure recorded while offline is no server error:
 * once the network is back the refresh is already running, so it reads as loading until it answers.
 */
export function shownSync(state: { sync: PlanSyncStatus; fromOffline: boolean }, isOffline: boolean): PlanSyncStatus {
  return state.fromOffline && !isOffline ? 'loading' : state.sync;
}

/** Which plan state the screen shows (Figma "Plan się pobiera", "Pierwsze uruchomienie bez internetu", "Offline", "Błąd odświeżania"). */
export function planViewState(input: {
  sync: PlanSyncStatus;
  savedAt: string | null;
  isOffline: boolean;
  /** "Spróbuj ponownie" is running after a failed refresh: the failed state stays until the answer. */
  retrying?: boolean;
}): PlanViewState {
  const { sync, savedAt, isOffline, retrying = false } = input;
  if (retrying && sync === 'loading') {
    if (!savedAt) {
      return 'no-network';
    }
    return isOffline ? 'offline' : 'error';
  }
  if (!savedAt) {
    if (isOffline || sync === 'failed') {
      return 'no-network';
    }
    return sync === 'loading' ? 'loading' : 'ready';
  }
  if (isOffline) {
    return 'offline';
  }
  return sync === 'failed' ? 'error' : 'ready';
}

export const NON_NETWORK_PLAN_ERRORS: readonly PlanError[] = [
  'server-error',
  'unavailable',
  'forbidden',
  'invalid-input',
  'unauthorized',
];

/** Returns true when a failed initial load was caused by a server/authorization/request error rather than connectivity. */
export function isNonNetworkPlanError(errorCode: PlanError | null): boolean {
  return errorCode !== null && NON_NETWORK_PLAN_ERRORS.includes(errorCode);
}

/** Polish screen copy for non-network failures during the initial plan download. */
export function initialPlanFetchErrorCopy(errorCode: PlanError | null): { title: string; description: string } {
  switch (errorCode) {
    case 'forbidden':
      return {
        title: 'Nie udało się pobrać planu',
        description: 'Brak uprawnień do pobrania tego planu.',
      };
    case 'invalid-input':
      return {
        title: 'Nie udało się pobrać planu',
        description: 'Nieprawidłowe zapytanie o plan. Spróbuj ponownie za chwilę.',
      };
    case 'unauthorized':
      return {
        title: 'Nie udało się pobrać planu',
        description: 'Sesja wygasła. Zaloguj się ponownie.',
      };
    case 'server-error':
      return {
        title: 'Nie udało się pobrać planu',
        description: 'Wystąpił błąd serwera. Spróbuj ponownie za chwilę.',
      };
    default:
      return {
        title: 'Nie udało się pobrać planu',
        description: 'Serwer nie odpowiada. Spróbuj ponownie za chwilę.',
      };
  }
}

/** The newest unread change or cancellation the student has not closed on the plan. */
export function planChangeBanner(
  items: AppNotification[],
  dismissedIds: readonly string[],
): { id: string; title: string; body: string } | null {
  const newest = items
    .filter((item) => (item.kind === 'change' || item.kind === 'cancellation') && item.readAt === null && !dismissedIds.includes(item.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return newest ? { id: newest.id, title: newest.title, body: newest.body } : null;
}
