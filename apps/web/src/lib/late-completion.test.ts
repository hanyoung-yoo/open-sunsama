import { describe, it, expect } from "vitest";
import { lastBlockEnd, lateCompletionDetail } from "./late-completion";

const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m);

describe("lateCompletionDetail", () => {
  it("reports estimate overruns first", () => {
    expect(lateCompletionDetail({ id: "t", estimatedMins: 30, actualMins: 45 }, [], at(9))).toBe("+15분 초과");
  });

  it("reports finishing after the last block", () => {
    const blocks = [
      { taskId: "t", endTime: at(10) },
      { taskId: "t", endTime: at(11) },
      { taskId: "other", endTime: at(23) },
    ];
    expect(lateCompletionDetail({ id: "t" }, blocks, at(11, 30))).toBe("블록 종료(11:00) 이후 완료");
    expect(lateCompletionDetail({ id: "t" }, blocks, at(10, 30))).toBeNull();
  });

  it("is null without estimate, actual or blocks", () => {
    expect(lateCompletionDetail({ id: "t", estimatedMins: 30, actualMins: 0 }, [], at(9))).toBeNull();
    expect(lateCompletionDetail({ id: "t", estimatedMins: null, actualMins: 50 }, [], at(9))).toBeNull();
  });

  it("lastBlockEnd ignores other tasks and bad dates", () => {
    expect(lastBlockEnd("t", [{ taskId: "t", endTime: "nope" }, { taskId: null, endTime: at(9) }])).toBeNull();
  });
});
