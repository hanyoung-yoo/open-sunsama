import { describe, it, expect } from "vitest";
import {
  allDayEventTimes,
  combineDateTime,
  defaultChannelId,
  formRange,
  initialFormTimes,
  repeatRule,
  shiftEndWithStart,
  taskCreatePlan,
} from "./create-sheet";

describe("repeatRule", () => {
  it("maps each repeat option to an RRULE body", () => {
    expect(repeatRule("none")).toBeNull();
    expect(repeatRule("daily")).toBe("FREQ=DAILY");
    expect(repeatRule("weekly")).toBe("FREQ=WEEKLY");
    expect(repeatRule("monthly")).toBe("FREQ=MONTHLY");
    expect(repeatRule("yearly")).toBe("FREQ=YEARLY");
  });
});

describe("combineDateTime", () => {
  it("builds a local time", () => {
    const d = combineDateTime("2026-12-03", "14:30")!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 3, 14, 30,
    ]);
  });
  it("rejects malformed parts", () => {
    expect(combineDateTime("2026-12-3", "14:30")).toBeNull();
    expect(combineDateTime("2026-12-03", "")).toBeNull();
  });
});

describe("formRange", () => {
  const base = { startDate: "2026-12-03", startTime: "09:00", endDate: "2026-12-03", endTime: "10:15", allDay: false };
  it("accepts a timed range", () => {
    const r = formRange(base);
    expect(r.ok).toBe(true);
  });
  it("rejects an end at or before the start", () => {
    expect(formRange({ ...base, endTime: "09:00" })).toEqual({
      ok: false,
      error: "종료 시간이 시작 시간보다 늦어야 해요",
    });
  });
  it("lets a timed range cross midnight", () => {
    expect(formRange({ ...base, startTime: "23:00", endDate: "2026-12-04", endTime: "00:30" }).ok).toBe(true);
  });
  it("all-day: one day is fine, an end day before the start is not", () => {
    expect(formRange({ ...base, allDay: true }).ok).toBe(true);
    expect(formRange({ ...base, allDay: true, endDate: "2026-12-02" }).ok).toBe(false);
  });
});

describe("allDayEventTimes", () => {
  it("sends UTC midnights with an exclusive end", () => {
    const { start, end } = allDayEventTimes(new Date(2026, 11, 3), new Date(2026, 11, 4));
    expect(start.toISOString()).toBe("2026-12-03T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-05T00:00:00.000Z");
  });
});

describe("taskCreatePlan", () => {
  it("creates the task on the start day with the block's length, plus the block", () => {
    const start = new Date(2026, 11, 3, 14, 0);
    const end = new Date(2026, 11, 3, 15, 30);
    expect(taskCreatePlan({ title: "  보고서 쓰기 ", start, end, allDay: false, channelId: "ch1" })).toEqual({
      task: { title: "보고서 쓰기", scheduledDate: "2026-12-03", channelId: "ch1", estimatedMins: 90 },
      block: { startTime: start, endTime: end },
    });
  });
  it("all-day makes only the dated task, without a block or estimate", () => {
    const plan = taskCreatePlan({
      title: "장보기",
      start: new Date(2026, 11, 3),
      end: new Date(2026, 11, 3),
      allDay: true,
      channelId: null,
    });
    expect(plan).toEqual({ task: { title: "장보기", scheduledDate: "2026-12-03" }, block: null });
  });
});

describe("defaultChannelId", () => {
  it("prefers 일반", () => {
    expect(
      defaultChannelId([
        { id: "a", name: "회사", archived: false, position: 0 },
        { id: "b", name: "일반", archived: false, position: 3 },
      ])
    ).toBe("b");
  });
  it("falls back to the first open channel, else null", () => {
    expect(
      defaultChannelId([
        { id: "a", name: "회사", archived: true, position: 0 },
        { id: "c", name: "개인", archived: false, position: 2 },
        { id: "d", name: "투자", archived: false, position: 1 },
      ])
    ).toBe("d");
    expect(defaultChannelId([])).toBeNull();
  });
});

describe("initialFormTimes / shiftEndWithStart", () => {
  it("prefills from the dragged range", () => {
    expect(initialFormTimes(new Date(2026, 11, 3, 9, 15), new Date(2026, 11, 3, 10, 0))).toEqual({
      startDate: "2026-12-03",
      startTime: "09:15",
      endDate: "2026-12-03",
      endTime: "10:00",
      allDay: false,
    });
  });
  it("a block ending at midnight ends on the next day at 00:00", () => {
    const f = initialFormTimes(new Date(2026, 11, 3, 23, 0), new Date(2026, 11, 4, 0, 0));
    expect([f.endDate, f.endTime]).toEqual(["2026-12-04", "00:00"]);
    expect(formRange(f).ok).toBe(true);
  });
  it("moving the start keeps the duration", () => {
    const prev = initialFormTimes(new Date(2026, 11, 3, 9, 0), new Date(2026, 11, 3, 10, 30));
    expect(shiftEndWithStart(prev, "2026-12-03", "23:00")).toEqual({
      endDate: "2026-12-04",
      endTime: "00:30",
    });
    expect(shiftEndWithStart(prev, "2026-12-05", "09:00")).toEqual({
      endDate: "2026-12-05",
      endTime: "10:30",
    });
  });
});
