import { describe, it, expect } from "vitest";
import { googleRecurrence, isSupportedRecurrenceRule } from "./recurrence-rule.js";

describe("isSupportedRecurrenceRule", () => {
  it("accepts the four plain frequencies the apps offer", () => {
    for (const freq of ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"]) {
      expect(isSupportedRecurrenceRule(`FREQ=${freq}`)).toBe(true);
    }
  });
  it("accepts simple extra parts", () => {
    expect(isSupportedRecurrenceRule("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE")).toBe(true);
    expect(isSupportedRecurrenceRule("FREQ=DAILY;COUNT=10")).toBe(true);
    expect(isSupportedRecurrenceRule("FREQ=DAILY;UNTIL=20271231T000000Z")).toBe(true);
  });
  it("rejects prefixes, unknown frequencies and injected lines", () => {
    expect(isSupportedRecurrenceRule("RRULE:FREQ=DAILY")).toBe(false);
    expect(isSupportedRecurrenceRule("FREQ=HOURLY")).toBe(false);
    expect(isSupportedRecurrenceRule("FREQ=DAILY\nEXDATE:20270101")).toBe(false);
    expect(isSupportedRecurrenceRule("FREQ=DAILY;X-FOO=1")).toBe(false);
    expect(isSupportedRecurrenceRule("")).toBe(false);
  });
});

describe("googleRecurrence", () => {
  it("prefixes the rule as one RRULE line", () => {
    expect(googleRecurrence("FREQ=WEEKLY")).toEqual(["RRULE:FREQ=WEEKLY"]);
  });
});
