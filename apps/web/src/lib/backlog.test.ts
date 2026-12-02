import { describe, expect, it } from "vitest";
import type { Task } from "@open-sunsama/types";
import {
  dueLabel,
  dueState,
  groupByFolder,
  groupByHorizon,
  isSnoozed,
  snoozeDate,
  sortByDue,
} from "./backlog";

const t = (o: Partial<Task>): Task =>
  ({ id: "x", position: 0, timeHorizon: "none", backlogFolderId: null, dueDate: null, snoozeUntil: null, ...o }) as Task;

describe("backlog helpers", () => {
  it("hides tasks until the snooze date arrives", () => {
    expect(isSnoozed(t({ snoozeUntil: "2026-12-05" }), "2026-12-04")).toBe(true);
    expect(isSnoozed(t({ snoozeUntil: "2026-12-05" }), "2026-12-05")).toBe(false);
    expect(isSnoozed(t({}), "2026-12-05")).toBe(false);
  });
  it("computes snooze dates", () => {
    expect(snoozeDate("day", "2026-12-31")).toBe("2027-01-01");
    expect(snoozeDate("week", "2026-12-03")).toBe("2026-12-10");
  });
  it("classifies due dates", () => {
    expect(dueState("2026-12-02", "2026-12-03")).toBe("overdue");
    expect(dueState("2026-12-03", "2026-12-03")).toBe("today");
    expect(dueState("2026-12-05", "2026-12-03")).toBe("soon");
    expect(dueState("2026-12-20", "2026-12-03")).toBe("later");
    expect(dueLabel("2026-12-01", "2026-12-03")).toBe("2d overdue");
    expect(dueLabel("2026-12-04", "2026-12-03")).toBe("Due tomorrow");
  });
  it("groups by horizon in order and drops empty groups", () => {
    const g = groupByHorizon([
      t({ id: "a", timeHorizon: "someday" }),
      t({ id: "b", timeHorizon: "this_week" }),
      t({ id: "c" }),
    ]);
    expect(g.map((x) => x.key)).toEqual(["this_week", "someday", "none"]);
  });
  it("groups by folder, keeping empty folders and orphans in 'none'", () => {
    const g = groupByFolder(
      [t({ id: "a", backlogFolderId: "f1" }), t({ id: "b", backlogFolderId: "gone" }), t({ id: "c" })],
      [{ id: "f1", name: "A" }, { id: "f2", name: "B" }]
    );
    expect(g.map((x) => [x.key, x.tasks.length])).toEqual([["f1", 1], ["f2", 0], ["none", 2]]);
  });
  it("sorts by due date with undated last", () => {
    const s = sortByDue([t({ id: "n" }), t({ id: "late", dueDate: "2026-12-09" }), t({ id: "soon", dueDate: "2026-12-04" })]);
    expect(s.map((x) => x.id)).toEqual(["soon", "late", "n"]);
  });
});
