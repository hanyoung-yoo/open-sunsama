import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: vi.fn(async () => ({ data: { id: "event-1" } })),
  patch: vi.fn(async () => ({})),
  update: vi.fn(async () => ({})),
}));
vi.mock("@/lib/api", () => ({
  getApiClient: () => ({ post: mocks.post, patch: mocks.patch, delete: vi.fn() }),
  getApi: () => ({ timeBlocks: { update: mocks.update }, tasks: { get: vi.fn() } }),
}));
vi.mock("@/hooks/useCalendars", () => ({ fetchCalendars: vi.fn(async () => []) }));
vi.mock("@/lib/task-calendar", () => ({
  getTaskCalendarId: () => "cal-1",
  selectTaskCalendarId: () => "cal-1",
}));

import { blockInterval, mirrorSync, shouldMirror } from "./calendar-mirror";

const block = {
  id: "b1",
  title: "기획서",
  taskId: null,
  date: "2026-12-03",
  startTime: "09:00",
  endTime: "10:00",
  calendarId: null,
  externalEventId: null,
};

beforeEach(() => vi.clearAllMocks());

describe("blockInterval", () => {
  it("turns a local date and HH:MM into instants", () => {
    const { start, end } = blockInterval({ date: "2026-12-03", startTime: "09:30", endTime: "10:15" });
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(3);
    expect([start.getHours(), start.getMinutes()]).toEqual([9, 30]);
    expect((end.getTime() - start.getTime()) / 60000).toBe(45);
  });
  it("accepts a full timestamp for the date", () => {
    const { start } = blockInterval({ date: "2026-12-03T00:00:00.000Z", startTime: "08:00", endTime: "09:00" });
    expect(start.getDate()).toBe(3);
  });
});

describe("draft blocks and the calendar mirror", () => {
  it("never writes a draft block to the calendar", async () => {
    expect(shouldMirror({ isDraft: true })).toBe(false);
    await mirrorSync({ ...block, isDraft: true });
    expect(mocks.post).not.toHaveBeenCalled();
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it("writes the block once it is confirmed", async () => {
    expect(shouldMirror({ isDraft: false })).toBe(true);
    await mirrorSync({ ...block, isDraft: false });
    expect(mocks.post).toHaveBeenCalledWith(
      "calendar-events",
      expect.objectContaining({ calendarId: "cal-1", title: "기획서" })
    );
    expect(mocks.update).toHaveBeenCalledWith("b1", { calendarId: "cal-1", externalEventId: "event-1" });
  });
});
