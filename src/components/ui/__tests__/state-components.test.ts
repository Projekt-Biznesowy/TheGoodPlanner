import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import * as UI from '@/components/ui';
import { Button } from '@/components/ui/button';
import {
  DEFAULT_EMPTY_ICON,
  DEFAULT_EMPTY_TITLE,
  EmptyState,
  type EmptyStateProps,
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
  ErrorState,
  resolveErrorBannerTokens,
  resolveErrorRetryLabel,
  resolveErrorText,
  resolveErrorTitle,
} from '@/components/ui/error-state';
import {
  buildSkeletonRows,
  clampSkeletonCount,
  DEFAULT_LOADING_LABEL,
  DEFAULT_SKELETON_COUNT,
  LoadingState,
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
  OfflineBanner,
  resolveOfflineBannerTokens,
  resolveOfflineMessage,
  resolveOfflineTitle,
} from '@/components/ui/offline-banner';
import { Colors } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

let mockScheme: 'light' | 'dark' = 'light';

jest.mock('@/global.css', () => ({}));
jest.mock('@/hooks/use-theme', () => ({
  useTheme: jest.fn(),
}));

const mockUseTheme = jest.mocked(useTheme);

function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) {
    return {};
  }
  if (typeof style === 'function') {
    return flattenStyle((style as (state: { pressed: boolean }) => unknown)({ pressed: false }));
  }
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.map((item) => flattenStyle(item)));
  }
  if (typeof style === 'object') {
    return { ...(style as Record<string, unknown>) };
  }
  return {};
}

function findElements(
  node: ReactNode,
  predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
): ReactElement<Record<string, unknown>>[] {
  const matches: ReactElement<Record<string, unknown>>[] = [];

  function visit(current: ReactNode): void {
    if (Array.isArray(current)) {
      for (const child of current) {
        visit(child);
      }
      return;
    }
    if (!isValidElement(current)) {
      return;
    }
    const element = current as ReactElement<Record<string, unknown>>;
    if (predicate(element)) {
      matches.push(element);
    }
    if (element.props.children !== undefined) {
      visit(element.props.children as ReactNode);
    }
  }

  visit(node);
  return matches;
}

function collectText(node: ReactNode): string[] {
  const texts: string[] = [];

  function visit(current: ReactNode): void {
    if (typeof current === 'string' || typeof current === 'number') {
      const value = String(current);
      if (value.length > 0) {
        texts.push(value);
      }
      return;
    }
    if (Array.isArray(current)) {
      for (const child of current) {
        visit(child);
      }
      return;
    }
    if (isValidElement(current)) {
      const element = current as ReactElement<Record<string, unknown>>;
      if (element.props.children !== undefined) {
        visit(element.props.children as ReactNode);
      }
    }
  }

  visit(node);
  return texts;
}

