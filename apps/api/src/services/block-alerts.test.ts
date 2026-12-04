import { describe, expect, it } from "vitest";
import { nextPlanAfter, planBlockAlerts, slipReasons, type AlertBlockRow } from "./block-alerts.js";

const TZ = "Asia/Seoul";
const ON = { startNudgesEnabled: true, transitionAlertsEnabled: true, overrunAlertsEnabled: true, taskEndRemindersEnabled: true };
// 10:00-11:00 KST = 01:00-02:00 UTC
const base: AlertBlockRow = {
  id: "b1",
  date: "2026-12-04",
  startTime: "10:00",
  endTime: "11:00",
  startedAt: null,
  startNudgedAt: null,
  transitionNotifiedAt: null,
  overrunNotifiedAt: null,
  taskId: "t1",
  taskTitle: "기획서",
  firstStep: null,
  completedAt: null,
  wontDoAt: null,
  timerStartedAt: null,
};
const at = (utc: string) => new Date(`2026-12-04T${utc}:00Z`);
const kinds = (block: Partial<AlertBlockRow>, now: Date, prefs = ON) =>
  planBlockAlerts([{ ...base, ...block }], now, TZ, prefs).map((a) => a.kind);

describe("start nudge", () => {
  it("fires five minutes after start while the timer is off", () => {
    expect(kinds({}, at("01:04"))).toEqual([]);
    expect(kinds({}, at("01:05"))).toEqual(["start-nudge"]);
  });
  it("skips started, nudged, finished and toggled-off blocks", () => {
    expect(kinds({ startedAt: at("01:01") }, at("01:06"))).toEqual([]);
    expect(kinds({ startNudgedAt: at("01:05") }, at("01:06"))).toEqual([]);
    expect(kinds({ completedAt: at("00:30") }, at("01:06"))).toEqual([]);
    expect(kinds({ wontDoAt: at("00:30") }, at("01:06"))).toEqual([]);
    expect(kinds({}, at("01:06"), { ...ON, startNudgesEnabled: false })).toEqual([]);
  });
  it("goes quiet once it is too late to help", () => {
    expect(kinds({}, at("01:20"))).toEqual([]);
  });
});

describe("running timer", () => {
  const running = { timerStartedAt: at("00:40"), startedAt: at("00:40") };
  it("warns five minutes before the end", () => {
    expect(kinds(running, at("01:54"))).toEqual([]);
    expect(kinds(running, at("01:55"))).toEqual(["transition"]);
    expect(kinds({ ...running, transitionNotifiedAt: at("01:55") }, at("01:56"))).toEqual([]);
  });
  it("flags an overrun two minutes after the end", () => {
    expect(kinds(running, at("02:01"))).toEqual([]);
    expect(kinds(running, at("02:02"))).toEqual(["overrun-candidate"]);
    expect(kinds({ ...running, overrunNotifiedAt: at("02:02") }, at("02:03"))).toEqual([]);
  });
  it("hands a block whose timer stopped before the overrun check to the end fallback", () => {
    const stopped = { startedAt: at("00:40"), timerStartedAt: null };
    expect(kinds(stopped, at("02:01"))).toEqual([]);
    expect(kinds(stopped, at("02:02"))).toEqual(["end-fallback"]);
    expect(kinds({ ...stopped, overrunNotifiedAt: at("02:02") }, at("02:03"))).toEqual([]);
    expect(kinds(stopped, at("02:02"), { ...ON, taskEndRemindersEnabled: false })).toEqual([]);
    expect(kinds(stopped, at("02:02"), { ...ON, overrunAlertsEnabled: false })).toEqual([]);
    expect(kinds({ ...stopped, completedAt: at("02:01") }, at("02:02"))).toEqual([]);
    expect(kinds({ ...stopped, wontDoAt: at("02:01") }, at("02:02"))).toEqual([]);
    expect(kinds({ timerStartedAt: null }, at("02:02"))).toEqual([]); // never started
  });
  it("backfills the start of a block the timer was already running into", () => {
    const alerts = planBlockAlerts([{ ...base, timerStartedAt: at("00:10") }], at("01:03"), TZ, ON);
    expect(alerts).toEqual([expect.objectContaining({ kind: "backfill-start", startedAt: at("01:00") })]);
  });
});

describe("nextPlanAfter", () => {
  const intervals = [
    { id: "b1", title: "self", startMin: 600, endMin: 660 },
    { id: "e1", title: "점심", startMin: 720, endMin: 780 },
    { id: "e0", title: "회의", startMin: 660, endMin: 690 },
    { id: "e2", title: "나중", startMin: 900, endMin: 960 },
  ];
  it("finds the first plan starting at or after the end", () => {
    expect(nextPlanAfter("b1", 660, intervals, 60)?.title).toBe("회의");
  });
  it("ignores plans too far away", () => {
    expect(nextPlanAfter("b1", 800, intervals, 60)).toBeNull();
  });
});

describe("slipReasons", () => {
  const row = { ...base };
  it("is empty before trouble and for finished tasks", () => {
    expect(slipReasons(row, at("01:04"), TZ)).toEqual([]);
    expect(slipReasons({ ...row, completedAt: at("01:30") }, at("03:00"), TZ)).toEqual([]);
  });
  it("flags a block that never started", () => {
    expect(slipReasons(row, at("01:05"), TZ)).toEqual(["not_started"]);
    expect(slipReasons(row, at("02:30"), TZ)).toEqual(["ended_incomplete", "not_started"]);
  });
  it("flags an ended block whose timer still runs", () => {
    const running = { ...row, startedAt: at("01:00"), timerStartedAt: at("01:00") };
    expect(slipReasons(running, at("01:30"), TZ)).toEqual([]);
    expect(slipReasons(running, at("02:05"), TZ)).toEqual(["ended_incomplete", "overrunning"]);
  });
  it("only says ended for a started block left unfinished", () => {
    expect(slipReasons({ ...row, startedAt: at("01:02") }, at("02:30"), TZ)).toEqual(["ended_incomplete"]);
  });
});
