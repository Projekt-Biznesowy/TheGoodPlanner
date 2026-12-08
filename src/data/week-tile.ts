import type { ChangeKind } from '@/data/mock-schedule';
import type { LaneSlot } from '@/data/week-lanes';

/** Week-grid tile geometry in dp (1 minute = 1 dp): column insets, paddings, and the sign row's side padding. */
export const TILE = { inset: 2, padding: 5, lanePadding: 2, signPadding: 2, gap: 2 } as const;

/** Line heights of the tile's rows at font scale 1. */
const LINE = { kind: 11, title: 13.2, room: 12, sign: 11 };

/**
 * Signs of changed classes: one line where it fits, else two lines. Widths are 9 px Inter ExtraBold measured in the
 * browser and rounded up; the two-line widths are the wider line.
 */
const SIGNS: Record<ChangeKind, { label: string; width: number; split: string; splitWidth: number }> = {
  room: { label: 'ZMIANA SALI', width: 61, split: 'ZMIANA\nSALI', splitWidth: 38 },
  time: { label: 'PRZENIESIONE', width: 67, split: 'PRZE-\nNIESIONE', splitWidth: 43 },
  cancellation: { label: 'ODWOŁANE', width: 55, split: 'ODWO-\nŁANE', splitWidth: 34 },
  extra: { label: 'DODATKOWE', width: 60, split: 'DODAT-\nKOWE', splitWidth: 36 },
};
const SLACK = 1;

/** The whole sign, for screen readers. */
export function signLabel(change: ChangeKind): string {
  return SIGNS[change].label;
}

/** A tile in an overlap lane: 2 dp from the column edges, as single tiles, and 2 dp between lanes. */
export function laneBox(slot: LaneSlot) {
  const share = 100 / slot.lanes;
  return {
    left: `${slot.lane * share}%` as const,
    right: `${(slot.lanes - slot.lane - 1) * share}%` as const,
    marginLeft: slot.lane === 0 ? TILE.inset : TILE.inset / 2,
    marginRight: slot.lane === slot.lanes - 1 ? TILE.inset : TILE.inset / 2,
  };
}

export function tileWidth(columnWidth: number, slot: LaneSlot): number {
  if (slot.lanes <= 1) {
    return columnWidth - 2 * TILE.inset;
  }
  const box = laneBox(slot);
  return columnWidth / slot.lanes - box.marginLeft - box.marginRight;
}

export interface TileContent {
  kind: boolean;
  titleLines: 1 | 2;
  room: boolean;
  /** Sign text with "\n" between its lines, or null when it does not fit. */
  sign: string | null;
}

interface TileInput {
  minutes: number;
  /** Tile width in dp; Infinity before the column is measured. */
  width: number;
  border: number;
  change?: ChangeKind;
  fontScale?: number;
}

/**
 * What fits on a week tile. The sign takes one line or two by the tile's width; then rows go, the least needed first,
 * until the tile's height holds the rest: the kind label (the colour shows it), the title's second line, the sign
 * (the border or the struck-through title still mark the change), the room. The title's first line always stays.
 */
export function tileContent({ minutes, width, border, change, fontScale = 1 }: TileInput): TileContent {
  const signWidth = (width - 2 * border - 2 * TILE.signPadding) / fontScale;
  const sign = change ? fitSign(change, signWidth) : null;
  const inner = minutes - 2 - 2 * TILE.padding - 2 * border;

  const used = (content: TileContent) => {
    const rows = [
      content.kind ? LINE.kind : 0,
      content.titleLines * LINE.title,
      content.room ? LINE.room : 0,
      content.sign ? content.sign.split('\n').length * LINE.sign : 0,
    ].filter((height) => height > 0);
    return rows.reduce((sum, height) => sum + height, 0) * fontScale + TILE.gap * (rows.length - 1);
  };

  const drops: ((content: TileContent) => TileContent)[] = [
    (content) => ({ ...content, kind: false }),
    (content) => ({ ...content, titleLines: 1 }),
    (content) => ({ ...content, sign: null }),
    (content) => ({ ...content, room: false }),
  ];
  let content: TileContent = { kind: true, titleLines: 2, room: true, sign };
  for (const drop of drops) {
    if (used(content) <= inner) {
      break;
    }
    content = drop(content);
  }
  return content;
}

function fitSign(change: ChangeKind, width: number): string | null {
  const sign = SIGNS[change];
  if (sign.width + SLACK <= width) {
    return sign.label;
  }
  return sign.splitWidth + SLACK <= width ? sign.split : null;
}
