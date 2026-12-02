import { describe, expect, it } from "vitest";
import { blockInterval } from "./calendar-mirror";

describe("blockInterval", () => {
  it("turns a local date and HH:MM into instants", () => {
    const { start, end } = blockInterval({ date: "2026-12-03", startTime: "09:30", endTime: "10:15" });
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(3);
    expect([start.getHours(), start.getMinutes()]).toEqual([9, 30]);
    expect((end.getTime() - start.getTime()) / 60000).toBe(45);
  });
  it("accepts a full timestamp for the date", () => {
    const { start } = blockInterval({ date: "2026-12-03T00:00:00.000Z", startTime: "08:00", endTime: "09:00" });
    expect(start.getDate()).toBe(3);
  });
});
