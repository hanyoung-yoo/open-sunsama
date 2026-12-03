import { describe, expect, it } from "vitest";
import { barScale, barTicks, compareToEstimate, minsByTask, retroAction, totalMins } from "./shutdown";

const s = (taskId: string, a: string, b: string) => ({ taskId, startedAt: a, endedAt: b });

describe("shutdown helpers", () => {
  const sessions = [
    s("a", "2026-12-02T09:00:00Z", "2026-12-02T09:45:00Z"),
    s("b", "2026-12-02T10:00:00Z", "2026-12-02T10:30:00Z"),
    s("a", "2026-12-02T11:00:00Z", "2026-12-02T11:15:00Z"),
  ];
  it("sums minutes per task and in total", () => {
    expect(minsByTask(sessions).get("a")).toBe(60);
    expect(minsByTask(sessions).get("b")).toBe(30);
    expect(totalMins(sessions)).toBe(90);
  });
  it("scales the bar to 8h, growing in 2h steps", () => {
    expect(barScale(300)).toBe(480);
    expect(barScale(481)).toBe(600);
    expect(barTicks(480)).toEqual([360, 480]);
    expect(barTicks(720)).toEqual([360, 480, 600, 720]);
  });
  it("compares actual with the estimate", () => {
    expect(compareToEstimate(30, null)).toBe("none");
    expect(compareToEstimate(40, 30)).toBe("over");
    expect(compareToEstimate(20, 30)).toBe("under");
    expect(compareToEstimate(31, 30)).toBe("on");
  });
});

describe("retroAction", () => {
  const dates = { tomorrow: "2026-12-04", nextWeek: "2026-12-10" };
  it("carries to tomorrow, next week or the backlog with the chip as reason", () => {
    expect(retroAction("tomorrow", "돌발일정", dates)).toEqual({ type: "carry", scheduledDate: "2026-12-04", chips: ["돌발일정"] });
    expect(retroAction("next_week", null, dates)).toEqual({ type: "carry", scheduledDate: "2026-12-10", chips: [] });
    expect(retroAction("backlog", undefined, dates)).toEqual({ type: "carry", scheduledDate: null, chips: [] });
  });
  it("drops as won't-do with or without a chip", () => {
    expect(retroAction("wont_do", "우선순위밀림", dates)).toEqual({ type: "wont_do", chips: ["우선순위밀림"] });
    expect(retroAction("wont_do", null, dates)).toEqual({ type: "wont_do", chips: [] });
  });
  it("archives without a reason", () => {
    expect(retroAction("archive", "x", dates)).toEqual({ type: "archive" });
  });
});
