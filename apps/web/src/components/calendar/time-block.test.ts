import { describe, expect, it } from "vitest";
import { blockTooltip } from "./time-block";
import { draftGroups, draftsByDate } from "./draft-block";

describe("blockTooltip", () => {
  it("shows the title, then the start and end time", () => {
    expect(
      blockTooltip("Write report", new Date(2026, 9, 26, 9, 0), new Date(2026, 9, 26, 10, 30))
    ).toBe("Write report\n오전 9:00 – 오전 10:30");
  });

  it("uses PM for afternoon blocks", () => {
    expect(
      blockTooltip("Chores", new Date(2026, 9, 26, 19, 0), new Date(2026, 9, 26, 19, 30))
    ).toBe("Chores\n오후 7:00 – 오후 7:30");
  });
});


describe("draftsByDate", () => {
  it("counts only draft blocks, per local day, in date order", () => {
    expect(
      draftsByDate([
        { isDraft: true, startTime: new Date(2026, 11, 4, 9) },
        { isDraft: false, startTime: new Date(2026, 11, 3, 9) },
        { isDraft: true, startTime: new Date(2026, 11, 3, 23, 30) },
        { isDraft: true, startTime: new Date(2026, 11, 4, 13) },
        { startTime: new Date(2026, 11, 5, 9) },
      ])
    ).toEqual([
      ["2026-12-03", 1],
      ["2026-12-04", 2],
    ]);
  });
});

describe("draftGroups", () => {
  it("lists each day's drafts by start time", () => {
    const groups = draftGroups([
      { id: "b", isDraft: true, startTime: new Date(2026, 11, 3, 14) },
      { id: "x", isDraft: false, startTime: new Date(2026, 11, 3, 9) },
      { id: "a", isDraft: true, startTime: new Date(2026, 11, 3, 9, 30) },
      { id: "c", isDraft: true, startTime: new Date(2026, 11, 4, 8) },
    ]);
    expect(groups.map((g) => [g.date, g.drafts.map((d) => d.id)])).toEqual([
      ["2026-12-03", ["a", "b"]],
      ["2026-12-04", ["c"]],
    ]);
  });
});
