import { describe, it, expect } from "vitest";
import { format } from "date-fns";
import { getSwipeDirection, shiftDateBySwipe, swipeStepDays } from "./swipe-nav";

const ymd = (d: Date) => format(d, "yyyy-MM-dd");

describe("getSwipeDirection", () => {
  it("swipe left goes forward, swipe right goes back", () => {
    expect(getSwipeDirection(-80, 5)).toBe(1);
    expect(getSwipeDirection(80, -5)).toBe(-1);
  });
  it("ignores short moves (50px or less)", () => {
    expect(getSwipeDirection(-50, 0)).toBe(0);
    expect(getSwipeDirection(30, 0)).toBe(0);
  });
  it("ignores moves that are not clearly horizontal", () => {
    expect(getSwipeDirection(-90, 60)).toBe(0); // 90 <= 1.5 * 60
    expect(getSwipeDirection(-90, 61)).toBe(0);
    expect(getSwipeDirection(-90, 59)).toBe(1);
    expect(getSwipeDirection(0, 200)).toBe(0);
  });
});

describe("shiftDateBySwipe", () => {
  const thu = new Date(2026, 11, 3);
  it("moves one day in day view", () => {
    expect(ymd(shiftDateBySwipe(thu, 1, 1))).toBe("2026-12-04");
    expect(ymd(shiftDateBySwipe(thu, 1, -1))).toBe("2026-12-02");
  });
  it("moves the 3-day view a whole page (3~5 becomes 6~8)", () => {
    expect(swipeStepDays(3)).toBe(3);
    expect(ymd(shiftDateBySwipe(new Date(2026, 11, 3), 3, 1))).toBe("2026-12-06");
    expect(ymd(shiftDateBySwipe(new Date(2026, 11, 6), 3, -1))).toBe("2026-12-03");
  });
  it("keeps the day view at one day", () => {
    expect(swipeStepDays(1)).toBe(1);
  });
  it("moves a week in week view, across month boundaries", () => {
    expect(ymd(shiftDateBySwipe(new Date(2026, 11, 30), 7, 1))).toBe("2027-01-06");
    expect(ymd(shiftDateBySwipe(thu, 7, -1))).toBe("2026-11-26");
  });
  it("does nothing for no swipe", () => {
    expect(ymd(shiftDateBySwipe(thu, 3, 0))).toBe("2026-12-03");
  });
});
