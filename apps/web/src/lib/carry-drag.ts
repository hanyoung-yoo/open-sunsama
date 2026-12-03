/**
 * Carrying a dragged item to another period: one finger holds a block or
 * a calendar event, a second finger swipes the pager, and the item
 * follows its finger onto the new page (see useSwipePager).
 *
 * The item must stay mounted while carried: iOS sends a touch's events to
 * the element it began on, and once that element is removed the drag's
 * document listeners hear nothing more. So the page keeps rendering the
 * item (hidden) where it started even when the new period doesn't load it.
 */

export type CarryDragMode = "move" | "resize-start" | "resize-end";

export interface CarryDragState {
  /** `block:<id>` for a time block, the event's own id for an event. */
  eventId: string;
  mode: CarryDragMode;
  /** The finger doing the drag (Touch.identifier). */
  touchId: number;
}

/**
 * The finger whose drag a second finger may carry across pages, or null.
 * Only moves (a resize stays on its day), and only items `isCarryable`
 * allows: blocks, and events whose calendar lets them be edited — the same
 * rule that decides whether an event drags at all.
 */
export function carryTouch(
  drag: CarryDragState | null,
  isCarryable: (dragId: string) => boolean
): number | null {
  if (!drag || drag.mode !== "move" || !isCarryable(drag.eventId)) return null;
  return drag.touchId;
}

export interface Carried<T> {
  item: T;
  /** Index of the day column it started in (0 in the day view). */
  column: number;
}

/**
 * The item to keep mounted for the drag `dragId`. While it's on the page
 * (`live`, found in `column`), that copy; once the page moved on, the one
 * remembered before; nothing when no drag or another item's.
 */
export function nextCarried<T extends { id: string }>(
  prev: Carried<T> | null,
  dragId: string | null,
  live: T | undefined,
  column: number
): Carried<T> | null {
  if (!dragId) return null;
  if (live && column >= 0) {
    return prev && prev.item === live && prev.column === column
      ? prev
      : { item: live, column };
  }
  return prev && prev.item.id === dragId ? prev : null;
}

/** `items` plus the carried item when it belongs in `column` and is missing. */
export function withCarried<T extends { id: string }>(
  items: T[],
  carried: Carried<T> | null,
  column: number
): T[] {
  if (!carried || carried.column !== column) return items;
  if (items.some((i) => i.id === carried.item.id)) return items;
  return [...items, carried.item];
}

/**
 * One cached event range after an event moved: the event updated where
 * the range holds it, and added where the range doesn't but now covers it
 * (an event carried to another week shows up there at once, before the
 * refetch). `from` / `to` are the range's ISO bounds.
 */
export function placeMovedEvent<T extends { id: string; startTime: unknown; endTime: unknown }>(
  list: T[],
  moved: T,
  from: string,
  to: string
): T[] {
  if (list.some((e) => e.id === moved.id)) {
    return list.map((e) => (e.id === moved.id ? moved : e));
  }
  const start = new Date(moved.startTime as string).getTime();
  const end = new Date(moved.endTime as string).getTime();
  const rangeStart = new Date(from).getTime();
  const rangeEnd = new Date(to).getTime();
  if (Number.isNaN(rangeStart) || Number.isNaN(rangeEnd)) return list;
  return start < rangeEnd && end > rangeStart ? [...list, moved] : list;
}
