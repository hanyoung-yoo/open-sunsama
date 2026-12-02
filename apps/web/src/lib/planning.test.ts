import { describe, expect, it } from "vitest";
import type { Channel } from "@open-sunsama/types";
import {
  autoFill,
  availableMins,
  buildPlanText,
  freeSlots,
  mergeIntervals,
  workingWindow,
} from "./planning";

describe("workingWindow", () => {
  it("falls back to the single work hours range", () => {
    expect(workingWindow(2, { workStartHour: 8, workEndHour: 16 })).toEqual({ start: 480, end: 960 });
    expect(workingWindow(2, null)).toEqual({ start: 540, end: 1080 });
  });
  it("uses per-day hours and treats missing days as off", () => {
    const prefs = { workingHours: { "1": { start: "10:00", end: "14:30" } } };
    expect(workingWindow(1, prefs)).toEqual({ start: 600, end: 870 });
    expect(workingWindow(0, prefs)).toBeNull();
  });
});

describe("free time", () => {
  const win = { start: 540, end: 1080 };
  it("merges overlaps and clips to the window", () => {
    expect(
      mergeIntervals([{ start: 500, end: 600 }, { start: 580, end: 660 }, { start: 1100, end: 1200 }], win)
    ).toEqual([{ start: 540, end: 660 }]);
  });
  it("finds gaps between busy blocks", () => {
    expect(freeSlots(win, [{ start: 600, end: 660 }, { start: 900, end: 1000 }])).toEqual([
      { start: 540, end: 600 },
      { start: 660, end: 900 },
      { start: 1000, end: 1080 },
    ]);
  });
  it("sums available minutes; a day off has none", () => {
    expect(availableMins(win, [{ start: 600, end: 720 }])).toBe(420);
    expect(availableMins(null, [])).toBe(0);
  });
});

describe("autoFill", () => {
  it("places tasks in order into the gaps and reports what did not fit", () => {
    const slots = [{ start: 540, end: 600 }, { start: 660, end: 780 }];
    const { placed, unplaced } = autoFill(
      [
        { id: "a", mins: 30 },
        { id: "b", mins: 45 },
        { id: "skip", mins: null },
        { id: "c", mins: 60 },
        { id: "d", mins: 30 },
      ],
      slots
    );
    expect(placed).toEqual([
      { taskId: "a", start: 540, end: 570 },
      { taskId: "b", start: 660, end: 705 },
      { taskId: "c", start: 705, end: 765 },
    ]);
    expect(unplaced).toEqual(["d"]);
  });
  it("does not place before the cutoff", () => {
    const { placed } = autoFill([{ id: "a", mins: 30 }], [{ start: 540, end: 1080 }], 600);
    expect(placed[0]).toEqual({ taskId: "a", start: 600, end: 630 });
  });
});

describe("buildPlanText", () => {
  const ch = (id: string, name: string, position: number) =>
    [id, { id, name, position } as Channel] as const;
  const channels = new Map([ch("w", "Work", 1), ch("h", "Home", 0)]);
  it("groups by channel in channel order with totals", () => {
    const text = buildPlanText(
      "Dec 3",
      [
        { title: "Report", estimatedMins: 90, channelId: "w" },
        { title: "Laundry", estimatedMins: 30, channelId: "h" },
        { title: "Misc", estimatedMins: null, channelId: null },
      ],
      channels
    );
    expect(text).toBe(
      "Plan for Dec 3\n\n#Home\n- Laundry (30m)\n\n#Work\n- Report (1h 30m)\n\nNo channel\n- Misc\n\nTotal: 2h"
    );
  });
});
