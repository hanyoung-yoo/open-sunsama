import { describe, expect, it } from "vitest";
import {
  atDayMinutes,
  movedBlockStartMinutes,
  movedBlockTopPx,
  resizeEdgePx,
} from "./calendar-drag";

// A day column inside a scroll viewport whose top sits at y=100.
// Scrolling by `scrollTop` moves the column's bounding top up by it.
const VIEWPORT_TOP = 100;
const columnTop = (scrollTop: number) => VIEWPORT_TOP - scrollTop;

/** Drag a block starting at `startMin` by `deltaMins` and return the saved start minute. */
function drag(opts: {
  hourHeight: number;
  scrollTop: number;
  startMin: number;
  durationMins: number;
  deltaMins: number;
  /** Scroll that happens mid-drag while the cursor holds still. */
  scrollDuringDrag?: number;
}): number {
  const { hourHeight, scrollTop, startMin, durationMins, deltaMins } = opts;
  const initialTopPx = (startMin / 60) * hourHeight;
  const startColumnTop = columnTop(scrollTop);
  // Grab the block 5px below its top edge.
  const startClientY = startColumnTop + initialTopPx + 5;
  const clientY = startClientY + (deltaMins / 60) * hourHeight;
  const top = movedBlockTopPx({
    startClientY,
    startColumnTop,
    clientY,
    columnTop: columnTop(scrollTop + (opts.scrollDuringDrag ?? 0)),
    initialTopPx,
  });
  return movedBlockStartMinutes(top, hourHeight, durationMins);
}

describe("moving a calendar block", () => {
  for (const hourHeight of [24, 48, 96]) {
    for (const scrollTop of [0, 8 * hourHeight, 13 * hourHeight + 7]) {
      it(`lands where it is dropped (hourHeight ${hourHeight}, scrollTop ${scrollTop})`, () => {
        // 14:00 → 15:30
        expect(
          drag({ hourHeight, scrollTop, startMin: 14 * 60, durationMins: 30, deltaMins: 90 })
        ).toBe(15 * 60 + 30);
        // 14:00 → 12:15
        expect(
          drag({ hourHeight, scrollTop, startMin: 14 * 60, durationMins: 30, deltaMins: -105 })
        ).toBe(12 * 60 + 15);
        // Dropped on another day at the same height keeps the time.
        expect(
          drag({ hourHeight, scrollTop, startMin: 16 * 60, durationMins: 15, deltaMins: 0 })
        ).toBe(16 * 60);
      });
    }
  }

  it("does not jump up by the scroll offset (the 05:00 bug)", () => {
    // Scrolled to 09:00 and dragging a 14:00 block down 15 minutes used to
    // save 05:15: the old formula subtracted scrollTop once more.
    expect(
      drag({ hourHeight: 48, scrollTop: 9 * 48, startMin: 14 * 60, durationMins: 30, deltaMins: 15 })
    ).toBe(14 * 60 + 15);
  });

  it("follows scrolling during the drag", () => {
    // Cursor holds still while the grid scrolls down an hour: the block
    // ends up an hour later.
    expect(
      drag({
        hourHeight: 48,
        scrollTop: 400,
        startMin: 10 * 60,
        durationMins: 60,
        deltaMins: 0,
        scrollDuringDrag: 48,
      })
    ).toBe(11 * 60);
  });

  it("snaps to 15 minutes", () => {
    expect(movedBlockStartMinutes(48 * 10 + 7, 48, 30)).toBe(600 + 15); // 10:08.75 → 10:15
    expect(movedBlockStartMinutes(48 * 10 + 5, 48, 30)).toBe(600); // 10:06.25 → 10:00
  });

  it("keeps the block inside the day", () => {
    expect(movedBlockStartMinutes(-200, 48, 30)).toBe(0);
    expect(movedBlockStartMinutes(48 * 23.9, 48, 60)).toBe(23 * 60);
    expect(movedBlockStartMinutes(48 * 30, 96 / 2, 30)).toBe(23 * 60 + 30);
  });
});

describe("atDayMinutes", () => {
  it("builds a local time on the given day", () => {
    const d = atDayMinutes(new Date(2026, 11, 4, 18, 22), 15 * 60 + 30);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 4, 15, 30,
    ]);
  });
});

describe("resizeEdgePx", () => {
  it("gives a quarter-hour block edges that can be caught, with room to move it", () => {
    expect(resizeEdgePx(16)).toBe(5);
    expect(16 - 2 * resizeEdgePx(16)).toBeGreaterThanOrEqual(16 / 3);
  });

  it("stays between 4 and 8 px", () => {
    expect(resizeEdgePx(8)).toBe(4);
    expect(resizeEdgePx(200)).toBe(8);
  });
});
