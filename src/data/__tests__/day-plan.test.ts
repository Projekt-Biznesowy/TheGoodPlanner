import { describe, expect, test } from '@jest/globals';

import {
  dayContent,
  hiddenCountLabel,
  initialPlanFetchErrorCopy,
  isNonNetworkPlanError,
  planChangeBanner,
  planViewState,
  shownSync,
} from '@/data/day-plan';
import { SCHEDULE_DAYS } from '@/data/mock-schedule';
import { WINTER_SEMESTER_2026 } from '@/data/mock-semester';
import type { AppNotification } from '@/services/notifications-types';

const calendar = WINTER_SEMESTER_2026;
const monday = SCHEDULE_DAYS[0];
const wednesday = SCHEDULE_DAYS[2];

describe('day content', () => {
  test('a day off shows its name instead of classes, in every tab', () => {
    expect(dayContent({ day: wednesday, tab: 'main', hiddenIds: [], calendar })).toEqual({ kind: 'day-off', label: 'Święto Niepodległości' });
    expect(dayContent({ day: wednesday, tab: 'labs', hiddenIds: [], calendar })).toEqual({ kind: 'day-off', label: 'Święto Niepodległości' });
  });

  test('the main tab shows the classes that are not hidden', () => {
    const content = dayContent({ day: monday, tab: 'main', hiddenIds: ['mon-1'], calendar });
    expect(content.kind === 'classes' && content.items.map((item) => item.id)).toEqual(['mon-2', 'mon-3', 'mon-4']);
  });

  test('the labs tab on a day without labs explains itself', () => {
    const friday = { ...SCHEDULE_DAYS[4], classes: SCHEDULE_DAYS[4].classes.filter((item) => item.kind !== 'lab') };
    expect(dayContent({ day: friday, tab: 'labs', hiddenIds: [], calendar })).toEqual({
      kind: 'empty',
      title: 'Brak laboratoriów tego dnia',
      description: 'Zakładka „Tylko laby” pokazuje zajęcia typu LAB z Twojego planu.',
    });
  });

  test('a day with every class hidden says so', () => {
    const all = monday.classes.map((item) => item.id);
    expect(dayContent({ day: monday, tab: 'main', hiddenIds: all, calendar })).toEqual({
      kind: 'empty',
      title: 'Wszystkie zajęcia tego dnia ukryte',
      description: 'Ukryte zajęcia przywrócisz przyciskiem „Przywróć”.',
    });
  });

  test('a day without classes at all', () => {
    expect(dayContent({ day: { ...monday, classes: [] }, tab: 'main', hiddenIds: [], calendar })).toEqual({
      kind: 'empty',
      title: 'Brak zajęć tego dnia',
      description: '',
    });
  });
});

describe('hidden count', () => {
  test('uses the Polish plural of zajęcia', () => {
    expect(hiddenCountLabel(1)).toBe('Ukryte u Ciebie: 1 zajęcia');
    expect(hiddenCountLabel(3)).toBe('Ukryte u Ciebie: 3 zajęcia');
    expect(hiddenCountLabel(5)).toBe('Ukryte u Ciebie: 5 zajęć');
    expect(hiddenCountLabel(12)).toBe('Ukryte u Ciebie: 12 zajęć');
    expect(hiddenCountLabel(22)).toBe('Ukryte u Ciebie: 22 zajęcia');
  });
});

describe('plan state', () => {
  const savedAt = '2026-12-02T08:02:00';

  test('a plan read from the server is ready', () => {
    expect(planViewState({ sync: 'ok', savedAt, isOffline: false })).toBe('ready');
  });

  test('while the first download runs the plan is loading, without internet it cannot start', () => {
    expect(planViewState({ sync: 'loading', savedAt: null, isOffline: false })).toBe('loading');
    expect(planViewState({ sync: 'loading', savedAt: null, isOffline: true })).toBe('no-network');
    expect(planViewState({ sync: 'failed', savedAt: null, isOffline: false })).toBe('no-network');
  });

  test('offline with a stored plan shows it with the offline banner', () => {
    expect(planViewState({ sync: 'ok', savedAt, isOffline: true })).toBe('offline');
    expect(planViewState({ sync: 'failed', savedAt, isOffline: true })).toBe('offline');
  });

  test('a failed refresh with a stored plan shows it with the error banner', () => {
    expect(planViewState({ sync: 'failed', savedAt, isOffline: false })).toBe('error');
  });

  test('retrying after a failed refresh keeps the error banner until the answer comes', () => {
    expect(planViewState({ sync: 'loading', savedAt, isOffline: false, retrying: true })).toBe('error');
    expect(planViewState({ sync: 'loading', savedAt: null, isOffline: false, retrying: true })).toBe('no-network');
    expect(planViewState({ sync: 'loading', savedAt, isOffline: false, retrying: false })).toBe('ready');
  });
});

