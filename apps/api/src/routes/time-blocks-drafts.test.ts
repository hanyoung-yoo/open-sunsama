import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { signToken } from "../lib/jwt.js";
import { errorHandler } from "../middleware/error.js";
import { createMockDb, sqlOf } from "../test-utils/mock-db.js";

const mocks = vi.hoisted(() => ({ getDb: vi.fn(), publish: vi.fn() }));
vi.mock("@open-sunsama/database", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDb: mocks.getDb,
}));
vi.mock("../lib/websocket/index.js", () => ({ publishEvent: mocks.publish }));
import { timeBlocksRouter } from "./time-blocks.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const BLOCK = "0c8f6a3e-3f43-4c1f-9a51-1f9d1d3f7a10";
const CAL = "9b2d0f1e-8f43-4c1f-9a51-1f9d1d3f7a11";
const app = new Hono().route("/time-blocks", timeBlocksRouter).onError(errorHandler);
const token = signToken(USER);
const mock = createMockDb();
const req = (path: string, method = "GET", body?: unknown) =>
  app.request(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(mock.state, { results: [], values: [], sets: [], predicates: [] });
  mocks.getDb.mockReturnValue(mock.db);
});

describe("draft time blocks", () => {
  it("creates a draft without calendar links even if some are sent", async () => {
    mock.state.results = [[{ max: -1 }], [{ id: BLOCK, isDraft: true }]];
    const res = await req("/time-blocks", "POST", {
      title: "초안", date: "2026-12-04", startTime: "09:00", endTime: "10:00",
      isDraft: true, calendarId: CAL, externalEventId: CAL,
    });
    expect(res.status).toBe(201);
    expect(mock.state.values[0]).toMatchObject({ isDraft: true, calendarId: null, externalEventId: null });
  });

  it("creates confirmed blocks by default", async () => {
    mock.state.results = [[{ max: -1 }], [{ id: BLOCK }]];
    await req("/time-blocks", "POST", { title: "확정", date: "2026-12-04", startTime: "09:00", endTime: "10:00" });
    expect(mock.state.values[0]).toMatchObject({ isDraft: false });
  });

  it("confirms every draft on a day", async () => {
    mock.state.results = [[{ id: BLOCK, isDraft: false }]];
    const res = await req("/time-blocks/drafts/confirm", "POST", { date: "2026-12-04" });
    expect(res.status).toBe(200);
    expect(mock.state.sets[0]).toMatchObject({ isDraft: false });
    const where = sqlOf(mock.state.predicates[0]!);
    expect(where.sql).toContain('"is_draft"');
    expect(where.params).toEqual(expect.arrayContaining([USER, "2026-12-04", true]));
    expect(((await res.json()) as any).data).toHaveLength(1);
  });

  it("deletes only drafts of the day", async () => {
    mock.state.results = [[{ id: "a" }, { id: "b" }]];
    const res = await req("/time-blocks/drafts?date=2026-12-04", "DELETE");
    expect(((await res.json()) as any).data).toEqual({ deleted: 2 });
    const where = sqlOf(mock.state.predicates[0]!);
    expect(where.params).toEqual(expect.arrayContaining([USER, "2026-12-04", true]));
  });

  it("confirms one block and 404s on someone else's", async () => {
    mock.state.results = [[]];
    expect((await req(`/time-blocks/${BLOCK}/confirm`, "POST")).status).toBe(404);
    mock.state.results = [[{ id: BLOCK, date: "2026-12-04", isDraft: false }]];
    expect((await req(`/time-blocks/${BLOCK}/confirm`, "POST")).status).toBe(200);
  });

  it("filters the list by draft state", async () => {
    mock.state.results = [[{ count: 0 }], []];
    await req("/time-blocks?date=2026-12-04&draft=true");
    expect(sqlOf(mock.state.predicates[0]!).sql).toContain('"is_draft"');
  });

  it("busy merges events and confirmed blocks, skipping drafts", async () => {
    mock.state.results = [
      [{ timezone: "Asia/Seoul" }],
      [{ id: CAL }],
      [{ id: "e1", title: "회의", startTime: new Date("2026-12-04T00:00:00Z"), endTime: new Date("2026-12-04T01:00:00Z"), isAllDay: false, status: "confirmed", responseStatus: null }],
      [
        { id: "b1", title: "작업", startTime: "09:30", endTime: "11:00", isDraft: false, externalEventId: null },
        { id: "b2", title: "초안", startTime: "13:00", endTime: "14:00", isDraft: true, externalEventId: null },
      ],
    ];
    const res = await req("/time-blocks/busy?date=2026-12-04");
    const { data } = (await res.json()) as any;
    expect(data.intervals).toHaveLength(2);
    expect(data.merged).toEqual([{ start: "09:00", end: "11:00" }]);
  });
});
