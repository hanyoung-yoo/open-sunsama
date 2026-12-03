import { describe, it, expect } from "vitest";
import {
  carryTouch,
  nextCarried,
  placeMovedEvent,
  withCarried,
  type CarryDragState,
} from "./carry-drag";

const isBlock = (id: string) => id.startsWith("block:");

describe("carryTouch", () => {
  const editable = new Set(["evt-edit"]);
  const carryable = (id: string) => isBlock(id) || editable.has(id);
  const drag = (eventId: string, mode: CarryDragState["mode"] = "move"): CarryDragState => ({
    eventId,
    mode,
    touchId: 7,
  });

  it("carries a moving block", () => {
    expect(carryTouch(drag("block:b1"), carryable)).toBe(7);
  });
  it("carries a moving editable calendar event", () => {
    expect(carryTouch(drag("evt-edit"), carryable)).toBe(7);
  });
  it("never carries a read-only (or otherwise uneditable) event", () => {
    expect(carryTouch(drag("evt-readonly"), carryable)).toBeNull();
  });
  it("never carries a resize, block or event", () => {
    expect(carryTouch(drag("block:b1", "resize-end"), carryable)).toBeNull();
    expect(carryTouch(drag("evt-edit", "resize-start"), carryable)).toBeNull();
  });
  it("is null without a drag", () => {
    expect(carryTouch(null, carryable)).toBeNull();
  });
});

describe("nextCarried", () => {
  const a = { id: "a" };
  const a2 = { id: "a" };

  it("remembers the live item and its column", () => {
    expect(nextCarried(null, "a", a, 2)).toEqual({ item: a, column: 2 });
  });
  it("keeps the same object while nothing changed", () => {
    const prev = { item: a, column: 2 };
    expect(nextCarried(prev, "a", a, 2)).toBe(prev);
  });
  it("takes a fresher live copy", () => {
    expect(nextCarried({ item: a, column: 2 }, "a", a2, 2)!.item).toBe(a2);
  });
  it("keeps the remembered item once the page no longer has it", () => {
    const prev = { item: a, column: 1 };
    expect(nextCarried(prev, "a", undefined, -1)).toBe(prev);
  });
  it("forgets it when the drag ends or is another item's", () => {
    expect(nextCarried({ item: a, column: 1 }, null, undefined, -1)).toBeNull();
    expect(nextCarried({ item: a, column: 1 }, "b", undefined, -1)).toBeNull();
  });
});

describe("withCarried", () => {
  const x = { id: "x" };
  const c = { item: { id: "c" }, column: 1 };
  it("adds the carried item to its own column only", () => {
    expect(withCarried([x], c, 1)).toEqual([x, c.item]);
    expect(withCarried([x], c, 0)).toEqual([x]);
  });
  it("doesn't duplicate an item the page still has", () => {
    const list = [x, { id: "c" }];
    expect(withCarried(list, c, 1)).toBe(list);
  });
  it("is the list itself without a carried item", () => {
    const list = [x];
    expect(withCarried(list, null, 0)).toBe(list);
  });
});

describe("placeMovedEvent", () => {
  const ev = (id: string, start: string, end: string) => ({ id, startTime: start, endTime: end });
  const moved = ev("e1", "2026-12-10T01:00:00.000Z", "2026-12-10T02:00:00.000Z");
  const nextWeek = ["2026-12-06T15:00:00.000Z", "2026-12-13T14:59:59.999Z"] as const;
  const thisWeek = ["2026-11-29T15:00:00.000Z", "2026-12-06T14:59:59.999Z"] as const;

  it("updates the event where the range already holds it", () => {
    const list = [ev("e1", "2026-12-03T01:00:00.000Z", "2026-12-03T02:00:00.000Z"), ev("e2", "x", "y")];
    expect(placeMovedEvent(list, moved, ...thisWeek)).toEqual([moved, list[1]]);
  });
  it("adds it to a range it was carried into", () => {
    expect(placeMovedEvent([], moved, ...nextWeek)).toEqual([moved]);
  });
  it("leaves ranges it doesn't touch alone", () => {
    const list = [ev("e2", "x", "y")];
    expect(placeMovedEvent(list, moved, ...thisWeek)).toBe(list);
  });
});
