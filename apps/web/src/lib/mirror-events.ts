import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";

type MirrorEvent = Pick<CalendarEvent, "id"> &
  Partial<Pick<CalendarEvent, "calendarId" | "title" | "startTime">>;
type MirrorSource = Pick<TimeBlock, "externalEventId"> &
  Partial<Pick<TimeBlock, "calendarId" | "title" | "startTime" | "isDraft">>;

/** Minute precision: providers drop seconds, blocks never have them. */
function minuteOf(time: Date | string): number {
  return Math.floor(new Date(time).getTime() / 60000);
}

function signature(title: string, start: Date | string): string {
  return `${title.trim()}\u0000${minuteOf(start)}`;
}

/**
 * A confirmed block mirrors itself to the user's calendar
 * (`calendar-mirror`), and sync brings that event back. Drawing both puts an
 * event chip on top of the block, and a long press then grabs the chip,
 * which can only move. Drop the events a loaded block owns so the block is
 * the one thing at that time.
 *
 * An event is the block's when its id is the block's `externalEventId`, or
 * when it sits in the block's calendar with the block's title and start: a
 * sync racing the mirror's own insert can leave a second row for the same
 * provider event, which no block points at.
 */
export function withoutMirroredEvents<E extends MirrorEvent>(
  events: E[],
  blocks: ReadonlyArray<MirrorSource>
): E[] {
  const mirroredIds = new Set<string>();
  const mirroredSlots = new Map<string, string | null>();
  for (const block of blocks) {
    if (block.externalEventId) mirroredIds.add(block.externalEventId);
    if (block.externalEventId && !block.isDraft && block.title && block.startTime) {
      mirroredSlots.set(signature(block.title, block.startTime), block.calendarId ?? null);
    }
  }
  if (mirroredIds.size === 0) return events;
  const kept = events.filter((event) => {
    if (mirroredIds.has(event.id)) return false;
    if (!event.title || !event.startTime) return true;
    const key = signature(event.title, event.startTime);
    if (!mirroredSlots.has(key)) return true;
    const calendarId = mirroredSlots.get(key);
    return calendarId != null && event.calendarId != null && calendarId !== event.calendarId;
  });
  return kept.length === events.length ? events : kept;
}