beforeEach(() => {
  mockScheme = 'light';
  mockUseTheme.mockImplementation(() => Colors[mockScheme]);
});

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

  test('resolveErrorBannerTokens maps every banner token in light and dark themes', () => {
    const tokens = resolveErrorBannerTokens();
    expect(tokens).toEqual({
      containerBg: 'dangerSoft',
      iconFg: 'danger',
      titleColor: 'danger',
      descriptionColor: 'text',
      retryBg: 'surface',
      retryFg: 'danger',
      retryBorder: 'danger',
    });

    const tokenKeys = [
      tokens.containerBg,
      tokens.iconFg,
      tokens.titleColor,
      tokens.descriptionColor,
      tokens.retryBg,
      tokens.retryFg,
      tokens.retryBorder,
    ];

    for (const key of tokenKeys) {
      expect(Colors.light[key]).toBeTruthy();
      expect(Colors.dark[key]).toBeTruthy();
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

describe('State component exports and element trees', () => {
  test('barrel exports all four state components from @/components/ui', () => {
    expect(UI.EmptyState).toBe(EmptyState);
    expect(UI.LoadingState).toBe(LoadingState);
    expect(UI.ErrorState).toBe(ErrorState);
    expect(UI.OfflineBanner).toBe(OfflineBanner);
  });

  test('LoadingState renders skeleton schedule rows with theme tokens in light and dark mode', () => {
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      const tree = LoadingState({ hint: 'Plan zapisze się w pamięci.' }) as ReactElement<
        Record<string, unknown>
      >;

      expect(tree.props.accessibilityRole).toBe('progressbar');
      expect(tree.props.accessibilityState).toEqual({ busy: true });
      expect(tree.props.accessibilityLabel).toBe('Ładowanie…');

      const indicators = findElements(tree, (el) => el.type === ActivityIndicator);
      expect(indicators).toHaveLength(1);
      expect(indicators[0].props.color).toBe(Colors[scheme].primary);

      const texts = findElements(tree, (el) => el.type === Text);
      expect(collectText(texts[0])).toEqual(['Ładowanie…']);
      expect(flattenStyle(texts[0].props.style).color).toBe(Colors[scheme].textSecondary);
      expect(collectText(texts[1])).toEqual(['Plan zapisze się w pamięci.']);
      expect(flattenStyle(texts[1].props.style).color).toBe(Colors[scheme].textSecondary);

      const cards = findElements(tree, (el) => {
        if (el.type !== View) {
          return false;
        }
        const style = flattenStyle(el.props.style);
        return (
          style.backgroundColor === Colors[scheme].surface &&
          style.borderColor === Colors[scheme].border
        );
      });
      expect(cards).toHaveLength(4);
      for (const card of cards) {
        expect(flattenStyle(card.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
      }

      const skeletonBars = findElements(
        tree,
        (el) => el.type === View && flattenStyle(el.props.style).backgroundColor === Colors[scheme].skeleton,
      );
      expect(skeletonBars).toHaveLength(20);
    }
  });

  test('LoadingState supports cards variant without flex 1, custom label, custom count, and omits blank hint', () => {
    const tree = LoadingState({
      label: '  Pobieranie powiadomień…  ',
      count: 2,
      variant: 'cards',
      hint: '   ',
    }) as ReactElement<Record<string, unknown>>;

    expect(tree.props.accessibilityLabel).toBe('Pobieranie powiadomień…');
    expect(collectText(tree)).toEqual(['Pobieranie powiadomień…']);

    const cards = findElements(
      tree,
      (el) => el.type === View && flattenStyle(el.props.style).backgroundColor === Colors.light.surface,
    );
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(flattenStyle(card.props.style).flex).toBeUndefined();
    }

    const skeletonBars = findElements(
      tree,
      (el) => el.type === View && flattenStyle(el.props.style).backgroundColor === Colors.light.skeleton,
    );
    expect(skeletonBars).toHaveLength(6);
  });

  test('EmptyState renders themed icon circle, copy, optional hint, and CTA button in light and dark mode', () => {
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      const onAction = jest.fn();
      const tree = EmptyState({
        description: 'Dodaj swoją grupę lub odśwież listę.',
        actionLabel: 'Wybierz grupy',
        onAction,
        hint: 'Możesz zmienić wybór później w ustawieniach.',
      });

      const icons = findElements(tree, (el) => el.type === Icon);
      expect(icons).toHaveLength(1);
      expect(icons[0].props.name).toBe('inbox');
      expect(icons[0].props.color).toBe(Colors[scheme].primaryInk);

      const iconCircles = findElements(
        tree,
        (el) =>
          el.type === View &&
          flattenStyle(el.props.style).backgroundColor === Colors[scheme].primarySoft,
      );
      expect(iconCircles).toHaveLength(1);

      const texts = findElements(tree, (el) => el.type === Text);
      expect(texts.map((el) => collectText(el).join(''))).toEqual([
        'Brak danych',
        'Dodaj swoją grupę lub odśwież listę.',
        'Możesz zmienić wybór później w ustawieniach.',
      ]);
      expect(flattenStyle(texts[0].props.style).color).toBe(Colors[scheme].text);
      expect(flattenStyle(texts[1].props.style).color).toBe(Colors[scheme].textSecondary);
      expect(flattenStyle(texts[2].props.style).color).toBe(Colors[scheme].textSecondary);

      const buttons = findElements(tree, (el) => el.type === Button);
      expect(buttons).toHaveLength(1);
      expect(buttons[0].props.label).toBe('Wybierz grupy');
      (buttons[0].props.onPress as () => void)();
      expect(onAction).toHaveBeenCalledTimes(1);
    }
  });

  test('EmptyState applies custom tone tokens and omits CTA button when actionLabel or onAction is missing', () => {
    mockScheme = 'dark';
    const tree = EmptyState({
      title: 'Brak zapisanego planu',
      tone: 'warning',
      actionLabel: 'Odśwież',
    });

    const icons = findElements(tree, (el) => el.type === Icon);
    expect(icons[0].props.color).toBe(Colors.dark.warning);

    const iconCircles = findElements(
      tree,
      (el) =>
        el.type === View && flattenStyle(el.props.style).backgroundColor === Colors.dark.warningSoft,
    );
    expect(iconCircles).toHaveLength(1);
    expect(findElements(tree, (el) => el.type === Button)).toHaveLength(0);
    expect(collectText(tree)).toEqual(['Brak zapisanego planu']);
  });

  test('ErrorState banner renders alert styling in light and dark mode and invokes onRetry when Spróbuj ponownie is tapped', () => {
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      const onRetry = jest.fn();
      const tree = ErrorState({
        description: 'Sprawdź połączenie z internetem.',
        onRetry,
      }) as ReactElement<Record<string, unknown>>;

      expect(tree.props.accessibilityRole).toBe('alert');
      expect(flattenStyle(tree.props.style).backgroundColor).toBe(Colors[scheme].dangerSoft);

      const icons = findElements(tree, (el) => el.type === Icon);
      expect(icons).toHaveLength(1);
      expect(icons[0].props.name).toBe('alert');
      expect(icons[0].props.color).toBe(Colors[scheme].danger);

      const texts = findElements(tree, (el) => el.type === Text);
      expect(texts.map((el) => collectText(el).join(''))).toEqual([
        'Nie udało się załadować danych',
        'Sprawdź połączenie z internetem.',
        'Spróbuj ponownie',
      ]);
      expect(flattenStyle(texts[0].props.style).color).toBe(Colors[scheme].danger);
      expect(flattenStyle(texts[1].props.style).color).toBe(Colors[scheme].text);
      expect(flattenStyle(texts[2].props.style).color).toBe(Colors[scheme].danger);

      const retryButtons = findElements(tree, (el) => el.type === Pressable);
      expect(retryButtons).toHaveLength(1);
      expect(retryButtons[0].props.accessibilityRole).toBe('button');
      expect(retryButtons[0].props.accessibilityLabel).toBe('Spróbuj ponownie');
      expect(flattenStyle(retryButtons[0].props.style)).toMatchObject({
        backgroundColor: Colors[scheme].surface,
        borderColor: Colors[scheme].danger,
      });

      (retryButtons[0].props.onPress as () => void)();
      expect(onRetry).toHaveBeenCalledTimes(1);
    }
  });

  test('ErrorState banner disables duplicate taps while retrying and omits retry button without onRetry', () => {
    const onRetry = jest.fn();
    const retryingTree = ErrorState({ onRetry, retrying: true });
    const retryButtons = findElements(retryingTree, (el) => el.type === Pressable);

    expect(retryButtons).toHaveLength(1);
    expect(retryButtons[0].props.disabled).toBe(true);
    expect(retryButtons[0].props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(findElements(retryingTree, (el) => el.type === ActivityIndicator)).toHaveLength(1);

    (retryButtons[0].props.onPress as () => void)();
    expect(onRetry).not.toHaveBeenCalled();

    const staticTree = ErrorState({ title: 'Błąd serwera' });
    expect(findElements(staticTree, (el) => el.type === Pressable)).toHaveLength(0);
  });

  test('ErrorState screen variant delegates centered danger layout to EmptyState in light and dark mode', () => {
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      const onRetry = jest.fn();
      const tree = ErrorState({
        variant: 'screen',
        description: 'Nie udało się pobrać planu zajęć.',
        onRetry,
        retrying: false,
      }) as ReactElement<Record<string, unknown>>;

      expect(tree.props.accessibilityRole).toBe('alert');
      expect(tree.props.accessibilityLiveRegion).toBe('assertive');

      const emptyElements = findElements(tree, (el) => el.type === EmptyState);
      expect(emptyElements).toHaveLength(1);
      expect(emptyElements[0].props).toMatchObject({
        title: 'Nie udało się załadować danych',
        description: 'Nie udało się pobrać planu zajęć.',
        icon: 'alert',
        tone: 'danger',
        actionLabel: 'Spróbuj ponownie',
        actionVariant: 'primary',
        actionLoading: false,
      });

      const emptyTree = EmptyState(emptyElements[0].props as EmptyStateProps);

      const iconCircles = findElements(
        emptyTree,
        (el) =>
          el.type === View &&
          flattenStyle(el.props.style).backgroundColor === Colors[scheme].dangerSoft,
      );
      expect(iconCircles).toHaveLength(1);

      const icons = findElements(emptyTree, (el) => el.type === Icon);
      expect(icons[0].props.name).toBe('alert');
      expect(icons[0].props.color).toBe(Colors[scheme].danger);

      const texts = findElements(emptyTree, (el) => el.type === Text);
      expect(flattenStyle(texts[0].props.style).color).toBe(Colors[scheme].text);
      expect(flattenStyle(texts[1].props.style).color).toBe(Colors[scheme].textSecondary);

      const buttons = findElements(emptyTree, (el) => el.type === Button);
      expect(buttons).toHaveLength(1);
      expect(buttons[0].props.label).toBe('Spróbuj ponownie');
      expect(buttons[0].props.variant).toBe('primary');
      expect(buttons[0].props.loading).toBe(false);

      (buttons[0].props.onPress as () => void)();
      expect(onRetry).toHaveBeenCalledTimes(1);
    }

    const busyOnRetry = jest.fn();
    const busyTree = ErrorState({ variant: 'screen', onRetry: busyOnRetry, retrying: true });
    const busyEmpty = findElements(busyTree, (el) => el.type === EmptyState);
    expect(busyEmpty[0].props.actionLoading).toBe(true);
    const busyEmptyTree = EmptyState(busyEmpty[0].props as EmptyStateProps);
    const busyButtons = findElements(busyEmptyTree, (el) => el.type === Button);
    expect(busyButtons[0].props.loading).toBe(true);
    (busyButtons[0].props.onPress as () => void)();
    expect(busyOnRetry).not.toHaveBeenCalled();

    const staticTree = ErrorState({ variant: 'screen', title: 'Błąd serwera' });
    const staticEmpty = findElements(staticTree, (el) => el.type === EmptyState);
    expect(staticEmpty[0].props.actionLabel).toBeUndefined();
    expect(staticEmpty[0].props.onAction).toBeUndefined();
    const staticEmptyTree = EmptyState(staticEmpty[0].props as EmptyStateProps);
    expect(findElements(staticEmptyTree, (el) => el.type === Button)).toHaveLength(0);
  });

  test('OfflineBanner renders warning styling, formatted timestamp, and custom copy in light and dark mode', () => {
    for (const scheme of ['light', 'dark'] as const) {
      mockScheme = scheme;
      const tree = OfflineBanner({
        storedAt: new Date(2026, 10, 13, 8, 2),
      }) as ReactElement<Record<string, unknown>>;

      expect(tree.props.accessibilityRole).toBe('alert');
      expect(tree.props.accessibilityLiveRegion).toBe('polite');
      expect(flattenStyle(tree.props.style).backgroundColor).toBe(Colors[scheme].warningSoft);

      const icons = findElements(tree, (el) => el.type === Icon);
      expect(icons).toHaveLength(1);
      expect(icons[0].props.name).toBe('wifioff');
      expect(icons[0].props.color).toBe(Colors[scheme].warning);

      const texts = findElements(tree, (el) => el.type === Text);
      expect(texts.map((el) => collectText(el).join(''))).toEqual([
        'Jesteś offline',
        'Pokazujemy zapisane dane z 13.11, 8:02.',
      ]);
      expect(flattenStyle(texts[0].props.style).color).toBe(Colors[scheme].warning);
      expect(flattenStyle(texts[1].props.style).color).toBe(Colors[scheme].text);
    }

    const customTree = OfflineBanner({
      message: 'Wysyłanie zmian wymaga połączenia z siecią.',
      storedAt: new Date(2026, 10, 13, 8, 2),
    });
    expect(collectText(customTree)).toEqual([
      'Jesteś offline',
      'Wysyłanie zmian wymaga połączenia z siecią.',
    ]);

    const fallbackTree = OfflineBanner({ storedAt: 'invalid-date' });
    expect(collectText(fallbackTree)).toEqual([
      'Jesteś offline',
      'Pokazujemy zapisane dane z urządzenia.',
    ]);
  });
});
