import { describe, expect, it } from "vitest";
import { blockTooltip } from "./time-block";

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
