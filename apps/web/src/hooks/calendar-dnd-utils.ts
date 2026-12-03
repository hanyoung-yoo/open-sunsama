import {
  addMinutes,
  setHours,
  setMinutes,
  differenceInMinutes,
  format,
} from "date-fns";
import type { TimeBlock } from "@open-sunsama/types";
import type { DropPreview } from "./calendar-dnd-types";
import { timePattern } from "@/lib/time-format";

/**
 * Constants for timeline calculations
 */
export const DEFAULT_HOUR_HEIGHT = 48; // pixels per hour (user-adjustable, see calendar-zoom)
export const SNAP_INTERVAL = 15; // minutes
export const MIN_BLOCK_DURATION = 15; // minimum duration in minutes
export const TIMELINE_START_HOUR = 0; // 00:00
export const TIMELINE_END_HOUR = 23; // 23:00

/**
 * Calculate time from Y position on timeline
 */
export function calculateTimeFromY(
  y: number,
  baseDate: Date,
  hourHeight: number
): Date {
  // Calculate hours and minutes from Y position
  const totalMinutes = (y / hourHeight) * 60;
  const hours = Math.floor(totalMinutes / 60) + TIMELINE_START_HOUR;
  const minutes = totalMinutes % 60;

  // Create date with calculated time
  let result = setHours(baseDate, Math.min(hours, 23));
  result = setMinutes(result, Math.min(Math.max(0, minutes), 59));

  return result;
}

/**
 * Calculate Y position from time
 */
export function calculateYFromTime(time: Date, hourHeight: number): number {
  const hours = time.getHours();
  const minutes = time.getMinutes();
  return ((hours - TIMELINE_START_HOUR) * 60 + minutes) * (hourHeight / 60);
}

/**
 * Minutes from midnight for a Y offset, snapped to SNAP_INTERVAL and
 * clamped to the day (0..1440).
 */
export function snapMinutesFromY(y: number, hourHeight: number): number {
  const clamped = Math.max(0, Math.min(24 * hourHeight, y));
  return Math.round(((clamped / hourHeight) * 60) / SNAP_INTERVAL) * SNAP_INTERVAL;
}

/**
 * Snap time to nearest interval
 */
export function snapToInterval(time: Date, intervalMinutes: number = SNAP_INTERVAL): Date {
  const minutes = time.getMinutes();
  const snappedMinutes = Math.round(minutes / intervalMinutes) * intervalMinutes;
  
  let result = setMinutes(time, snappedMinutes % 60);
  
  // Handle overflow to next hour
  if (snappedMinutes >= 60) {
    result = setHours(result, result.getHours() + Math.floor(snappedMinutes / 60));
    result = setMinutes(result, snappedMinutes % 60);
  }
  
  return result;
}

/**
 * Calculate drop preview for task being dragged to timeline
 */
export function calculateTaskDropPreview(
  y: number,
  baseDate: Date,
  durationMins: number,
  hourHeight: number
): DropPreview {
  const rawTime = calculateTimeFromY(y, baseDate, hourHeight);
  const startTime = snapToInterval(rawTime);
  const endTime = addMinutes(startTime, durationMins);

  const top = calculateYFromTime(startTime, hourHeight);
  const height = (durationMins / 60) * hourHeight;

  return { startTime, endTime, top, height };
}

/**
 * The lowest start-of-minute slot the timeline allows. Set to
 * (TIMELINE_END_HOUR + 1) so dragging an event to "midnight tomorrow"
 * is forbidden — without this clamp, dragging a 4h event past 23:00
 * silently produces an event that crosses midnight onto the next day,
 * persisting on a date the user wasn't viewing.
 */
const TIMELINE_END_MINUTE = (TIMELINE_END_HOUR + 1) * 60; // 24 * 60 = 1440

