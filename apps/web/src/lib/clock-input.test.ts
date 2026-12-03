import { describe, it, expect } from "vitest";
import { clockOptions, nearestOptionIndex, parseClockInput } from "./clock-input";

const p12 = (text: string, current: string | null = null) => parseClockInput(text, current, true);
const p24 = (text: string, current: string | null = null) => parseClockInput(text, current, false);

describe("parseClockInput", () => {
  it("reads plain digits", () => {
    expect(p24("1830")).toBe("18:30");
    expect(p24("630")).toBe("06:30");
    expect(p24("6")).toBe("06:00");
    expect(p24("0")).toBe("00:00");
    expect(p24("2359")).toBe("23:59");
  });

  it("reads separators", () => {
    expect(p24("18:30")).toBe("18:30");
    expect(p24("6.30")).toBe("06:30");
    expect(p24("6:")).toBe("06:00");
  });

  it("reads am/pm and Korean periods", () => {
    expect(p24("6:30pm")).toBe("18:30");
    expect(p24("6p")).toBe("18:00");
    expect(p24("12am")).toBe("00:00");
    expect(p24("12pm")).toBe("12:00");
    expect(p24("오후 6:30")).toBe("18:30");
    expect(p24("오후 6시 30분")).toBe("18:30");
    expect(p24("오전 8시 반")).toBe("08:30");
    expect(p24("오후 12:15")).toBe("12:15");
  });

  it("keeps the current half of the day on a 12-hour clock", () => {
    // The reported bug: retyping the minutes of 오후 6:03.
    expect(p12("630", "18:03")).toBe("18:30");
    expect(p12("6:30", "18:00")).toBe("18:30");
    expect(p12("830", "09:00")).toBe("08:30");
    expect(p12("12", "18:00")).toBe("12:00");
    expect(p12("0630", "18:00")).toBe("06:30");
    expect(p12("1830", "09:00")).toBe("18:30");
    expect(p12("오전 6:30", "18:00")).toBe("06:30");
  });

  it("does not infer on a 24-hour clock", () => {
    expect(p24("630", "18:03")).toBe("06:30");
  });

  it("rejects non-times", () => {
    expect(p24("")).toBeNull();
    expect(p24("abc")).toBeNull();
    expect(p24("2460")).toBeNull();
    expect(p24("25")).toBeNull();
    expect(p24("13pm")).toBeNull();
    expect(p24("12345")).toBeNull();
  });
});

describe("clockOptions", () => {
  it("covers the day in steps", () => {
    const opts = clockOptions(15);
    expect(opts).toHaveLength(96);
    expect(opts[0]).toBe("00:00");
    expect(opts[opts.length - 1]).toBe("23:45");
  });

  it("finds the nearest option", () => {
    const opts = clockOptions(15);
    expect(opts[nearestOptionIndex(opts, "18:03")]).toBe("18:00");
    expect(opts[nearestOptionIndex(opts, "18:10")]).toBe("18:15");
    expect(nearestOptionIndex(opts, null)).toBe(-1);
  });
});
