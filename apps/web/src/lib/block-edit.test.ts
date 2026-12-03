import { describe, expect, it } from "vitest";
import {
  actionBarPlacement,
  duplicateStartMinutes,
  nextSelection,
  resizedRange,
  showsResizeHandles,
} from "./block-edit";

describe("nextSelection", () => {
  it("long press selects, even over another selection", () => {
    expect(nextSelection(null, { type: "long-press", blockId: "a" })).toEqual({
      selectedId: "a",
      openDetail: null,
    });
    expect(nextSelection("b", { type: "long-press", blockId: "a" }).selectedId).toBe("a");
  });

  it("a tap without a selection opens the block, as before", () => {
    expect(nextSelection(null, { type: "tap-block", blockId: "a" })).toEqual({
      selectedId: null,
      openDetail: "a",
    });
  });

  it("tapping the selected block opens it", () => {
    expect(nextSelection("a", { type: "tap-block", blockId: "a" })).toEqual({
      selectedId: null,
      openDetail: "a",
    });
  });

  it("tapping another block only clears the selection", () => {
    expect(nextSelection("a", { type: "tap-block", blockId: "b" })).toEqual({
      selectedId: null,
      openDetail: null,
    });
  });

  it("touches outside and actions clear it", () => {
    expect(nextSelection("a", { type: "touch-outside" }).selectedId).toBeNull();
    expect(nextSelection("a", { type: "action-done" }).selectedId).toBeNull();
  });
});

describe("resizedRange", () => {
  const block = { startMin: 19 * 60, endMin: 21 * 60 };

  it("moves the end and snaps it to 15 minutes", () => {
    expect(resizedRange({ ...block, edge: "end", deltaMinutes: 17 })).toEqual({
      startMin: 19 * 60,
      endMin: 21 * 60 + 15,
    });
    expect(resizedRange({ ...block, edge: "end", deltaMinutes: 7 }).endMin).toBe(21 * 60);
  });

  it("moves the start and leaves the end", () => {
    expect(resizedRange({ ...block, edge: "start", deltaMinutes: -38 })).toEqual({
      startMin: 18 * 60 + 15,
      endMin: 21 * 60,
    });
  });

  it("keeps at least 15 minutes", () => {
    expect(resizedRange({ ...block, edge: "end", deltaMinutes: -500 })).toEqual({
      startMin: 19 * 60,
      endMin: 19 * 60 + 15,
    });
    expect(resizedRange({ ...block, edge: "start", deltaMinutes: 500 })).toEqual({
      startMin: 20 * 60 + 45,
      endMin: 21 * 60,
    });
  });

  it("stays inside the day", () => {
    expect(resizedRange({ ...block, edge: "start", deltaMinutes: -2000 }).startMin).toBe(0);
    expect(resizedRange({ ...block, edge: "end", deltaMinutes: 2000 }).endMin).toBe(24 * 60);
  });
});

describe("duplicateStartMinutes", () => {
  const block = { startMin: 9 * 60, endMin: 10 * 60 };

  it("goes right after the original when that is free", () => {
    expect(duplicateStartMinutes(block, [])).toBe(10 * 60);
  });

  it("skips past blocks in the way", () => {
    expect(
      duplicateStartMinutes(block, [
        { startMin: 10 * 60 + 30, endMin: 11 * 60 },
        { startMin: 11 * 60, endMin: 11 * 60 + 40 },
      ])
    ).toBe(11 * 60 + 45);
  });

  it("uses a gap only if the whole copy fits", () => {
    expect(
      duplicateStartMinutes(block, [
        { startMin: 10 * 60 + 45, endMin: 12 * 60 },
      ])
    ).toBe(12 * 60);
  });

  it("starts on a quarter hour after an odd end", () => {
    expect(duplicateStartMinutes({ startMin: 600, endMin: 610 }, [])).toBe(615);
  });

  it("gives up when the rest of the day is full", () => {
    expect(
      duplicateStartMinutes({ startMin: 22 * 60, endMin: 23 * 60 + 30 }, [])
    ).toBeNull();
    expect(
      duplicateStartMinutes(block, [{ startMin: 10 * 60, endMin: 24 * 60 }])
    ).toBeNull();
  });
});

describe("actionBarPlacement", () => {
  it("goes above the block when there is room on screen", () => {
    expect(
      actionBarPlacement({ blockTop: 500, blockBottom: 600, scrollTop: 300, viewportHeight: 600 })
    ).toEqual({ placement: "above", top: 450 });
  });

  it("goes below when the block is at the top of the screen", () => {
    expect(
      actionBarPlacement({ blockTop: 310, blockBottom: 400, scrollTop: 300, viewportHeight: 600 })
    ).toEqual({ placement: "below", top: 410 });
  });

  it("pins to the visible top when the block fills the screen", () => {
    expect(
      actionBarPlacement({ blockTop: 250, blockBottom: 1000, scrollTop: 300, viewportHeight: 600 })
    ).toEqual({ placement: "above", top: 310 });
  });
});

describe("showsResizeHandles", () => {
  it("gives the 1-day and 3-day columns handles, not the week's", () => {
    expect(showsResizeHandles(340)).toBe(true);
    expect(showsResizeHandles(118)).toBe(true);
    expect(showsResizeHandles(50)).toBe(false);
  });
});
