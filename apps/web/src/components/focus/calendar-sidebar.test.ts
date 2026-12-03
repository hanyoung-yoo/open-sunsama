import { describe, expect, it } from "vitest";
import { miniTimelineY } from "./calendar-sidebar";
import { TIMELINE_START_HOUR } from "@/hooks/useCalendarDnd";

describe("miniTimelineY", () => {
  const at = (h: number, m: number) => new Date(2026, 11, 3, h, m);
  it("scales with the shared hour height (pinch zoom)", () => {
    const t = at(TIMELINE_START_HOUR + 2, 30);
    expect(miniTimelineY(t, 48)).toBe(2.5 * 48 + 16);
    expect(miniTimelineY(t, 96)).toBe(2.5 * 96 + 16);
  });
  it("puts the start of the grid right after the padding", () => {
    expect(miniTimelineY(at(TIMELINE_START_HOUR, 0), 60)).toBe(16);
  });
});
