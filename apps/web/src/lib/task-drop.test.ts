import { describe, expect, it } from "vitest";
import { dropSlotTimes, taskDropSlot } from "./task-drop";

const area = { left: 40, right: 400, top: 100, bottom: 700 };
// 60px per hour; the columns' 00:00 sits 500px above the viewport top.
const columns = [
  { day: "2026-12-03", left: 40, right: 160, top: -400 },
  { day: "2026-12-04", left: 160, right: 280, top: -400 },
  { day: "2026-12-05", left: 280, right: 400, top: -400 },
];
const base = { columns, area, hourHeight: 60, durationMins: 30 };

describe("taskDropSlot", () => {
  it("starts at the finger, snapped to 15 minutes", () => {
    // y=207 → 607px below 00:00 → 10:07 → 10:00.
    expect(taskDropSlot({ ...base, x: 100, y: 207 })).toEqual({
      day: "2026-12-03",
      startMin: 600,
      endMin: 630,
    });
    // 10:08 rounds up to 10:15.
    expect(taskDropSlot({ ...base, x: 100, y: 208 })?.startMin).toBe(615);
  });

  it("lands in the column under the finger", () => {
    expect(taskDropSlot({ ...base, x: 300, y: 207 })?.day).toBe("2026-12-05");
  });

  it("uses the task's estimate for the length", () => {
    expect(taskDropSlot({ ...base, durationMins: 90, x: 100, y: 207 })).toMatchObject({
      startMin: 600,
      endMin: 690,
    });
  });

  it("keeps the block inside the day", () => {
    const late = { ...base, columns: [{ ...columns[0]!, top: -1300 }] };
    expect(taskDropSlot({ ...late, durationMins: 60, x: 100, y: 690 })).toMatchObject({
      startMin: 23 * 60,
      endMin: 24 * 60,
    });
  });

  it("cancels off the visible timeline", () => {
    expect(taskDropSlot({ ...base, x: 20, y: 207 })).toBeNull(); // over the drawer side / gutter
    expect(taskDropSlot({ ...base, x: 100, y: 80 })).toBeNull(); // header
    expect(taskDropSlot({ ...base, x: 100, y: 750 })).toBeNull(); // bottom bar
    expect(taskDropSlot({ ...base, area: null, x: 100, y: 207 })).toBeNull();
  });
});

describe("dropSlotTimes", () => {
  it("turns the slot into local times", () => {
    expect(dropSlotTimes({ day: "2026-12-04", startMin: 600, endMin: 630 })).toEqual({
      start: new Date(2026, 11, 4, 10, 0),
      end: new Date(2026, 11, 4, 10, 30),
    });
  });
});
