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
