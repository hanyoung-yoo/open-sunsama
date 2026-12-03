import { columnIndexAtX, parseDayKey } from "@/lib/mobile-drag";
import { SNAP_INTERVAL } from "@/hooks/calendar-dnd-utils";

/** A task without an estimate becomes a block this long, as on desktop. */
export const DEFAULT_TASK_BLOCK_MINS = 30;

/** A day column on screen: its `data-day` and where its 00:00 is. */
export interface DropColumn {
  day: string;
  left: number;
  right: number;
  /** The column's top in client coordinates; it moves with scrolling. */
  top: number;
}

/** The visible part of the timeline (its scroll viewport). */
export interface DropArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface DropSlot {
  day: string;
  startMin: number;
  endMin: number;
}

/**
 * Where a task dragged out of the mobile drawer would land: the day column
 * under the finger, starting at the finger's height snapped to 15 minutes,
 * kept inside the day. Null off the visible timeline, where letting go
 * cancels the drag.
 */
export function taskDropSlot(p: {
  x: number;
  y: number;
  columns: readonly DropColumn[];
  area: DropArea | null;
  hourHeight: number;
  durationMins: number;
}): DropSlot | null {
  const { area } = p;
  if (!area || p.columns.length === 0) return null;
  if (p.x < area.left || p.x > area.right || p.y < area.top || p.y > area.bottom) return null;
  const column = p.columns[columnIndexAtX([...p.columns], p.x)];
  if (!column) return null;
  const duration = Math.min(24 * 60, Math.max(SNAP_INTERVAL, p.durationMins));
  const raw = ((p.y - column.top) / p.hourHeight) * 60;
  const snapped = Math.round(raw / SNAP_INTERVAL) * SNAP_INTERVAL;
  const startMin = Math.max(0, Math.min(24 * 60 - duration, snapped));
  return { day: column.day, startMin, endMin: startMin + duration };
}

/** The slot as real times. */
export function dropSlotTimes(slot: DropSlot): { start: Date; end: Date } | null {
  const day = parseDayKey(slot.day);
  if (!day) return null;
  const at = (min: number) =>
    new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min);
  return { start: at(slot.startMin), end: at(slot.endMin) };
}