function minutesFromMidnight(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Calculate preview for moving a time block
 */
export function calculateMovePreview(
  deltaY: number,
  block: TimeBlock,
  baseDate: Date,
  hourHeight: number
): DropPreview {
  const originalDuration = differenceInMinutes(
    new Date(block.endTime),
    new Date(block.startTime)
  );

  const originalTop = calculateYFromTime(new Date(block.startTime), hourHeight);
  const newTop = Math.max(0, originalTop + deltaY);

  const rawStartTime = calculateTimeFromY(newTop, baseDate, hourHeight);
  let startTime = snapToInterval(rawStartTime);

  // Clamp the start so the entire event still fits inside the day.
  // Without this, a 4h event dragged past 20:00 would silently roll
  // onto the next day's date. Also detect snap-rolled-to-next-day
  // (snapToInterval(23:53) → tomorrow 00:00) and pull back to today.
  const sameDay =
    startTime.getDate() === baseDate.getDate() &&
    startTime.getMonth() === baseDate.getMonth() &&
    startTime.getFullYear() === baseDate.getFullYear();
  const startMins = minutesFromMidnight(startTime);
  const maxStartMins = TIMELINE_END_MINUTE - originalDuration;
  if (!sameDay || startMins > maxStartMins) {
    const startOfDayBase = new Date(
      baseDate.getFullYear(),
      baseDate.getMonth(),
      baseDate.getDate(),
      0,
      0,
      0,
      0
    );
    startTime = addMinutes(startOfDayBase, Math.max(0, maxStartMins));
  }
  const endTime = addMinutes(startTime, originalDuration);

  const top = calculateYFromTime(startTime, hourHeight);
  const height = (originalDuration / 60) * hourHeight;

  return { startTime, endTime, top, height };
}

/**
 * Calculate preview for resizing a time block
 */
export function calculateResizePreview(
  deltaY: number,
  block: TimeBlock,
  edge: "top" | "bottom",
  baseDate: Date,
  hourHeight: number
): DropPreview {
  const originalStart = new Date(block.startTime);
  const originalEnd = new Date(block.endTime);
  
  let startTime: Date;
  let endTime: Date;

  if (edge === "top") {
    const originalTop = calculateYFromTime(originalStart, hourHeight);
    const newTop = Math.max(0, originalTop + deltaY);
    const rawStartTime = calculateTimeFromY(newTop, baseDate, hourHeight);
    startTime = snapToInterval(rawStartTime);
    endTime = originalEnd;
    
    // Ensure minimum duration
    const duration = differenceInMinutes(endTime, startTime);
    if (duration < MIN_BLOCK_DURATION) {
      startTime = addMinutes(endTime, -MIN_BLOCK_DURATION);
    }
  } else {
    startTime = originalStart;
    const originalBottom = calculateYFromTime(originalEnd, hourHeight);
    const newBottom = originalBottom + deltaY;
    const rawEndTime = calculateTimeFromY(newBottom, baseDate, hourHeight);
    endTime = snapToInterval(rawEndTime);

    // Clamp end so it can't spill past midnight onto the next day.
    // `snapToInterval(23:53)` rolls to next-day 00:00, which the
    // previous clamp's recomputation would also produce — a no-op,
    // and `calculateYFromTime(00:00, hourHeight)` renders at top=0 (preview
    // collapses). Pull back to the last full slot of the day instead
    // (24:00 - SNAP_INTERVAL) so the preview stays visible. For an
    // event ending at literal midnight, use the detail sheet.
    const crossedMidnight =
      endTime.getDate() !== originalStart.getDate() ||
      endTime.getMonth() !== originalStart.getMonth() ||
      endTime.getFullYear() !== originalStart.getFullYear() ||
      minutesFromMidnight(endTime) > TIMELINE_END_MINUTE;
    if (crossedMidnight) {
      const lastSlotMins = TIMELINE_END_MINUTE - SNAP_INTERVAL;
      const startOfDayBase = new Date(
        baseDate.getFullYear(),
        baseDate.getMonth(),
        baseDate.getDate(),
        0,
        0,
        0,
        0
      );
      endTime = addMinutes(startOfDayBase, lastSlotMins);
    }

    // Ensure minimum duration
    const duration = differenceInMinutes(endTime, startTime);
    if (duration < MIN_BLOCK_DURATION) {
      endTime = addMinutes(startTime, MIN_BLOCK_DURATION);
    }
  }

  const top = calculateYFromTime(startTime, hourHeight);
  const height = Math.max(
    (MIN_BLOCK_DURATION / 60) * hourHeight,
    (differenceInMinutes(endTime, startTime) / 60) * hourHeight
  );

  return { startTime, endTime, top, height };
}

/**
 * Format time range for display
 */
export function formatTimeRange(start: Date, end: Date): string {
  return `${format(start, timePattern())} - ${format(end, timePattern())}`;
}
