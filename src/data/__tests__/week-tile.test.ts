import { describe, expect, test } from '@jest/globals';

import { laneBox, tileContent, tileWidth } from '@/data/week-tile';

/** A week column on a 375 px screen: (351 - 32 hours - 5 × 4 gap) / 5. */
const COLUMN_375 = 59.8;
const SINGLE = { lane: 0, lanes: 1 };

describe('laneBox', () => {
  test('keeps 2 dp from the column edges and 2 dp between two lanes', () => {
    expect(laneBox({ lane: 0, lanes: 2 })).toEqual({ left: '0%', right: '50%', marginLeft: 2, marginRight: 1 });
    expect(laneBox({ lane: 1, lanes: 2 })).toEqual({ left: '50%', right: '0%', marginLeft: 1, marginRight: 2 });
  });
});

describe('tileWidth', () => {
  test('is the column minus the 2 dp insets, split between lanes', () => {
    expect(tileWidth(COLUMN_375, SINGLE)).toBeCloseTo(55.8);
    expect(tileWidth(COLUMN_375, { lane: 0, lanes: 2 })).toBeCloseTo(26.9);
  });
});

describe('tileContent', () => {
  const at375 = { width: tileWidth(COLUMN_375, SINGLE), border: 1 };

  test('shows everything on a 90-minute tile', () => {
    expect(tileContent({ ...at375, minutes: 90 })).toEqual({ kind: true, titleLines: 2, room: true, sign: null });
  });

  test('keeps the room on a 45-minute tile by dropping the kind and the second title line', () => {
    expect(tileContent({ ...at375, minutes: 45 })).toEqual({ kind: false, titleLines: 1, room: true, sign: null });
  });

  test('splits ODWOŁANE over two lines where one line does not fit', () => {
    expect(tileContent({ ...at375, minutes: 90, change: 'cancellation' })).toEqual({
      kind: false,
      titleLines: 2,
      room: true,
      sign: 'ODWO-\nŁANE',
    });
  });

  test('keeps ODWOŁANE on one line in a wider column', () => {
    expect(tileContent({ ...at375, width: 70, minutes: 90, change: 'cancellation' })).toEqual({
      kind: true,
      titleLines: 2,
      room: true,
      sign: 'ODWOŁANE',
    });
  });

  test('fits every sign on a 375 px single-lane tile with the 2 dp change border', () => {
    const signs = (['room', 'time', 'cancellation', 'extra'] as const).map(
      (change) => tileContent({ ...at375, border: 2, minutes: 90, change }).sign,
    );
    expect(signs).toEqual(['ZMIANA\nSALI', 'PRZE-\nNIESIONE', 'ODWO-\nŁANE', 'DODAT-\nKOWE']);
  });

  test('leaves the sign out where it cannot fit: an overlap lane or a 45-minute tile', () => {
    const lane = { width: tileWidth(COLUMN_375, { lane: 1, lanes: 2 }), border: 1 };
    expect(tileContent({ ...lane, minutes: 90, change: 'cancellation' }).sign).toBeNull();
    expect(tileContent({ ...at375, minutes: 45, change: 'cancellation' })).toEqual({
      kind: false,
      titleLines: 1,
      room: true,
      sign: null,
    });
  });

  test('shows full one-line signs before the column is measured', () => {
    expect(tileContent({ width: Infinity, border: 2, minutes: 135, change: 'room' }).sign).toBe(
      'ZMIANA SALI',
    );
  });
});
