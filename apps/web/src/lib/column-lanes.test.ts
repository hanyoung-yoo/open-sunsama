import { describe, expect, it } from "vitest";
import { laneBox, layoutWithOverflow, maxLanesFor } from "./column-lanes";

const at = (h: number, m = 0) => new Date(2026, 11, 4, h, m);
const item = (id: string, sh: number, sm: number, eh: number, em: number) => ({
  id,
  start: at(sh, sm),
  end: at(eh, em),
});

describe("maxLanesFor", () => {
  it("gives a 3-day column three lanes and a week column two", () => {
    expect(maxLanesFor(116)).toBe(3); // (390 - 40) / 3
    expect(maxLanesFor(50)).toBe(2); // (390 - 40) / 7
    expect(maxLanesFor(20)).toBe(1);
  });
});

describe("layoutWithOverflow", () => {
  it("puts a block and the event at its time side by side", () => {
    // 옷 디자인 block 20:00–20:30 and an event 20:00–21:00.
    const { lanes, overflows } = layoutWithOverflow(
      [item("block:a", 20, 0, 20, 30), item("event:b", 20, 0, 21, 0)],
      3
    );
    expect(lanes.get("event:b")).toEqual({ lane: 0, columnCount: 2 });
    expect(lanes.get("block:a")).toEqual({ lane: 1, columnCount: 2 });
    expect(overflows).toEqual([]);
  });

  it("leaves items without overlap at full width", () => {
    const { lanes } = layoutWithOverflow(
      [item("a", 9, 0, 10, 0), item("b", 10, 0, 11, 0)],
      3
    );
    expect(lanes.get("a")).toEqual({ lane: 0, columnCount: 1 });
    expect(lanes.get("b")).toEqual({ lane: 0, columnCount: 1 });
  });

  it("counts what doesn't fit in a +N per overlapping run", () => {
    const { lanes, overflows } = layoutWithOverflow(
      [
        item("a", 9, 0, 11, 0),
        item("b", 9, 0, 10, 30),
        item("c", 9, 0, 10, 0),
        item("d", 9, 30, 10, 0),
        item("e", 14, 0, 15, 0),
      ],
      2
    );
    expect(lanes.get("a")).toEqual({ lane: 0, columnCount: 2 });
    expect(lanes.get("b")).toEqual({ lane: 1, columnCount: 2 });
    expect(lanes.has("c")).toBe(false);
    expect(lanes.has("d")).toBe(false);
    expect(lanes.get("e")).toEqual({ lane: 0, columnCount: 1 });
    expect(overflows).toEqual([{ start: at(9), hiddenIds: ["c", "d"] }]);
  });

  it("splits hidden items that don't overlap into separate markers", () => {
    const { overflows } = layoutWithOverflow(
      [
        item("a", 9, 0, 10, 0),
        item("b", 9, 0, 10, 0),
        item("c", 13, 0, 14, 0),
        item("d", 13, 0, 14, 0),
      ],
      1
    );
    expect(overflows.map((o) => o.hiddenIds)).toEqual([["b"], ["d"]]);
  });
});

describe("laneBox", () => {
  it("splits the column with a gutter", () => {
    expect(laneBox({ lane: 0, columnCount: 1 })).toEqual({
      left: "calc(0% + 2px)",
      width: "calc(100% - 4px)",
    });
    expect(laneBox({ lane: 1, columnCount: 2 })).toEqual({
      left: "calc(50% + 2px)",
      width: "calc(50% - 4px)",
    });
  });
});
