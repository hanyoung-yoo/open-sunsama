import { describe, it, expect } from "vitest";
import type { Task } from "@open-sunsama/types";
import { drawerDayLabel, drawerSections, drawerTaskCount, UNDATED_LABEL } from "./drawer-tasks";

const task = (id: string, scheduledDate: string | null, extra: Partial<Task> = {}) =>
  ({ id, title: id, scheduledDate, completedAt: null, ...extra }) as unknown as Task;

describe("drawerDayLabel", () => {
  it("is a short Korean date with the weekday", () => {
    expect(drawerDayLabel("2026-12-03")).toBe("12월 3일 (목)");
  });
});

describe("drawerSections", () => {
  const datedTasks = [
    task("a", "2026-12-03"),
    task("b", "2026-12-03", { completedAt: new Date() }),
    task("c", "2026-12-03"),
    task("d", "2026-12-04"),
    task("e", "2026-12-09"),
  ];
  const undatedTasks = [task("u1", null), task("u2", null, { completedAt: new Date() })];

  it("lists every day on screen, not just the selected one", () => {
    // Regression: after swiping the 3-day view back a day (12/2–12/4) the
    // drawer showed 12/2 only ("0개") while 12/3 had open tasks on screen.
    const sections = drawerSections({
      days: ["2026-12-02", "2026-12-03", "2026-12-04"],
      datedTasks,
      undatedTasks,
      blockedTaskIds: new Set(),
    });
    expect(sections.map((s) => [s.label, s.tasks.map((t) => t.id)])).toEqual([
      ["12월 2일 (수)", []],
      ["12월 3일 (목)", ["a", "c"]],
      ["12월 4일 (금)", ["d"]],
      [UNDATED_LABEL, ["u1"]],
    ]);
    expect(drawerTaskCount(sections)).toBe(4);
  });

  it("leaves out done tasks and tasks that already have a block", () => {
    const sections = drawerSections({
      days: ["2026-12-03"],
      datedTasks,
      undatedTasks,
      blockedTaskIds: new Set(["a"]),
    });
    expect(sections[0]!.tasks.map((t) => t.id)).toEqual(["c"]);
  });

  it("puts undated tasks last, once each, and never dated ones", () => {
    const sections = drawerSections({
      days: ["2026-12-03"],
      datedTasks: [],
      undatedTasks: [task("u1", null), task("u1", null), task("x", "2026-12-03")],
      blockedTaskIds: new Set(),
    });
    expect(sections.at(-1)).toMatchObject({ date: null, label: UNDATED_LABEL });
    expect(sections.at(-1)!.tasks.map((t) => t.id)).toEqual(["u1"]);
  });
});
