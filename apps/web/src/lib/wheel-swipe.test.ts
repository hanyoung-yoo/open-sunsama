import { describe, it, expect } from "vitest";
import { format } from "date-fns";
import {
  initialWheelSwipeState,
  shiftDateByWheelSwipe,
  stepWheelSwipe,
  wheelDeltaPx,
  WHEEL_SWIPE_IDLE_MS,
  type WheelSwipeState,
} from "./wheel-swipe";

const ymd = (d: Date) => format(d, "yyyy-MM-dd");

/** Feeds [deltaX, deltaY, time] events; returns the moves and the last step. */
function run(events: [number, number, number][], start: WheelSwipeState = initialWheelSwipeState) {
  let state = start;
  const moves: number[] = [];
  const handled: boolean[] = [];
  for (const [dx, dy, t] of events) {
    const step = stepWheelSwipe(state, dx, dy, t);
    state = step.state;
    handled.push(step.handled);
    if (step.direction !== 0) moves.push(step.direction);
  }
  return { state, moves, handled };
}

/** A gesture of `n` events of `dx` each, 16ms apart, starting at `t0`. */
const gesture = (dx: number, n: number, t0 = 0): [number, number, number][] =>
  Array.from({ length: n }, (_, i) => [dx, 0, t0 + i * 16]);

describe("stepWheelSwipe", () => {
  it("moves once the travel reaches 80px, not before", () => {
    expect(run(gesture(20, 3)).moves).toEqual([]);
    expect(run(gesture(20, 4)).moves).toEqual([1]);
  });

  it("left swipe (deltaX > 0) goes forward, right swipe goes back", () => {
    expect(run(gesture(30, 3)).moves).toEqual([1]);
    expect(run(gesture(-30, 3)).moves).toEqual([-1]);
  });

  it("moves only once per gesture, ignoring the inertia tail", () => {
    const { moves, handled } = run(gesture(40, 40));
    expect(moves).toEqual([1]);
    // The tail is still prevented so the browser can't swipe history.
    expect(handled.every(Boolean)).toBe(true);
  });

  it("unlocks after a pause, so the next gesture moves again", () => {
    const first = gesture(40, 10);
    const t1 = first[first.length - 1]![2] + WHEEL_SWIPE_IDLE_MS + 1;
    expect(run([...first, ...gesture(-40, 3, t1)]).moves).toEqual([1, -1]);
  });

  it("stays locked while events keep coming within the idle gap", () => {
    const first = gesture(40, 3);
    const t = first[first.length - 1]![2] + WHEEL_SWIPE_IDLE_MS - 1;
    expect(run([...first, ...gesture(-40, 5, t)]).moves).toEqual([1]);
  });

  it("ignores events that are not clearly horizontal", () => {
    const { moves, handled } = run([
      [30, 20, 0], // 30 <= 1.5 * 20
      [30, 20, 16],
      [30, 20, 32],
      [0, 50, 48],
    ]);
    expect(moves).toEqual([]);
    expect(handled).toEqual([false, false, false, false]);
  });

  it("starts the count over when the direction reverses", () => {
    expect(run([[60, 0, 0], [-30, 0, 16], [-30, 0, 32]]).moves).toEqual([]);
    expect(run([[60, 0, 0], [-50, 0, 16], [-40, 0, 32]]).moves).toEqual([-1]);
  });

  it("forgets partial travel after a pause", () => {
    expect(run([[60, 0, 0], [30, 0, WHEEL_SWIPE_IDLE_MS + 1]]).moves).toEqual([]);
  });
});

describe("shiftDateByWheelSwipe", () => {
  const thu = new Date(2026, 11, 3);
  it("day and 3-day views move one day", () => {
    expect(ymd(shiftDateByWheelSwipe(thu, "day", 1))).toBe("2026-12-04");
    expect(ymd(shiftDateByWheelSwipe(thu, "day", -1))).toBe("2026-12-02");
    expect(ymd(shiftDateByWheelSwipe(thu, "3-day", 1))).toBe("2026-12-04");
    expect(ymd(shiftDateByWheelSwipe(thu, "3-day", -1))).toBe("2026-12-02");
  });
  it("week view moves a week, month view a month", () => {
    expect(ymd(shiftDateByWheelSwipe(thu, "week", 1))).toBe("2026-12-10");
    expect(ymd(shiftDateByWheelSwipe(thu, "week", -1))).toBe("2026-11-26");
    expect(ymd(shiftDateByWheelSwipe(thu, "month", 1))).toBe("2027-01-03");
    expect(ymd(shiftDateByWheelSwipe(thu, "month", -1))).toBe("2026-11-03");
  });
  it("no direction keeps the date", () => {
    expect(ymd(shiftDateByWheelSwipe(thu, "week", 0))).toBe("2026-12-03");
  });
});

describe("wheelDeltaPx", () => {
  it("converts lines and pages to pixels", () => {
    expect(wheelDeltaPx(3, 0, 800)).toBe(3);
    expect(wheelDeltaPx(3, 1, 800)).toBe(48);
    expect(wheelDeltaPx(1, 2, 800)).toBe(800);
  });
});
