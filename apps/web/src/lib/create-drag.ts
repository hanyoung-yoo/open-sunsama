/**
 * Long-press on an empty part of the mobile timeline, then drag: a new
 * block grows from the press point with the finger, snapped to 15
 * minutes. The DOM side lives in `components/mobile/use-mobile-create-drag.ts`.
 *
 * All minutes here count from local midnight of the column's day. Y values
 * are measured from a day column's `getBoundingClientRect().top`, which
 * already moves with the scroll viewport: no scrollTop is ever added.
 */

export const CREATE_SNAP_MINUTES = 15;
/** A press that is let go without dragging makes a block this long. */
export const CREATE_DEFAULT_MINUTES = 60;
const DAY_MINUTES = 24 * 60;

/** Minutes past midnight at `clientY` in a column whose top is `columnTop`. */
export function minuteAtY(p: {
  clientY: number;
  columnTop: number;
  hourHeight: number;
  /** First hour the column draws (TIMELINE_START_HOUR). */
  startHour: number;
}): number {
  return ((p.clientY - p.columnTop) / p.hourHeight) * 60 + p.startHour * 60;
}

export interface CreateRange {
  startMin: number;
  endMin: number;
}

/** The 15-minute slot a press lands in: its start, kept inside the day. */
export function createAnchor(pressMin: number): number {
  const slot = Math.floor(pressMin / CREATE_SNAP_MINUTES) * CREATE_SNAP_MINUTES;
  return Math.min(Math.max(0, slot), DAY_MINUTES - CREATE_SNAP_MINUTES);
}

/**
 * The block a create-drag would make now.
 *
 * Until the finger leaves the anchor's slot the block is the default hour
 * (as a long press in Apple Calendar). Once it has, the block spans from
 * the anchor slot to the finger: dragging down stretches the end, dragging
 * up moves the start above the anchor and keeps the anchor slot covered.
 * Never shorter than one slot, never past midnight.
 */
export function createDragRange(p: {
  anchorMin: number;
  fingerMin: number;
  /** The finger has left the anchor slot at least once. */
  stretched: boolean;
}): CreateRange {
  const anchor = createAnchor(p.anchorMin);
  if (!p.stretched) {
    return {
      startMin: anchor,
      endMin: Math.min(DAY_MINUTES, anchor + CREATE_DEFAULT_MINUTES),
    };
  }
  const finger =
    Math.round(p.fingerMin / CREATE_SNAP_MINUTES) * CREATE_SNAP_MINUTES;
  const clamped = Math.min(Math.max(0, finger), DAY_MINUTES);
  if (clamped > anchor) {
    return {
      startMin: anchor,
      endMin: Math.max(clamped, anchor + CREATE_SNAP_MINUTES),
    };
  }
  return { startMin: clamped, endMin: anchor + CREATE_SNAP_MINUTES };
}

/** True once the finger is in another 15-minute slot than the press. */
export function leftAnchorSlot(anchorMin: number, fingerMin: number): boolean {
  return createAnchor(fingerMin) !== createAnchor(anchorMin);
}
