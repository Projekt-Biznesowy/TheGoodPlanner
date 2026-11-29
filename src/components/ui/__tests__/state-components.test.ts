import { describe, expect, jest, test } from '@jest/globals';

import * as UI from '@/components/ui';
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
