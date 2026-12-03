import type { CalendarEvent } from "@open-sunsama/types";
import { duplicateStartMinutes, type MinuteSpan } from "./block-edit";

/**
 * Pure rules for the mobile calendar's edit mode on a synced calendar
 * event: the same long-press selection a time block gets (`block-edit`),
 * limited to what the event's calendar lets us write.
 */

/** Selection ids of events, kept apart from block ids in the shared selection. */
export const EVENT_SELECTION_PREFIX = "event:";

export function eventSelectionId(eventId: string): string {
  return `${EVENT_SELECTION_PREFIX}${eventId}`;
}

export function selectedEventId(selectionId: string | null): string | null {
  return selectionId?.startsWith(EVENT_SELECTION_PREFIX)
    ? selectionId.slice(EVENT_SELECTION_PREFIX.length)
    : null;
}

export interface EventEditTools {
  /** Long press, then drag the body or the handles. */
  edit: boolean;
  duplicate: boolean;
  remove: boolean;
}

const DETAIL_ONLY: EventEditTools = { edit: false, duplicate: false, remove: false };

/**
 * What the action bar offers for `event`. `상세` is always there.
 *
 * - A read-only calendar (or an all-day event, which lives in the banner):
 *   detail only.
 * - A repeating iCloud event: detail only. iCloud can't change one
 *   occurrence; a change rewrites the whole series, and the detail sheet
 *   is where that is said before saving.
 * - Any other editable event, a repeating Google / Outlook one included:
 *   everything. Those providers edit and delete the one occurrence, as
 *   the detail sheet's "반복 일정 · 이 일정만" says.
 */
export function eventEditTools(p: {
  readOnly: boolean;
  provider?: string;
  event: Pick<CalendarEvent, "isAllDay" | "recurringEventId" | "recurrenceRule">;
}): EventEditTools {
  if (p.readOnly || p.event.isAllDay) return DETAIL_ONLY;
  const recurring = !!(p.event.recurringEventId || p.event.recurrenceRule);
  if (recurring && p.provider === "icloud") return DETAIL_ONLY;
  return { edit: true, duplicate: true, remove: true };
}

/**
 * The patch a drag of an event's body or handle saves: its new instants,
 * with the device's time zone so the provider keeps local wall time.
 */
export function eventTimePatch(
  startTime: Date,
  endTime: Date,
  timeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone
) {
  return { startTime, endTime, timezone: timeZone };
}

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

function spanOf(start: Date, end: Date): MinuteSpan {
  const startMin = minutesOfDay(start);
  return { startMin, endMin: startMin + (end.getTime() - start.getTime()) / 60000 };
}

/**
 * Where a copy of `event` goes: as long as the original, in the first
 * free time after it that day (around `others`, the day's events and
 * blocks). Null when the rest of the day has no room.
 */
export function duplicateEventTimes(
  event: { startTime: Date | string; endTime: Date | string },
  others: ReadonlyArray<{ startTime: Date | string; endTime: Date | string }>
): { startTime: Date; endTime: Date } | null {
  const start = new Date(event.startTime);
  const end = new Date(event.endTime);
  const startMin = duplicateStartMinutes(
    spanOf(start, end),
    others.map((o) => spanOf(new Date(o.startTime), new Date(o.endTime)))
  );
  if (startMin === null) return null;
  const copyStart = new Date(start);
  copyStart.setHours(0, startMin, 0, 0);
  return {
    startTime: copyStart,
    endTime: new Date(copyStart.getTime() + (end.getTime() - start.getTime())),
  };
}
