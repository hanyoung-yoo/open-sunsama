import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: vi.fn(async () => ({ data: { id: "event-1" } })),
  patch: vi.fn(async () => ({})),
  del: vi.fn(async () => ({})),
  create: vi.fn(),
  update: vi.fn(),
  get: vi.fn(),
  remove: vi.fn(async () => undefined),
}));
vi.mock("@/lib/api", () => ({
  getApiClient: () => ({ post: mocks.post, patch: mocks.patch, delete: mocks.del }),
  getApi: () => ({
    timeBlocks: { create: mocks.create, update: mocks.update, get: mocks.get, delete: mocks.remove },
    tasks: { get: vi.fn() },
  }),
}));
vi.mock("@/hooks/useCalendars", () => ({ fetchCalendars: vi.fn(async () => []) }));
vi.mock("@/lib/task-calendar", () => ({
  getTaskCalendarId: () => "cal-1",
  selectTaskCalendarId: () => "cal-1",
}));

import {
  createTimeBlockWithMirror,
  deleteTimeBlockWithMirror,
  updateTimeBlockWithMirror,
} from "./time-block-writes";

/** A block as the api-client returns it: Date start/end plus the raw date. */
function clientBlock(overrides: Record<string, unknown> = {}) {
  return {
    id: "b1",
    userId: "u1",
    taskId: null,
    title: "기획서",
    date: "2026-12-03",
    startTime: new Date(2026, 11, 3, 9, 0),
    endTime: new Date(2026, 11, 3, 10, 0),
    color: null,
    notes: null,
    isDraft: false,
    calendarId: null,
    externalEventId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockImplementation(async (id: string, data: Record<string, unknown>) => clientBlock({ id, ...data }));
});

describe("time block writes mirror to the calendar", () => {
  it("writes a new block as a calendar event", async () => {
    mocks.create.mockResolvedValue(clientBlock());
    await createTimeBlockWithMirror({ title: "기획서", startTime: new Date(), endTime: new Date() });
    await vi.waitFor(() => expect(mocks.post).toHaveBeenCalled());
    const body = (mocks.post.mock.calls[0] as unknown[])[1] as Record<string, string>;
    expect(body.calendarId).toBe("cal-1");
    expect(new Date(body.startTime!).getTime()).toBe(new Date(2026, 11, 3, 9, 0).getTime());
    await vi.waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith("b1", { calendarId: "cal-1", externalEventId: "event-1" })
    );
  });

  it("moves the existing event when a mirrored block is edited", async () => {
    mocks.update.mockResolvedValueOnce(
      clientBlock({ calendarId: "cal-1", externalEventId: "event-9", startTime: new Date(2026, 11, 3, 14, 0), endTime: new Date(2026, 11, 3, 15, 0) })
    );
    await updateTimeBlockWithMirror("b1", { startTime: new Date(2026, 11, 3, 14, 0) });
    await vi.waitFor(() => expect(mocks.patch).toHaveBeenCalled());
    const [path, body] = mocks.patch.mock.calls[0] as unknown as [string, Record<string, string>];
    expect(path).toBe("calendar-events/event-9");
    expect(new Date(body.startTime!).getHours()).toBe(14);
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it("removes the event when the block is deleted", async () => {
    mocks.get.mockResolvedValue(clientBlock({ calendarId: "cal-1", externalEventId: "event-9" }));
    await deleteTimeBlockWithMirror("b1");
    expect(mocks.remove).toHaveBeenCalledWith("b1");
    await vi.waitFor(() => expect(mocks.del).toHaveBeenCalledWith("calendar-events/event-9"));
  });

  it("logs instead of swallowing a failed event write", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    mocks.post.mockRejectedValueOnce(new Error("read-only calendar"));
    mocks.create.mockResolvedValue(clientBlock());
    await createTimeBlockWithMirror({ title: "기획서", startTime: new Date(), endTime: new Date() });
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith("[calendar-mirror] create failed", expect.any(Error)));
    warn.mockRestore();
  });
});
