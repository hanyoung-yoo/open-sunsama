import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";

/**
 * A confirmed block mirrors itself to the user's calendar
 * (`calendar-mirror`), and sync brings that event back. Drawing both puts an
 * event chip on top of the block, and a long press then grabs the chip,
 * which can only move. Drop the events a loaded block owns so the block is
 * the one thing at that time.
 */
export function withoutMirroredEvents<E extends Pick<CalendarEvent, "id">>(
  events: E[],
  blocks: ReadonlyArray<Pick<TimeBlock, "externalEventId">>
): E[] {
  const mirrored = new Set<string>();
  for (const block of blocks) {
    if (block.externalEventId) mirrored.add(block.externalEventId);
  }
  if (mirrored.size === 0) return events;
  const kept = events.filter((event) => !mirrored.has(event.id));
  return kept.length === events.length ? events : kept;
}
