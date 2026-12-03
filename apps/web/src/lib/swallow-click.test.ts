import { afterEach, describe, expect, it, vi } from "vitest";
import { swallowNextClick } from "./swallow-click";

/**
 * In the page the guard listens on `document` in the capture phase, so
 * it runs before React's listener on the app root. A plain EventTarget
 * has no tree, so the stand-in for React's listener is added after the
 * guard to keep that order.
 */
function setup(arm: (root: EventTarget) => void) {
  const root = new EventTarget();
  arm(root);
  const seen: string[] = [];
  root.addEventListener("click", () => seen.push("click"));
  const click = () => root.dispatchEvent(new Event("click", { cancelable: true }));
  return { root, seen, click };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("swallowNextClick", () => {
  it("stops the click that trails a drag and lets the next one through", () => {
    const { seen, click } = setup((root) => swallowNextClick(root));
    click();
    expect(seen).toEqual([]);
    click();
    expect(seen).toEqual(["click"]);
  });

  it("ends at the next press so a fresh click is not lost", () => {
    const { root, seen, click } = setup((r) => swallowNextClick(r));
    root.dispatchEvent(new Event("mousedown"));
    click();
    expect(seen).toEqual(["click"]);
  });

  it("ends on its own when no click follows", () => {
    vi.useFakeTimers();
    const { seen, click } = setup((root) => swallowNextClick(root, 400));
    vi.advanceTimersByTime(400);
    click();
    expect(seen).toEqual(["click"]);
  });
});
