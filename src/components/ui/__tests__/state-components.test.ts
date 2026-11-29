import { describe, expect, jest, test } from '@jest/globals';

import * as UI from '@/components/ui';
import {
  DEFAULT_EMPTY_ICON,
  DEFAULT_EMPTY_TITLE,
  type EmptyStateTone,
  resolveEmptyAction,
  resolveEmptyStateTone,
  resolveEmptyTitle,
  resolveOptionalText,
} from '@/components/ui/empty-state';
import {
  createRetryPressHandler,
  DEFAULT_ERROR_ICON,
  DEFAULT_ERROR_RETRY_LABEL,
  DEFAULT_ERROR_TITLE,
  type ErrorStateVariant,
  resolveErrorRetryLabel,
  resolveErrorStateTokens,
  resolveErrorText,
  resolveErrorTitle,
} from '@/components/ui/error-state';
import {
  buildSkeletonRows,
  clampSkeletonCount,
  DEFAULT_LOADING_LABEL,
  DEFAULT_SKELETON_COUNT,
  MAX_SKELETON_COUNT,
  MIN_SKELETON_COUNT,
  resolveLoadingHint,
  resolveLoadingLabel,
} from '@/components/ui/loading-state';
import {
  DEFAULT_OFFLINE_ICON,
  DEFAULT_OFFLINE_MESSAGE,
  DEFAULT_OFFLINE_TITLE,
  formatOfflineTimestamp,
  resolveOfflineBannerTokens,
  resolveOfflineMessage,
  resolveOfflineTitle,
} from '@/components/ui/offline-banner';
import { Colors } from '@/constants/theme';

jest.mock('@/global.css', () => ({}));

describe('LoadingState helpers and exports', () => {
  test('exposes Polish default loading label and skeleton count', () => {
    expect(DEFAULT_LOADING_LABEL).toBe('Ładowanie…');
    expect(DEFAULT_SKELETON_COUNT).toBe(4);
  });

  test('resolveLoadingLabel returns default Polish label for missing or blank input and trims custom labels', () => {
    expect(resolveLoadingLabel()).toBe('Ładowanie…');
    expect(resolveLoadingLabel('')).toBe('Ładowanie…');
    expect(resolveLoadingLabel('   ')).toBe('Ładowanie…');
    expect(resolveLoadingLabel('  Pobieranie planu…  ')).toBe('Pobieranie planu…');
  });

  test('resolveLoadingHint returns undefined for missing or blank input and trims non-empty hints', () => {
    expect(resolveLoadingHint()).toBeUndefined();
    expect(resolveLoadingHint('')).toBeUndefined();
    expect(resolveLoadingHint('   ')).toBeUndefined();
    expect(resolveLoadingHint('  Plan zostanie zapisany offline.  ')).toBe(
      'Plan zostanie zapisany offline.',
    );
  });

  test('clampSkeletonCount defaults non-finite inputs and clamps out-of-range counts', () => {
    expect(clampSkeletonCount()).toBe(DEFAULT_SKELETON_COUNT);
    expect(clampSkeletonCount(Number.NaN)).toBe(DEFAULT_SKELETON_COUNT);
    expect(clampSkeletonCount(Number.POSITIVE_INFINITY)).toBe(DEFAULT_SKELETON_COUNT);
    expect(clampSkeletonCount(0)).toBe(MIN_SKELETON_COUNT);
    expect(clampSkeletonCount(-3)).toBe(MIN_SKELETON_COUNT);
    expect(clampSkeletonCount(99)).toBe(MAX_SKELETON_COUNT);
    expect(clampSkeletonCount(2.6)).toBe(3);
  });

  test('buildSkeletonRows generates sequential rows with varying valid percentage widths', () => {
    const rows = buildSkeletonRows(4);
    expect(rows).toHaveLength(4);
    expect(rows.map((row) => row.index)).toEqual([0, 1, 2, 3]);

    for (const row of rows) {
      expect(row.titleWidthPercent).toBeGreaterThanOrEqual(1);
      expect(row.titleWidthPercent).toBeLessThanOrEqual(100);
      expect(row.metaWidthPercent).toBeGreaterThanOrEqual(1);
      expect(row.metaWidthPercent).toBeLessThanOrEqual(100);
    }

    const uniqueTitleWidths = new Set(rows.map((row) => row.titleWidthPercent));
    expect(uniqueTitleWidths.size).toBeGreaterThan(1);
  });

  test('exports LoadingState from the shared UI barrel', () => {
    expect(typeof UI.LoadingState).toBe('function');
  });
});

