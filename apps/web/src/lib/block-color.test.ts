import { describe, expect, it } from "vitest";
import {
  blockColor,
  blockSurface,
  blockTaskDone,
  showsCheckCircle,
  eventChipSurface,
  eventColor,
  hexToRgba,
} from "./block-color";

describe("block colors", () => {
  it("uses the block's color (its channel's, once useTimeBlocks applied it)", () => {
    expect(blockColor({ color: "#06B6D4" })).toBe("#06B6D4");
    expect(blockColor({ color: "#64748B" })).toBe("#64748B");
  });

  it("falls back to blue for a block without a color", () => {
    expect(blockColor({ color: null })).toBe("#3B82F6");
    expect(blockColor({ color: "" })).toBe("#3B82F6");
  });

  it("fills a block solidly and a draft palely", () => {
    expect(blockSurface({ color: "#06B6D4", isDraft: false })).toEqual({
      backgroundColor: "color-mix(in srgb, #06B6D4 32%, hsl(var(--background)))",
      border: "1px solid rgba(6, 182, 212, 0.45)",
    });
    // A draft keeps its classes' dashed border; only the color is set.
    expect(blockSurface({ color: "#06B6D4", isDraft: true })).toEqual({
      backgroundColor: "rgba(6, 182, 212, 0.15)",
      borderColor: "rgba(6, 182, 212, 0.6)",
    });
  });

  it("puts the ◯ only on a confirmed task block", () => {
    expect(showsCheckCircle({ taskId: "t", isDraft: false })).toBe(true);
    expect(showsCheckCircle({ taskId: null, isDraft: false })).toBe(false);
    expect(showsCheckCircle({ taskId: "t", isDraft: true })).toBe(false);
  });

  it("reads the task's completion off the block", () => {
    expect(blockTaskDone({ task: { completedAt: "2026-12-03T09:00:00Z" } })).toBe(true);
    expect(blockTaskDone({ task: { completedAt: null } })).toBe(false);
    expect(blockTaskDone({})).toBe(false);
  });
});

describe("event colors", () => {
  it("uses the calendar's color, gray without one", () => {
    expect(eventColor({ calendar: { color: "#fbe983" } as never })).toBe("#fbe983");
    expect(eventColor({})).toBe("#6B7280");
  });

  it("draws replied events filled and invitations hollow", () => {
    const calendar = { color: "#fbe983" } as never;
    expect(eventChipSurface({ calendar, responseStatus: "accepted" })).toEqual({
      backgroundColor: "rgba(251, 233, 131, 0.12)",
      border: "none",
      borderLeft: "3px solid #fbe983",
    });
    expect(eventChipSurface({ calendar, responseStatus: "needsAction" })).toMatchObject({
      boxShadow: "inset 0 0 0 1px #fbe983",
      borderLeft: "3px solid #fbe983",
    });
  });
});

describe("hexToRgba", () => {
  it("reads short hex and leaves other colors alone", () => {
    expect(hexToRgba("#fff", 0.5)).toBe("rgba(255, 255, 255, 0.5)");
    expect(hexToRgba("hsl(var(--primary))", 0.5)).toBe("hsl(var(--primary))");
  });
});
