import { describe, it, expect } from "vitest";
import { pct, insightsAnchor, accuracyTrend, weekdayLabel } from "./insights-format";

describe("insights format", () => {
  it("formats percentages and handles missing values", () => {
    expect(pct(0.834)).toBe("83%");
    expect(pct(0)).toBe("0%");
    expect(pct(null)).toBe("–");
  });
  it("anchors Sunday- and Monday-start weeks inside Mon–Sun", () => {
    expect(insightsAnchor("2026-11-29")).toBe("2026-12-02"); // Sunday start
    expect(insightsAnchor("2026-11-30")).toBe("2026-12-03"); // Monday start
  });
  it("labels weekdays in Korean", () => {
    expect(weekdayLabel("2026-11-30")).toBe("월");
  });
  it("compares the last two known weeks", () => {
    expect(accuracyTrend([{ meanError: 0.5 }, { meanError: null }, { meanError: 0.3 }])).toBe("better");
    expect(accuracyTrend([{ meanError: 0.3 }, { meanError: 0.5 }])).toBe("worse");
    expect(accuracyTrend([{ meanError: 0.3 }])).toBeNull();
  });
});
