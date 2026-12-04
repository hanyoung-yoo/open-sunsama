import {
  addDays,
  addMonths,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";
import { dayKey } from "./mobile-drag";
import { shiftDateBySwipe, type SwipeDirection } from "./swipe-nav";

export type MobileCalendarMode = 1 | 3 | 7 | "month";

export function readMobileCalendarMode(stored: string | null): MobileCalendarMode {
  if (stored === "month") return stored;
  const days = Number(stored);
  return days === 3 || days === 7 ? days : 1;
}

export function shiftMobileCalendarDate(
  date: Date,
  mode: MobileCalendarMode,
  direction: SwipeDirection
): Date {
  if (mode !== "month") return shiftDateBySwipe(date, mode, direction);
  return direction === 0 ? date : addMonths(startOfMonth(date), direction);
}

export function getMonthDays(month: Date): Date[] {
  return eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
}

/** Cover both local timed instants and UTC all-day dates in the ISO query. */
export function getMonthEventRange(first: Date, last: Date): [string, string] {
  const utcStart = Date.parse(`${dayKey(first)}T00:00:00.000Z`);
  const utcEnd = Date.parse(`${dayKey(last)}T23:59:59.999Z`);
  return [
    new Date(Math.min(startOfDay(first).getTime(), utcStart)).toISOString(),
    new Date(Math.max(endOfDay(last).getTime(), utcEnd)).toISOString(),
  ];
}

type MonthEntryItem =
  | { kind: "event"; item: CalendarEvent }
  | { kind: "block"; item: TimeBlock };

export function getMonthDayEntries(
  day: Date,
  events: CalendarEvent[],
  blocks: TimeBlock[]
): (MonthEntryItem & { time: string | null })[] {
  const key = dayKey(day);
  const startOfCell = startOfDay(day);
  const endOfCell = addDays(startOfCell, 1);
  const allDay: { kind: "event"; item: CalendarEvent; time: null }[] = [];
  const timed: (MonthEntryItem & { start: Date })[] = [];

  for (const event of events) {
    const start = new Date(event.startTime);
    const end = new Date(event.endTime);
    if (event.isAllDay) {
      const first = start.toISOString().slice(0, 10);
      const afterLast = end.toISOString().slice(0, 10);
      if (first <= key && key < afterLast) {
        allDay.push({ kind: "event", item: event, time: null });
      }
    } else if (start < endOfCell && end > startOfCell) {
      timed.push({ kind: "event", item: event, start });
    }
  }

  // Blocks belong to their start date, as in the day timeline and desktop month.
  for (const block of blocks) {
    const start = new Date(block.startTime);
    if (isSameDay(start, day)) timed.push({ kind: "block", item: block, start });
  }

  timed.sort((a, b) => a.start.getTime() - b.start.getTime());
  return [...allDay, ...timed.map(({ start, ...entry }) => ({
    ...entry,
    time: format(start, "HH:mm"),
  }))];
}
