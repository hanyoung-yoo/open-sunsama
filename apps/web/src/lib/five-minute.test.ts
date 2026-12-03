import { describe, expect, it } from "vitest";
import { formatCountdown, readFiveMinuteLink, remainingMs } from "./five-minute";

describe("readFiveMinuteLink", () => {
  it("reads the start offer and the keep-going check", () => {
    expect(readFiveMinuteLink("?task=t1&start5=1")).toEqual({ taskId: "t1", action: "offer" });
    expect(readFiveMinuteLink("?task=t1&five=check")).toEqual({ taskId: "t1", action: "check" });
  });
  it("ignores plain task links", () => {
    expect(readFiveMinuteLink("?task=t1")).toBeNull();
    expect(readFiveMinuteLink("?start5=1")).toBeNull();
  });
});

describe("countdown", () => {
  it("never goes below zero", () => {
    const now = Date.parse("2026-12-04T01:00:00Z");
    expect(remainingMs({ endsAt: "2026-12-04T01:04:23Z" }, now)).toBe(263_000);
    expect(remainingMs({ endsAt: "2026-12-04T00:59:00Z" }, now)).toBe(0);
  });
  it("shows minutes and seconds", () => {
    expect(formatCountdown(263_000)).toBe("4:23");
    expect(formatCountdown(300_000)).toBe("5:00");
    expect(formatCountdown(400)).toBe("0:01");
  });
});
