import { describe, expect, it } from "vitest";
import { dateRangeFilter } from "./time-block-range";

describe("dateRangeFilter", () => {
  it("asks the API for the local days in view", () => {
    expect(
      dateRangeFilter(new Date(2026, 11, 1, 0, 0), new Date(2026, 11, 7, 23, 59, 59))
    ).toEqual({ from: "2026-12-01", to: "2026-12-07", limit: 500 });
  });
});