describe('EmptyState helpers and exports', () => {
  test('exposes Polish default empty title and default icon', () => {
    expect(DEFAULT_EMPTY_TITLE).toBe('Brak danych');
    expect(DEFAULT_EMPTY_ICON).toBe('inbox');
  });

  test('resolveEmptyTitle falls back to Polish default for missing or blank input and trims custom titles', () => {
    expect(resolveEmptyTitle()).toBe('Brak danych');
    expect(resolveEmptyTitle('')).toBe('Brak danych');
    expect(resolveEmptyTitle('   ')).toBe('Brak danych');
    expect(resolveEmptyTitle('  Brak powiadomień  ')).toBe('Brak powiadomień');
  });

  test('resolveOptionalText returns undefined for missing or blank text and trims non-empty text', () => {
    expect(resolveOptionalText()).toBeUndefined();
    expect(resolveOptionalText('')).toBeUndefined();
    expect(resolveOptionalText('   ')).toBeUndefined();
    expect(resolveOptionalText('  Wszystkie zmiany są już przeczytane.  ')).toBe(
      'Wszystkie zmiany są już przeczytane.',
    );
  });

  test('resolveEmptyAction returns undefined unless both non-empty label and handler are provided', () => {
    const onAction = jest.fn();
    expect(resolveEmptyAction(undefined, onAction)).toBeUndefined();
    expect(resolveEmptyAction('', onAction)).toBeUndefined();
    expect(resolveEmptyAction('   ', onAction)).toBeUndefined();
    expect(resolveEmptyAction('Odśwież')).toBeUndefined();

    const resolved = resolveEmptyAction('  Odśwież plan  ', onAction);
    expect(resolved).toEqual({ label: 'Odśwież plan', onPress: onAction });
  });

  test('resolveEmptyStateTone defaults to primary and maps every tone to valid light and dark tokens', () => {
    expect(resolveEmptyStateTone()).toEqual({ background: 'primarySoft', foreground: 'primaryInk' });

    const tones: EmptyStateTone[] = ['primary', 'neutral', 'warning', 'danger', 'success'];
    for (const tone of tones) {
      const tokens = resolveEmptyStateTone(tone);
      expect(Colors.light[tokens.background]).toBeTruthy();
      expect(Colors.light[tokens.foreground]).toBeTruthy();
      expect(Colors.dark[tokens.background]).toBeTruthy();
      expect(Colors.dark[tokens.foreground]).toBeTruthy();
    }
  });

  test('exports EmptyState from the shared UI barrel', () => {
    expect(typeof UI.EmptyState).toBe('function');
  });
});

