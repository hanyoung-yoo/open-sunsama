/**
 * Pure helpers for the mobile calendar's long-press drag (1-day, 3-day and
 * week views). The DOM wiring lives in `use-mobile-touch-drag.ts`.
 */

/** Distance (px) from a scroll viewport's top or bottom edge that scrolls it. */
export const EDGE_SCROLL_ZONE = 48;
/** Fastest edge scroll, in px per animation frame. */
export const EDGE_SCROLL_MAX_SPEED = 14;

/**
 * Pixels to scroll the timeline this frame while a finger holds a dragged
 * block near the viewport's edge: negative scrolls up, positive scrolls
 * down, 0 leaves it. The speed grows the deeper the finger is in the zone.
 */
export function edgeScrollDelta(
  clientY: number,
  viewportTop: number,
  viewportBottom: number,
  zone: number = EDGE_SCROLL_ZONE,
  maxSpeed: number = EDGE_SCROLL_MAX_SPEED
): number {
  if (viewportBottom - viewportTop <= zone * 2) return 0;
  const fromTop = clientY - viewportTop;
  if (fromTop < zone) {
    const depth = Math.min(1, (zone - fromTop) / zone);
    return -Math.ceil(depth * maxSpeed);
  }
  const fromBottom = viewportBottom - clientY;
  if (fromBottom < zone) {
    const depth = Math.min(1, (zone - fromBottom) / zone);
    return Math.ceil(depth * maxSpeed);
  }
  return 0;
}

/** `yyyy-MM-dd` for a local date, the key day columns carry in `data-day`. */
export function dayKey(day: Date): string {
  const m = String(day.getMonth() + 1).padStart(2, "0");
  const d = String(day.getDate()).padStart(2, "0");
  return `${day.getFullYear()}-${m}-${d}`;
}

/** Local midnight of a `yyyy-MM-dd` key; null for anything else. */
export function parseDayKey(key: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? "");
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export interface ColumnSpan {
  left: number;
  right: number;
}

/**
 * Index of the day column a finger at `clientX` is over. A finger past the
 * first or last column (the hour gutter, the screen edge) counts as that
 * outer column, so a block can always reach the first and last day.
 * -1 only when there are no columns.
 */
export function columnIndexAtX(columns: ColumnSpan[], clientX: number): number {
  if (columns.length === 0) return -1;
  for (let i = 0; i < columns.length; i++) {
    const c = columns[i]!;
    if (clientX >= c.left && clientX < c.right) return i;
  }
  return clientX < columns[0]!.left ? 0 : columns.length - 1;
}
