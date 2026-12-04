import { describe, expect, it } from "vitest";
import { format } from "date-fns";
import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";
import {
  getMonthDays,
  getMonthEventRange,
  getMonthDayEntries,
  readMobileCalendarMode,
  shiftMobileCalendarDate,
} from "./mobile-calendar-month";

const date = (day: number, hours = 0, minutes = 0) =>
  new Date(2026, 1, day, hours, minutes);
const key = (day: Date) => format(day, "yyyy-MM-dd");

function event(id: string, start: Date | string, end: Date | string, isAllDay = false) {
  return {
    id,
    title: id,
    startTime: new Date(start).toISOString(),
    endTime: new Date(end).toISOString(),
    isAllDay,
  } as CalendarEvent;
}

function block(id: string, startTime: Date, endTime: Date) {
  return { id, title: id, startTime, endTime } as TimeBlock;
}

describe("mobile calendar mode and dates", () => {
  it.each([
    [null, 1], ["1", 1], ["3", 3], ["7", 7], ["month", "month"], ["30", 1],
  ] as const)("reads the persisted value %s as %s", (value, mode) => {
    expect(readMobileCalendarMode(value)).toBe(mode);
  });

  it("pages by calendar months at month ends and across years", () => {
    const february = shiftMobileCalendarDate(new Date(2026, 0, 31), "month", 1);
    expect(key(february)).toBe("2026-02-01");
    expect(key(shiftMobileCalendarDate(february, "month", 1))).toBe("2026-03-01");
    expect(key(shiftMobileCalendarDate(new Date(2026, 0, 1), "month", -1))).toBe("2025-12-01");
    expect(key(shiftMobileCalendarDate(new Date(2026, 11, 31), "month", 1))).toBe("2027-01-01");
  });

  it.each([1, 3, 7] as const)("still pages by %i days in the timeline", (mode) => {
    expect(shiftMobileCalendarDate(date(14), mode, -1)).toEqual(date(14 - mode));
    expect(shiftMobileCalendarDate(date(14), mode, 1)).toEqual(date(14 + mode));
  });

  it("covers whole Monday–Sunday weeks including adjacent-month dates", () => {
    const days = getMonthDays(date(14));
    expect(days).toHaveLength(35);
    expect(days.map(key).filter((_, i) => i % 7 === 0)).toEqual([
      "2026-01-26", "2026-02-02", "2026-02-09", "2026-02-16", "2026-02-23",
    ]);
    expect(key(days.at(-1)!)).toBe("2026-03-01");
    expect(getMonthDays(new Date(2026, 2, 31))).toHaveLength(42);
  });

  it("fetches both UTC all-day dates and local timed instants at the padded edges", () => {
    const [from, to] = getMonthEventRange(new Date(2026, 0, 26), new Date(2026, 2, 1));
    expect(from).toBe(new Date(Math.min(
      Date.parse("2026-01-26T00:00:00.000Z"), new Date(2026, 0, 26).getTime(),
    )).toISOString());
    expect(to).toBe(new Date(Math.max(
      Date.parse("2026-03-01T23:59:59.999Z"), new Date(2026, 2, 1, 23, 59, 59, 999).getTime(),
    )).toISOString());
  });
});

describe("mobile month entries", () => {
  it("uses UTC dates and an exclusive end for multi-day all-day events", () => {
    const holiday = event("휴일", "2026-02-14T00:00:00Z", "2026-02-16T00:00:00Z", true);
    expect(getMonthDayEntries(date(13), [holiday], [])).toEqual([]);
    expect(getMonthDayEntries(date(14), [holiday], [])).toMatchObject([{ item: holiday, time: null }]);
    expect(getMonthDayEntries(date(15), [holiday], [])).toMatchObject([{ item: holiday, time: null }]);
    expect(getMonthDayEntries(date(16), [holiday], [])).toEqual([]);
  });

  it("uses local half-open days for timed events, including midnight boundaries", () => {
    const across = event("자정 통과", date(13, 23), date(14, 2));
    const endsAtMidnight = event("전날 일정", date(13, 22), date(14));
    const startsAtMidnight = event("다음날 일정", date(15), date(15, 1));
    const late = event("늦은 일정", new Date(2026, 1, 14, 23, 59, 59, 999), date(15));
    const events = [startsAtMidnight, endsAtMidnight, across, late];
    expect(getMonthDayEntries(date(14), events, [])).toMatchObject([
      { item: across, time: "23:00" }, { item: late, time: "23:59" },
    ]);
    expect(getMonthDayEntries(date(15), events, [])).toMatchObject([
      { item: startsAtMidnight, time: "00:00" },
    ]);
  });

  it("puts all-day entries first and interleaves events and blocks by local start", () => {
    const holiday = event("휴일", "2026-02-14T00:00:00Z", "2026-02-15T00:00:00Z", true);
    const meeting = event("회의", date(14, 9, 5), date(14, 10));
    const early = block("준비", date(14, 8, 5), date(14, 9));
    const late = block("정리", date(14, 18), date(14, 19));
    const previous = block("전날 블록", date(13, 23), date(14, 1));
    expect(getMonthDayEntries(date(14), [meeting, holiday], [late, previous, early])).toMatchObject([
      { kind: "event", item: holiday, time: null },
      { kind: "block", item: early, time: "08:05" },
      { kind: "event", item: meeting, time: "09:05" },
      { kind: "block", item: late, time: "18:00" },
    ]);
  });
});
