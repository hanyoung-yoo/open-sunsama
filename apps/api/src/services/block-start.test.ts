import { describe, expect, it } from "vitest";
import {
  blockStartInstant,
  candidateDates,
  pickStartedBlock,
  retimeResetFields,
  startedOnTime,
} from "./block-start.js";

const TZ = "Asia/Seoul"; // UTC+9, no DST
const block = (id: string, startTime: string, endTime: string, date = "2026-12-04") => ({
  id,
  date,
  startTime,
  endTime,
});

describe("blockStartInstant", () => {
  it("reads the wall clock in the user's timezone", () => {
    expect(blockStartInstant(block("a", "10:00", "11:00"), TZ).toISOString()).toBe(
      "2026-12-04T01:00:00.000Z"
    );
  });
});

describe("pickStartedBlock", () => {
  const blocks = [block("late", "14:00", "15:00"), block("early", "10:00", "11:00")];

  it("matches a timer started inside a block", () => {
    const now = new Date("2026-12-04T01:20:00Z"); // 10:20 KST
    expect(pickStartedBlock(blocks, now, TZ)?.id).toBe("early");
  });

  it("matches a timer started up to 30 minutes early", () => {
    const now = new Date("2026-12-04T00:31:00Z"); // 09:31 KST
    expect(pickStartedBlock(blocks, now, TZ)?.id).toBe("early");
  });

  it("ignores timers far from any block or after it ended", () => {
    expect(pickStartedBlock(blocks, new Date("2026-12-04T00:20:00Z"), TZ)).toBeNull(); // 09:20
    expect(pickStartedBlock(blocks, new Date("2026-12-04T02:00:00Z"), TZ)).toBeNull(); // 11:00
  });

  it("picks the earliest block when two windows overlap", () => {
    const overlap = [block("b", "10:30", "11:30"), block("a", "10:00", "11:00")];
    expect(pickStartedBlock(overlap, new Date("2026-12-04T01:15:00Z"), TZ)?.id).toBe("a");
  });
});

describe("startedOnTime", () => {
  const b = block("a", "10:00", "11:00");
  it("counts starts within ten minutes either side", () => {
    expect(startedOnTime({ ...b, startedAt: new Date("2026-12-04T00:51:00Z") }, TZ)).toBe(true);
    expect(startedOnTime({ ...b, startedAt: new Date("2026-12-04T01:10:00Z") }, TZ)).toBe(true);
  });
  it("does not count late, early or missing starts", () => {
    expect(startedOnTime({ ...b, startedAt: new Date("2026-12-04T01:11:00Z") }, TZ)).toBe(false);
    expect(startedOnTime({ ...b, startedAt: new Date("2026-12-04T00:45:00Z") }, TZ)).toBe(false);
    expect(startedOnTime({ ...b, startedAt: null }, TZ)).toBe(false);
  });
});

describe("retimeResetFields", () => {
  const b = block("a", "10:00", "11:00");
  it("clears the start when the start moves and the end alerts when the end moves", () => {
    expect(retimeResetFields(b, b)).toEqual({});
    expect(Object.keys(retimeResetFields(b, { ...b, startTime: "10:30" }))).toEqual(["startedAt", "startNudgedAt"]);
    expect(Object.keys(retimeResetFields(b, { ...b, endTime: "11:30" }))).toEqual(["transitionNotifiedAt", "overrunNotifiedAt"]);
    expect(Object.keys(retimeResetFields(b, { ...b, date: "2026-12-05" }))).toHaveLength(4);
  });
});

describe("candidateDates", () => {
  it("is the local today and tomorrow", () => {
    expect(candidateDates(new Date("2026-12-04T15:30:00Z"), TZ)).toEqual([
      "2026-12-05",
      "2026-12-06",
    ]);
  });
});
