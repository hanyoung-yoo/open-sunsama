import { describe, expect, it } from "vitest";
import {
  blockColor,
  blockSurface,
  eventChipSurface,
  eventColor,
  hexToRgba,
} from "./block-color";

describe("block colors", () => {
  it("uses the block's own color, not its channel's", () => {
    // 눈사람 영상: block #06B6D4; 일기 & 노션: block #3B82F6 on a #F59E0B channel.
    expect(blockColor({ color: "#06B6D4" })).toBe("#06B6D4");
    expect(blockColor({ color: "#3B82F6" })).toBe("#3B82F6");
  });

  it("falls back to blue for a block without a color", () => {
    expect(blockColor({ color: null })).toBe("#3B82F6");
    expect(blockColor({ color: "" })).toBe("#3B82F6");
  });

  it("tints the fill and edge", () => {
    expect(blockSurface({ color: "#06B6D4" })).toEqual({
      backgroundColor: "rgba(6, 182, 212, 0.15)",
      borderColor: "rgba(6, 182, 212, 0.6)",
    });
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
      backgroundColor: "rgba(251, 233, 131, 0.2)",
      borderColor: "#fbe983",
    });
    expect(eventChipSurface({ calendar, responseStatus: "needsAction" })).toMatchObject({
      boxShadow: "inset 0 0 0 1px #fbe983",
    });
  });
});

describe("hexToRgba", () => {
  it("reads short hex and leaves other colors alone", () => {
    expect(hexToRgba("#fff", 0.5)).toBe("rgba(255, 255, 255, 0.5)");
    expect(hexToRgba("hsl(var(--primary))", 0.5)).toBe("hsl(var(--primary))");
  });
});