describe('plan change banner', () => {
  const note = (id: string, kind: AppNotification['kind'], createdAt: string, readAt: string | null = null): AppNotification => ({
    id,
    kind,
    title: `t-${id}`,
    body: `b-${id}`,
    source: 'dr Anna Nowak · push',
    createdAt,
    readAt,
  });

  test('the newest unread change or cancellation is shown', () => {
    const items = [
      note('a', 'change', '2026-12-02T08:00:00'),
      note('b', 'cancellation', '2026-12-02T09:00:00'),
      note('c', 'message', '2026-12-02T10:00:00'),
      note('d', 'change', '2026-12-02T11:00:00', '2026-12-02T11:05:00'),
    ];
    expect(planChangeBanner(items, [])).toEqual({ id: 'b', title: 't-b', body: 'b-b' });
  });

  test('a dismissed banner gives way to the next one, and none is left at the end', () => {
    const items = [note('a', 'change', '2026-12-02T08:00:00'), note('b', 'change', '2026-12-02T09:00:00')];
    expect(planChangeBanner(items, ['b'])?.id).toBe('a');
    expect(planChangeBanner(items, ['a', 'b'])).toBeNull();
  });
});

describe('labs tab with hidden labs', () => {
  test('a day whose only lab is hidden says the classes are hidden, not that there are no labs', () => {
    const content = dayContent({ day: monday, tab: 'labs', hiddenIds: ['mon-2'], calendar });
    expect(content).toMatchObject({ kind: 'empty', title: 'Wszystkie zajęcia tego dnia ukryte' });
  });
});

describe('shownSync', () => {
  test('a failure from the offline time reads as loading once the network is back', () => {
    expect(shownSync({ sync: 'failed', fromOffline: true }, false)).toBe('loading');
  });

  test('back online with a stored plan shows the plan, not the refresh error, while it refreshes', () => {
    const sync = shownSync({ sync: 'failed', fromOffline: true }, false);
    expect(planViewState({ sync, savedAt: '2026-12-02T08:02:00', isOffline: false })).toBe('ready');
    expect(planViewState({ sync, savedAt: null, isOffline: false })).toBe('loading');
  });

  test('offline and real server failures stay as they are', () => {
    expect(shownSync({ sync: 'failed', fromOffline: true }, true)).toBe('failed');
    expect(shownSync({ sync: 'failed', fromOffline: false }, false)).toBe('failed');
    expect(shownSync({ sync: 'ok', fromOffline: false }, false)).toBe('ok');
  });
});

describe('initial plan fetch errors', () => {
  test('treats non-network errors as server or access errors instead of missing internet', () => {
    expect(isNonNetworkPlanError('server-error')).toBe(true);
    expect(isNonNetworkPlanError('unavailable')).toBe(true);
    expect(isNonNetworkPlanError('forbidden')).toBe(true);
    expect(isNonNetworkPlanError('invalid-input')).toBe(true);
    expect(isNonNetworkPlanError('unauthorized')).toBe(true);

    expect(isNonNetworkPlanError('network-error')).toBe(false);
    expect(isNonNetworkPlanError(null)).toBe(false);

    expect(initialPlanFetchErrorCopy('server-error').title).toBe('Nie udało się pobrać planu');
    expect(initialPlanFetchErrorCopy('forbidden')).toEqual({
      title: 'Nie udało się pobrać planu',
      description: 'Brak uprawnień do pobrania tego planu.',
    });
    expect(initialPlanFetchErrorCopy('invalid-input').description).toContain('Nieprawidłowe');
  });
});
