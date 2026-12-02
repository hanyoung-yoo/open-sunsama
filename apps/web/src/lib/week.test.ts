import { describe, expect, it } from "vitest";
import type { Objective, Task } from "@open-sunsama/types";
import { objectiveProgress, remainingObjectiveMins, shiftWeek, weekDays, weekStartOf } from "./week";

const obj = (id: string, est: number | null, done = false) =>
  ({ id, timeEstimateMins: est, completedAt: done ? new Date() : null }) as unknown as Objective;
const task = (objectiveId: string, est: number | null, actual: number, done: boolean) =>
  ({ objectiveId, estimatedMins: est, actualMins: actual, completedAt: done ? new Date() : null }) as unknown as Task;

describe("week helpers", () => {
  it("finds the week start for Monday and Sunday weeks", () => {
    const thu = new Date(2026, 11, 3);
    expect(weekStartOf(thu, 1)).toBe("2026-11-30");
    expect(weekStartOf(thu, 0)).toBe("2026-11-29");
  });
  it("lists seven days and shifts weeks", () => {
    expect(weekDays("2026-11-30")).toHaveLength(7);
    expect(weekDays("2026-11-30")[6]).toBe("2026-12-06");
    expect(shiftWeek("2026-11-30", 1)).toBe("2026-12-07");
    expect(shiftWeek("2026-11-30", -1)).toBe("2026-11-23");
  });
});

describe("objective progress", () => {
  const tasks = [task("a", 60, 45, true), task("a", 30, 0, false), task("b", 20, 0, false)];
  const p = objectiveProgress([obj("a", 180), obj("b", null), obj("c", 60, true)], tasks);
  it("totals linked tasks", () => {
    expect(p[0]).toMatchObject({ plannedMins: 90, actualMins: 45, doneTasks: 1, unplannedMins: 90 });
    expect(p[1]).toMatchObject({ plannedMins: 20, unplannedMins: 0 });
  });
  it("counts remaining time on open objectives only", () => {
    // a: 180 estimate - 45 done = 135; b: 20 planned - 0 done = 20; c is complete.
    expect(remainingObjectiveMins(p)).toBe(155);
  });
});
