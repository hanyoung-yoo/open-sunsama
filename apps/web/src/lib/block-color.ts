import type { CSSProperties } from "react";
import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";
import { eventSurface } from "@/lib/event-response";

/** A block with no color of its own. */
export const DEFAULT_BLOCK_COLOR = "#3B82F6";
/** An event whose calendar has no color. */
export const DEFAULT_EVENT_COLOR = "#6B7280";

/** `#rrggbb` (or `#rgb`) as `rgba()`. Anything else passes through unchanged. */
export function hexToRgba(hex: string, alpha: number): string {
  let h = hex.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.replace(/./g, (c) => c + c);
  if (!/^[0-9a-f]{6}/i.test(h)) return hex;
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * The color the day view has always drawn: `block.color`, which
 * `useTimeBlocks` has already replaced with the task's channel color
 * (`withChannelBlockColors`), else blue.
 */
export function blockColor(block: Pick<TimeBlock, "color">): string {
  return block.color || DEFAULT_BLOCK_COLOR;
}

/** A block's tinted fill and edge, the same in every calendar view. */
export function blockSurface(block: Pick<TimeBlock, "color">): {
  backgroundColor: string;
  borderColor: string;
} {
  const color = blockColor(block);
  return { backgroundColor: hexToRgba(color, 0.15), borderColor: hexToRgba(color, 0.6) };
}

/** An event's calendar color. */
export function eventColor(event: Pick<CalendarEvent, "calendar">): string {
  return event.calendar?.color || DEFAULT_EVENT_COLOR;
}

/** A timed event chip's fill and edge, the same in every calendar view. */
export function eventChipSurface(
  event: Pick<CalendarEvent, "calendar" | "responseStatus">
): CSSProperties {
  const color = eventColor(event);
  return { ...eventSurface(event, color, hexToRgba(color, 0.2)), borderColor: color };
}
