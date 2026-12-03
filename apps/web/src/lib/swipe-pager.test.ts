import { describe, expect, it } from "vitest";
import {
  commitDistance,
  enterOffset,
  exitOffset,
  lockAxis,
  navDirection,
  pagerMotion,
  releaseDirection,
} from "./swipe-pager";

describe("lockAxis", () => {
  it("waits until the finger has moved far enough", () => {
    expect(lockAxis(5, -6)).toBeNull();
  });

  it("locks sideways for a mostly horizontal start", () => {
    expect(lockAxis(14, 4)).toBe("x");
    expect(lockAxis(-14, -4)).toBe("x");
  });

  it("keeps scrolling for vertical and diagonal starts", () => {
    expect(lockAxis(3, 12)).toBe("y");
    expect(lockAxis(11, -11)).toBe("y");
  });
});

describe("releaseDirection", () => {
  const width = 390;

  it("needs 30% of the page, between 50 and 120 px", () => {
    expect(commitDistance(390)).toBe(117);
    expect(commitDistance(1000)).toBe(120);
    expect(commitDistance(100)).toBe(50);
  });

  it("changes the period past the distance, by direction", () => {
    expect(releaseDirection(-130, width, 0)).toBe(1);
    expect(releaseDirection(130, width, 0)).toBe(-1);
  });

  it("springs back from a short, slow drag", () => {
    expect(releaseDirection(-80, width, -0.1)).toBe(0);
  });

  it("takes a quick flick even when short", () => {
    expect(releaseDirection(-40, width, -0.8)).toBe(1);
  });

  it("ignores a flick that is a twitch or goes back the other way", () => {
    expect(releaseDirection(-10, width, -1)).toBe(0);
    expect(releaseDirection(-60, width, 0.8)).toBe(0);
  });
});

describe("slide offsets", () => {
  it("pushes the page out the way the finger went and brings the next in from the other side", () => {
    // Next period: finger went left, page leaves left, new one enters right.
    expect(exitOffset(1, 390)).toBe(-390);
    expect(enterOffset(1, 390)).toBe(390);
    expect(exitOffset(-1, 390)).toBe(390);
    expect(enterOffset(-1, 390)).toBe(-390);
  });
});

describe("pagerMotion", () => {
  it("follows the finger and slides normally", () => {
    expect(pagerMotion(false)).toEqual({ followFinger: true, durationMs: 220 });
  });

  it("switches at once under reduced motion", () => {
    expect(pagerMotion(true)).toEqual({ followFinger: false, durationMs: 0 });
  });
});

describe("navDirection", () => {
  it("slides forward to a later day, back to an earlier one", () => {
    const d = new Date(2026, 11, 3, 15);
    expect(navDirection(d, new Date(2026, 11, 4, 1))).toBe(1);
    expect(navDirection(d, new Date(2026, 10, 30))).toBe(-1);
    expect(navDirection(d, new Date(2026, 11, 3, 8))).toBe(0);
  });
});
