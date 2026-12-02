import { describe, expect, it } from "vitest";
import { formatCountdown, isPhaseOver, nextPhase, phaseSecondsLeft, startFocus } from "./pomodoro";

const S = { focusMins: 25, breakMins: 5 };

describe("pomodoro", () => {
  it("counts down and ends exactly at the target", () => {
    const s = startFocus("t", S, 1_000_000);
    expect(phaseSecondsLeft(s, 1_000_000)).toBe(1500);
    expect(phaseSecondsLeft(s, 1_000_000 + 1_499_001)).toBe(1);
    expect(isPhaseOver(s, 1_000_000 + 1_500_000)).toBe(true);
  });
  it("cycles focus → break → focus and counts finished focus phases", () => {
    const f = startFocus("t", S, 0);
    const b = nextPhase(f, S, 1_500_000);
    expect(b).toMatchObject({ phase: "break", targetMins: 5, cycles: 1, taskId: "t" });
    expect(b.sessionId).toBeUndefined();
    const f2 = nextPhase(b, S, 1_800_000);
    expect(f2).toMatchObject({ phase: "focus", targetMins: 25, cycles: 1 });
  });
  it("formats mm:ss", () => {
    expect(formatCountdown(1500)).toBe("25:00");
    expect(formatCountdown(65)).toBe("01:05");
  });
});
