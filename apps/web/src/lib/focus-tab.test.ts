import { describe, expect, it, vi } from "vitest";
import * as focusTab from "./focus-tab";

const storage = (saved: string | null = null) => ({
  getItem: () => saved,
  setItem: (_key: string, value: string) => { saved = value; },
});

describe("focus timer tab preference", () => {
  it("defaults to the regular timer without a recognized preference", () => {
    expect(focusTab.initialFocusTab(false, storage())).toBe("focus");
    expect(focusTab.initialFocusTab(false, storage("unknown"))).toBe("focus");
  });

  it("remembers explicit selections on the next entry", () => {
    const device = storage();
    focusTab.rememberFocusTab("pomodoro", device);
    expect(focusTab.initialFocusTab(false, device)).toBe("pomodoro");
    focusTab.rememberFocusTab("focus", device);
    expect(focusTab.initialFocusTab(false, device)).toBe("focus");
  });

  it("opens a running pomodoro without changing the saved selection", () => {
    const device = storage("focus");
    expect(focusTab.initialFocusTab(true, device)).toBe("pomodoro");
    expect(focusTab.initialFocusTab(false, device)).toBe("focus");
  });

  it("keeps working when the browser blocks storage", () => {
    const blocked = {
      getItem: vi.fn(() => { throw new Error("storage denied"); }),
      setItem: vi.fn(() => { throw new Error("storage denied"); }),
    };
    expect(focusTab.initialFocusTab(false, blocked)).toBe("focus");
    expect(focusTab.initialFocusTab(true, blocked)).toBe("pomodoro");
    expect(() => focusTab.rememberFocusTab("pomodoro", blocked)).not.toThrow();
  });
});
