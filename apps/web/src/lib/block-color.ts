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

/**
 * A block's fill. Blocks are things you do, so they are filled solid
 * enough to stand apart from events (a colored bar on a pale tint):
 * 32% of their color over the background, with a thin edge all round. A draft keeps the pale
 * tint so its dashed outline reads as "not yet".
 */
export function blockSurface(block: Pick<TimeBlock, "color" | "isDraft">): CSSProperties {
  const color = blockColor(block);
  if (block.isDraft) {
    return { backgroundColor: hexToRgba(color, 0.15), borderColor: hexToRgba(color, 0.6) };
  }
  return {
    // Opaque (mixed with the page background), so an event underneath
    // can't show through and the text contrast is the same everywhere.
    backgroundColor: `color-mix(in srgb, ${color} 32%, hsl(var(--background)))`,
    // Shorthand on purpose: it replaces a view's left-bar border width.
    border: `1px solid ${hexToRgba(color, 0.45)}`,
  };
}

/** The ◯ before a block's title: a confirmed block that belongs to a task. */
export function showsCheckCircle(block: Pick<TimeBlock, "taskId" | "isDraft">): boolean {
  return !!block.taskId && !block.isDraft;
}

/** The block's task is done. */
export function blockTaskDone(block: object): boolean {
  const task = (block as { task?: { completedAt?: unknown } | null }).task;
  return !!task?.completedAt;
}

/** An event's calendar color. */
export function eventColor(event: Pick<CalendarEvent, "calendar">): string {
  return event.calendar?.color || DEFAULT_EVENT_COLOR;
}

/**
 * An event chip, the same in every view: a 3px bar in the calendar's color
 * on a pale tint of it, no other border. An unanswered invitation is drawn
 * hollow (`eventSurface`) and keeps the bar.
 */
export function eventChipSurface(
  event: Pick<CalendarEvent, "calendar" | "responseStatus">
): CSSProperties {
  const color = eventColor(event);
  return {
    ...eventSurface(event, color, hexToRgba(color, 0.12)),
    border: "none",
    borderLeft: `3px solid ${color}`,
  };
}
