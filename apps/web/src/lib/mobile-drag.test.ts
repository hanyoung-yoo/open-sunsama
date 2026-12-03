import { describe, expect, it } from "vitest";
import {
  columnIndexAtX,
  dayKey,
  edgeScrollDelta,
  parseDayKey,
} from "./mobile-drag";
import {
  atDayMinutes,
  movedBlockStartMinutes,
  movedBlockTopPx,
} from "./calendar-drag";

describe("edgeScrollDelta", () => {
  it("leaves the timeline alone away from the edges", () => {
    expect(edgeScrollDelta(300, 100, 700)).toBe(0);
  });

  it("scrolls up near the top and down near the bottom", () => {
    expect(edgeScrollDelta(110, 100, 700)).toBeLessThan(0);
    expect(edgeScrollDelta(690, 100, 700)).toBeGreaterThan(0);
  });

  it("speeds up deeper in the zone, capped at the max", () => {
    const shallow = edgeScrollDelta(690, 100, 700);
    const deep = edgeScrollDelta(699, 100, 700);
    expect(deep).toBeGreaterThan(shallow);
    expect(edgeScrollDelta(900, 100, 700)).toBe(14);
    expect(edgeScrollDelta(-50, 100, 700)).toBe(-14);
  });

  it("does nothing in a viewport too short for two zones", () => {
    expect(edgeScrollDelta(105, 100, 180)).toBe(0);
  });
});

describe("day keys", () => {
  it("round-trips a local date", () => {
    const day = new Date(2026, 11, 3);
    expect(dayKey(day)).toBe("2026-12-03");
    expect(parseDayKey("2026-12-03")?.getTime()).toBe(day.getTime());
  });

  it("rejects anything else", () => {
    expect(parseDayKey(null)).toBeNull();
    expect(parseDayKey("2026-12-3")).toBeNull();
  });
});

describe("columnIndexAtX", () => {
  // Week view: a 40px hour gutter, then seven 50px columns.
  const columns = Array.from({ length: 7 }, (_, i) => ({
    left: 40 + i * 50,
    right: 90 + i * 50,
  }));

  it("finds the column under the finger", () => {
    expect(columnIndexAtX(columns, 45)).toBe(0);
    expect(columnIndexAtX(columns, 90)).toBe(1);
    expect(columnIndexAtX(columns, 389)).toBe(6);
  });

  it("clamps the gutter and the screen edge to the outer columns", () => {
    expect(columnIndexAtX(columns, 10)).toBe(0);
    expect(columnIndexAtX(columns, 500)).toBe(6);
  });

  it("is -1 with no columns", () => {
    expect(columnIndexAtX([], 10)).toBe(-1);
  });
});

describe("a touch-dragged block lands where the finger lets go", () => {
  const hourHeight = 60;

  it("moves down by the finger's travel, snapped to 15 minutes", () => {
    // 09:00 block, grabbed 20px into it, column top at 100 on screen.
    const top = movedBlockTopPx({
      startClientY: 100 + 9 * hourHeight + 20,
      startColumnTop: 100,
      clientY: 100 + 9 * hourHeight + 20 + 92,
      columnTop: 100,
      initialTopPx: 9 * hourHeight,
    });
    expect(movedBlockStartMinutes(top, hourHeight, 30)).toBe(9 * 60 + 90);
  });

  it("follows the column when edge scrolling moves it (no scrollTop added)", () => {
    // The finger stays still while the timeline scrolls 120px down:
    // the column's top moves up 120px and the block moves 2 hours later.
    const top = movedBlockTopPx({
      startClientY: 400,
      startColumnTop: -200,
      clientY: 400,
      columnTop: -320,
      initialTopPx: 10 * hourHeight,
    });
    expect(movedBlockStartMinutes(top, hourHeight, 60)).toBe(12 * 60);
  });

  it("keeps a cross-day drop on the new column's day", () => {
    const day = parseDayKey("2026-12-05")!;
    expect(atDayMinutes(day, 13 * 60 + 15)).toEqual(
      new Date(2026, 11, 5, 13, 15)
    );
  });
});
