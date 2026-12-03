/**
 * Where a dragged calendar block lands.
 *
 * Every Y here is measured from the top of a day column, whose
 * `getBoundingClientRect().top` already moves with the scroll viewport
 * around it. So a viewport `clientY` minus a column top is the Y inside
 * the column's content at any scroll position: no scrollTop is ever added.
 */

const SNAP_MINUTES = 15;
const DAY_MINUTES = 24 * 60;

/**
 * The new top edge of a block being moved, in px from the top of the
 * column under the cursor. The cursor keeps its grip on the block: the
 * distance between the grab point and the block's top at drag start is
 * preserved.
 *
 * @param startClientY  cursor Y when the drag started
 * @param startColumnTop  origin column's top at drag start
 * @param clientY  cursor Y now
 * @param columnTop  top of the column under the cursor, read now
 * @param initialTopPx  block's top in its column at drag start
 */
export function movedBlockTopPx(p: {
  startClientY: number;
  startColumnTop: number;
  clientY: number;
  columnTop: number;
  initialTopPx: number;
}): number {
  const grabOffset = p.startClientY - p.startColumnTop - p.initialTopPx;
  return p.clientY - p.columnTop - grabOffset;
}

/**
 * Start minute (from midnight) for a moved block whose top is at
 * `topPx`: snapped to 15 minutes and kept inside the day so the whole
 * block still fits before midnight.
 */
export function movedBlockStartMinutes(
  topPx: number,
  hourHeight: number,
  durationMins: number
): number {
  const raw = (topPx / hourHeight) * 60;
  const snapped = Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES;
  const maxStart = Math.max(0, DAY_MINUTES - durationMins);
  return Math.min(Math.max(0, snapped), maxStart);
}

/** `day` at `minutes` past midnight, local wall-clock time. */
export function atDayMinutes(day: Date, minutes: number): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
}

/**
 * Height in px of each resize edge on a week/3-day block that is
 * `blockHeightPx` tall. A quarter-hour block is about 16px, so a 4px
 * edge was too thin to catch; edges grow with the block, up to 8px,
 * and always leave at least a third of it in the middle for moving.
 */
export function resizeEdgePx(blockHeightPx: number): number {
  return Math.min(8, Math.max(4, Math.round(blockHeightPx * 0.3)));
}
