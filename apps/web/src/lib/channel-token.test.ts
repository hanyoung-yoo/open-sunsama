import { describe, expect, it } from "vitest";
import { findChannelToken } from "./channel-token";

describe("findChannelToken", () => {
  it("finds a bare # at the end", () => {
    expect(findChannelToken("Write report #")).toEqual({ start: 13, query: "" });
  });
  it("finds the partial name", () => {
    expect(findChannelToken("#wor")).toEqual({ start: 0, query: "wor" });
    expect(findChannelToken("Call mom #fam")).toEqual({ start: 9, query: "fam" });
  });
  it("ignores # inside a word or followed by a space", () => {
    expect(findChannelToken("issue#12")).toBeNull();
    expect(findChannelToken("#work done")).toBeNull();
    expect(findChannelToken("plain title")).toBeNull();
  });
  it("handles Korean names", () => {
    expect(findChannelToken("보고서 #일")).toEqual({ start: 4, query: "일" });
  });
});
