import { describe, expect, it } from "vitest";
import { hapticRoute } from "./haptics";

describe("hapticRoute", () => {
  it("vibrates where the browser can (Android)", () => {
    expect(
      hapticRoute({ hasVibrate: true, hasSwitchInput: false, isAppleTouch: false })
    ).toBe("vibrate");
  });

  it("uses the native switch on an iPhone", () => {
    expect(
      hapticRoute({ hasVibrate: false, hasSwitchInput: true, isAppleTouch: true })
    ).toBe("ios-switch");
  });

  it("does nothing on an iPhone too old for switches", () => {
    expect(
      hapticRoute({ hasVibrate: false, hasSwitchInput: false, isAppleTouch: true })
    ).toBe("none");
  });

  it("does nothing on desktop Safari, which has switches but no haptics", () => {
    expect(
      hapticRoute({ hasVibrate: false, hasSwitchInput: true, isAppleTouch: false })
    ).toBe("none");
  });
});