describe('ErrorState helpers and exports', () => {
  test('exposes Polish default error title, retry label, and default icon', () => {
    expect(DEFAULT_ERROR_TITLE).toBe('Nie udało się załadować danych');
    expect(DEFAULT_ERROR_RETRY_LABEL).toBe('Spróbuj ponownie');
    expect(DEFAULT_ERROR_ICON).toBe('alert');
  });

  test('resolveErrorTitle falls back to Polish default for missing or blank input and trims custom titles', () => {
    expect(resolveErrorTitle()).toBe('Nie udało się załadować danych');
    expect(resolveErrorTitle('')).toBe('Nie udało się załadować danych');
    expect(resolveErrorTitle('   ')).toBe('Nie udało się załadować danych');
    expect(resolveErrorTitle('  Nie udało się odświeżyć planu  ')).toBe(
      'Nie udało się odświeżyć planu',
    );
  });

  test('resolveErrorText returns undefined for missing or blank text and trims non-empty text', () => {
    expect(resolveErrorText()).toBeUndefined();
    expect(resolveErrorText('')).toBeUndefined();
    expect(resolveErrorText('   ')).toBeUndefined();
    expect(resolveErrorText('  Sprawdź połączenie z internetem.  ')).toBe(
      'Sprawdź połączenie z internetem.',
    );
  });

  test('resolveErrorRetryLabel falls back to Spróbuj ponownie for missing or blank input and trims custom labels', () => {
    expect(resolveErrorRetryLabel()).toBe('Spróbuj ponownie');
    expect(resolveErrorRetryLabel('')).toBe('Spróbuj ponownie');
    expect(resolveErrorRetryLabel('   ')).toBe('Spróbuj ponownie');
    expect(resolveErrorRetryLabel('  Ponów próbę  ')).toBe('Ponów próbę');
  });

  test('createRetryPressHandler returns undefined without onRetry, invokes onRetry when idle, and ignores taps while retrying', () => {
    expect(createRetryPressHandler()).toBeUndefined();
    expect(createRetryPressHandler(undefined, true)).toBeUndefined();

    const onRetry = jest.fn();
    const idleHandler = createRetryPressHandler(onRetry, false);
    expect(idleHandler).toBeDefined();
    idleHandler?.();
    expect(onRetry).toHaveBeenCalledTimes(1);

    const busyHandler = createRetryPressHandler(onRetry, true);
    expect(busyHandler).toBeDefined();
    busyHandler?.();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test('resolveErrorStateTokens defaults to banner and maps every variant token in light and dark themes', () => {
    expect(resolveErrorStateTokens()).toEqual(resolveErrorStateTokens('banner'));

    const variants: ErrorStateVariant[] = ['banner', 'screen'];
    for (const variant of variants) {
      const tokens = resolveErrorStateTokens(variant);
      const tokenKeys = [
        tokens.containerBg,
        tokens.iconBg,
        tokens.iconFg,
        tokens.titleColor,
        tokens.descriptionColor,
        tokens.retryBg,
        tokens.retryFg,
        tokens.retryBorder,
      ].filter((key): key is NonNullable<typeof key> => key !== undefined);

      for (const key of tokenKeys) {
        expect(Colors.light[key]).toBeTruthy();
        expect(Colors.dark[key]).toBeTruthy();
      }
    }
  });

  test('exports ErrorState from the shared UI barrel', () => {
    expect(typeof UI.ErrorState).toBe('function');
  });
});

describe('OfflineBanner helpers and exports', () => {
  test('exposes Polish default offline title, message, and wifioff icon', () => {
    expect(DEFAULT_OFFLINE_TITLE).toBe('Jesteś offline');
    expect(DEFAULT_OFFLINE_MESSAGE).toBe('Pokazujemy zapisane dane z urządzenia.');
    expect(DEFAULT_OFFLINE_ICON).toBe('wifioff');
  });

  test('resolveOfflineTitle falls back to Jesteś offline for missing or blank input and trims custom titles', () => {
    expect(resolveOfflineTitle()).toBe('Jesteś offline');
    expect(resolveOfflineTitle('')).toBe('Jesteś offline');
    expect(resolveOfflineTitle('   ')).toBe('Jesteś offline');
    expect(resolveOfflineTitle('  Brak połączenia  ')).toBe('Brak połączenia');
  });

  test('formatOfflineTimestamp formats Date instances into Polish D.MM, H:MM format', () => {
    expect(formatOfflineTimestamp(new Date(2026, 10, 13, 8, 2))).toBe('13.11, 8:02');
    expect(formatOfflineTimestamp(new Date(2026, 2, 5, 0, 5))).toBe('5.03, 0:05');
    expect(formatOfflineTimestamp(new Date(2026, 0, 20, 16, 45))).toBe('20.01, 16:45');
  });

  test('formatOfflineTimestamp formats valid timestamp strings into Polish D.MM, H:MM format', () => {
    expect(formatOfflineTimestamp('2026-11-13T08:02:00')).toBe('13.11, 8:02');
    expect(formatOfflineTimestamp('  2026-11-13T08:02:00  ')).toBe('13.11, 8:02');

    const utcTimestamp = '2026-11-13T07:02:00Z';
    const localDate = new Date(utcTimestamp);
    const expected = `${localDate.getDate()}.${String(localDate.getMonth() + 1).padStart(2, '0')}, ${localDate.getHours()}:${String(localDate.getMinutes()).padStart(2, '0')}`;
    expect(formatOfflineTimestamp(utcTimestamp)).toBe(expected);
  });

  test('formatOfflineTimestamp returns undefined for missing, blank, or invalid timestamps', () => {
    expect(formatOfflineTimestamp()).toBeUndefined();
    expect(formatOfflineTimestamp(null)).toBeUndefined();
    expect(formatOfflineTimestamp('')).toBeUndefined();
    expect(formatOfflineTimestamp('   ')).toBeUndefined();
    expect(formatOfflineTimestamp('not-a-date')).toBeUndefined();
    expect(formatOfflineTimestamp(new Date(Number.NaN))).toBeUndefined();
  });

  test('resolveOfflineMessage prefers custom message, formats storedAt timestamp, and falls back safely', () => {
    const storedAt = new Date(2026, 10, 13, 8, 2);

    expect(
      resolveOfflineMessage({
        message: '  Wysyłanie zgłoszeń wymaga dostępu do internetu.  ',
        storedAt,
      }),
    ).toBe('Wysyłanie zgłoszeń wymaga dostępu do internetu.');

    expect(resolveOfflineMessage({ message: '   ', storedAt })).toBe(
      'Pokazujemy zapisane dane z 13.11, 8:02.',
    );
    expect(resolveOfflineMessage({ storedAt })).toBe(
      'Pokazujemy zapisane dane z 13.11, 8:02.',
    );

    const fallbackCases = [
      resolveOfflineMessage({}),
      resolveOfflineMessage({ storedAt: null }),
      resolveOfflineMessage({ storedAt: 'invalid-date' }),
      resolveOfflineMessage({ storedAt: new Date(Number.NaN) }),
    ];

    for (const message of fallbackCases) {
      expect(message).toBe('Pokazujemy zapisane dane z urządzenia.');
      expect(message).not.toContain('NaN');
      expect(message).not.toContain('Invalid');
    }
  });

  test('resolveOfflineBannerTokens maps warning and text tokens present in light and dark themes', () => {
    const tokens = resolveOfflineBannerTokens();
    expect(tokens).toEqual({
      containerBg: 'warningSoft',
      iconFg: 'warning',
      titleColor: 'warning',
      messageColor: 'text',
    });

    const keys = [tokens.containerBg, tokens.iconFg, tokens.titleColor, tokens.messageColor];
    for (const key of keys) {
      expect(Colors.light[key]).toBeTruthy();
      expect(Colors.dark[key]).toBeTruthy();
    }
  });

  test('exports OfflineBanner from the shared UI barrel', () => {
    expect(typeof UI.OfflineBanner).toBe('function');
  });
});
