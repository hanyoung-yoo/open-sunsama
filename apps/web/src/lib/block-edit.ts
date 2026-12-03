/**
 * Pure rules for the mobile calendar's block edit mode, the Apple
 * Calendar-style selection a long press puts a time block in: what
 * selects and deselects it, where its handles resize it to, where a
 * duplicate goes and where the action bar sits. The DOM wiring lives in
 * `components/mobile/`.
 */

export const SNAP_MINUTES = 15;
/** Shortest block a handle can leave. */
export const MIN_BLOCK_MINUTES = 15;
const DAY_MINUTES = 24 * 60;

// --- Selection -------------------------------------------------------------

export type SelectionEvent =
  /** A long press on a block (it may already be dragging). */
  | { type: "long-press"; blockId: string }
  /** A tap on a block, with no drag. */
  | { type: "tap-block"; blockId: string }
  /** A touch that began anywhere outside the selection: an empty slot, the
   * header, the start of a scroll or a sideways swipe. */
  | { type: "touch-outside" }
  /** An action from the bar ran (confirm, duplicate, delete, detail). */
  | { type: "action-done" };

export interface SelectionResult {
  selectedId: string | null;
  /** Block whose detail sheet the tap opens, if any. */
  openDetail: string | null;
}

/**
 * Next selection. Without a selection a tap opens the block, as before;
 * a long press selects. With one, tapping the selected block opens it,
 * and every other touch only clears the selection.
 */
export function nextSelection(
  selectedId: string | null,
  event: SelectionEvent
): SelectionResult {
  switch (event.type) {
    case "long-press":
      return { selectedId: event.blockId, openDetail: null };
    case "tap-block":
      if (selectedId === null || selectedId === event.blockId) {
        return { selectedId: null, openDetail: event.blockId };
      }
      return { selectedId: null, openDetail: null };
    case "touch-outside":
    case "action-done":
      return { selectedId: null, openDetail: null };
  }
}

// --- Handle resize ---------------------------------------------------------

export type ResizeEdge = "start" | "end";

export function snapMinutes(minutes: number, step: number = SNAP_MINUTES): number {
  return Math.round(minutes / step) * step;
}

/**
 * A block's minutes from midnight after dragging one of its handles by
 * `deltaMinutes`. The moved edge snaps to 15 minutes, stays inside the
 * day and keeps the block at least 15 minutes long; the other edge stays.
 */
export function resizedRange(p: {
  startMin: number;
  endMin: number;
  edge: ResizeEdge;
  deltaMinutes: number;
}): { startMin: number; endMin: number } {
  if (p.edge === "start") {
    const latest = p.endMin - MIN_BLOCK_MINUTES;
    const next = snapMinutes(p.startMin + p.deltaMinutes);
    return { startMin: Math.max(0, Math.min(next, latest)), endMin: p.endMin };
  }
  const earliest = p.startMin + MIN_BLOCK_MINUTES;
  const next = snapMinutes(p.endMin + p.deltaMinutes);
  return { startMin: p.startMin, endMin: Math.min(DAY_MINUTES, Math.max(next, earliest)) };
}

// --- Duplicate -------------------------------------------------------------

export interface MinuteSpan {
  startMin: number;
  endMin: number;
}

/**
 * Start minute for a copy of `block`, as long as the original: the first
 * gap at or after the original's end that holds it without overlapping
 * any of `others`, starting on a 15-minute mark. Null when the rest of
 * the day has no such gap.
 */
export function duplicateStartMinutes(
  block: MinuteSpan,
  others: MinuteSpan[]
): number | null {
  const length = block.endMin - block.startMin;
  if (length <= 0) return null;
  const busy = [...others].sort((a, b) => a.startMin - b.startMin);
  let start = Math.ceil(block.endMin / SNAP_MINUTES) * SNAP_MINUTES;
  // Each pass either places the copy or jumps past one busy span.
  for (let guard = 0; guard <= busy.length; guard++) {
    if (start + length > DAY_MINUTES) return null;
    const clash = busy.find((b) => b.startMin < start + length && b.endMin > start);
    if (!clash) return start;
    start = Math.ceil(clash.endMin / SNAP_MINUTES) * SNAP_MINUTES;
  }
  return null;
}

// --- Action bar ------------------------------------------------------------

export const ACTION_BAR_HEIGHT = 40;
export const ACTION_BAR_GAP = 10;

/**
 * Where the floating action bar goes, in px from the top of the timeline
 * content: above the block when that is inside the visible part of the
 * timeline, otherwise below it. If neither fits it goes above, pinned to
 * the visible top, overlapping the block rather than leaving the screen.
 */
export function actionBarPlacement(p: {
  blockTop: number;
  blockBottom: number;
  scrollTop: number;
  viewportHeight: number;
  barHeight?: number;
  gap?: number;
}): { placement: "above" | "below"; top: number } {
  const barHeight = p.barHeight ?? ACTION_BAR_HEIGHT;
  const gap = p.gap ?? ACTION_BAR_GAP;
  const above = p.blockTop - gap - barHeight;
  if (above >= p.scrollTop) return { placement: "above", top: above };
  const below = p.blockBottom + gap;
  if (below + barHeight <= p.scrollTop + p.viewportHeight) {
    return { placement: "below", top: below };
  }
  return { placement: "above", top: p.scrollTop + gap };
}

// --- Views -----------------------------------------------------------------

/**
 * Which edit tools a day column of `columnWidthPx` gets. The handles need
 * a column wide enough for both corners' 32px targets and the block's own
 * grip in between; narrower columns (the week view) show only the bar,
 * which offers the day view for resizing.
 */
export const MIN_HANDLE_COLUMN_PX = 96;

export function showsResizeHandles(columnWidthPx: number): boolean {
  return columnWidthPx >= MIN_HANDLE_COLUMN_PX;
}
