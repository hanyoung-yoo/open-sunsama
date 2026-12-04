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
    mock.state.results = [
      [{ id: BLOCK, isDraft: true, replacesBlockId: null }],
      [{ id: BLOCK, isDraft: true, replacesBlockId: null }], // locked re-read
      [{ id: BLOCK, isDraft: false }],
    ];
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
    mock.state.results = [
      [{ id: BLOCK, date: "2026-12-04", isDraft: true, replacesBlockId: null }],
      [{ id: BLOCK, date: "2026-12-04", isDraft: true, replacesBlockId: null }],
      [{ id: BLOCK, date: "2026-12-04", isDraft: false }],
    ];
    expect((await req(`/time-blocks/${BLOCK}/confirm`, "POST")).status).toBe(200);
    expect(mock.state.sets[0]).toMatchObject({ isDraft: false, replacesBlockId: null });
  });

  it("confirming a re-plan draft deletes the old block and takes over its event", async () => {
    const OLD = "5d1f2c3b-4a5e-4f60-8a71-92b3c4d5e6f7";
    mock.state.results = [
      [{ id: BLOCK, date: "2026-12-04", isDraft: true, replacesBlockId: OLD }],
      [{ id: BLOCK, date: "2026-12-04", isDraft: true, replacesBlockId: OLD }], // locked re-read
      [{ id: OLD, calendarId: CAL, externalEventId: "ev-1", isDraft: false }], // delete … returning
      [{ id: BLOCK, date: "2026-12-04", isDraft: false, calendarId: CAL, externalEventId: "ev-1" }],
    ];
    const res = await req(`/time-blocks/${BLOCK}/confirm`, "POST");
    const { data } = (await res.json()) as any;
    expect(data.replacedBlockId).toBe(OLD);
    expect(mock.state.sets[0]).toMatchObject({ isDraft: false, calendarId: CAL, externalEventId: "ev-1" });
    const del = sqlOf(mock.state.predicates[2]!);
    expect(del.params).toEqual(expect.arrayContaining([OLD, USER, false]));
    expect(mocks.publish).toHaveBeenCalledWith(USER, "timeblock:deleted", expect.objectContaining({ timeBlockId: OLD }));
  });

  it("a draft may only replace one of the user's confirmed blocks", async () => {
    const OLD = "5d1f2c3b-4a5e-4f60-8a71-92b3c4d5e6f7";
    const body = { title: "재계획", date: "2026-12-04", startTime: "15:00", endTime: "16:00", isDraft: true, replacesBlockId: OLD };
    mock.state.results = [[]];
    expect((await req("/time-blocks", "POST", body)).status).toBe(404);
    mock.state.results = [[{ id: OLD, isDraft: true }]];
    expect((await req("/time-blocks", "POST", body)).status).toBe(400);
    mock.state.results = [[{ id: OLD, isDraft: false }], [], [{ max: 0 }], [{ id: BLOCK }]];
    expect((await req("/time-blocks", "POST", body)).status).toBe(201);
    expect(mock.state.values[0]).toMatchObject({ isDraft: true, replacesBlockId: OLD });
  });

  it("drops replacesBlockId on confirmed blocks", async () => {
    mock.state.results = [[{ max: 0 }], [{ id: BLOCK }]];
    await req("/time-blocks", "POST", {
      title: "확정", date: "2026-12-04", startTime: "15:00", endTime: "16:00",
      replacesBlockId: "5d1f2c3b-4a5e-4f60-8a71-92b3c4d5e6f7",
    });
    expect(mock.state.values[0]).toMatchObject({ isDraft: false, replacesBlockId: null });
  });

  it("lists slipped blocks with reason codes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z")); // 12:00 Seoul
    try {
      const task = (over: object) => ({ id: "t", title: "x", completedAt: null, wontDoAt: null, timerStartedAt: null, ...over });
      const blk = (id: string, startTime: string, endTime: string, over: object = {}) => ({
        id, date: "2026-12-04", startTime, endTime, startedAt: null, ...over,
      });
      mock.state.results = [
        [{ timezone: "Asia/Seoul" }],
        [
          { timeBlock: blk("missed", "09:00", "10:00"), task: task({}) },
          { timeBlock: blk("done", "10:00", "11:00", { startedAt: new Date("2026-12-04T01:00:00Z") }), task: task({ completedAt: new Date() }) },
          { timeBlock: blk("over", "10:30", "11:50", { startedAt: new Date("2026-12-04T01:30:00Z") }), task: task({ timerStartedAt: new Date("2026-12-04T01:30:00Z") }) },
          { timeBlock: blk("later", "15:00", "16:00"), task: task({}) },
        ],
      ];
      const res = await req("/time-blocks/slipped?date=2026-12-04");
      const { data } = (await res.json()) as any;
      expect(data.timezone).toBe("Asia/Seoul");
      expect(data.blocks.map((b: any) => [b.id, b.reasons])).toEqual([
        ["missed", ["ended_incomplete", "not_started"]],
        ["over", ["ended_incomplete", "overrunning"]],
      ]);
    } finally {
      vi.useRealTimers();
    }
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

describe("replacement drafts (one original, many drafts)", () => {
  const OLD = "5d1f2c3b-4a5e-4f60-8a71-92b3c4d5e6f7";
  const D2 = "7e2a1b0c-5d6f-4a70-9b81-a3b4c5d6e7f8";
  const draft = (id: string, extra = {}) => ({ id, title: "재계획", date: "2026-12-04", isDraft: true, replacesBlockId: OLD, ...extra });

  it("deleting the original deletes its replacement draft in the same statement, so confirm-all succeeds", async () => {
    mock.state.results = [
      [{ id: OLD, date: "2026-12-04", isDraft: false }],
      [{ id: OLD, date: "2026-12-04" }, { id: BLOCK, date: "2026-12-04" }], // delete … returning
    ];
    expect((await req(`/time-blocks/${OLD}`, "DELETE")).status).toBe(200);
    expect(mock.db.delete).toHaveBeenCalledTimes(1);
    const del = sqlOf(mock.state.predicates[1]!);
    expect(del.sql).toMatch(/or .*"is_draft" = \$\d+ and "time_blocks"\."replaces_block_id" in \(select "time_blocks"\."id" from "time_blocks" where/);
    expect(del.params).toEqual(expect.arrayContaining([OLD, USER, true]));
    expect(mocks.publish).toHaveBeenCalledWith(USER, "timeblock:deleted", expect.objectContaining({ timeBlockId: BLOCK }));

    // The day has no drafts left: confirm-all goes through.
    mock.state.results = [[]];
    const res = await req("/time-blocks/drafts/confirm", "POST", { date: "2026-12-04" });
    expect(res.status).toBe(200);
  });

  it("refuses a second replacement draft for the same block", async () => {
    const body = { title: "재계획", date: "2026-12-04", startTime: "17:00", endTime: "18:00", isDraft: true, replacesBlockId: OLD };
    mock.state.results = [[{ id: OLD, isDraft: false }], [{ id: BLOCK }]];
    const res = await req("/time-blocks", "POST", body);
    expect(res.status).toBe(409);
    expect(((await res.json()) as any).error.message).toContain("이미 있습니다");
    expect(mock.state.values).toHaveLength(0);
    const dup = sqlOf(mock.state.predicates[1]!);
    expect(dup.sql).toContain('"replaces_block_id"');
    expect(dup.params).toEqual(expect.arrayContaining([USER, true, OLD]));
  });

  it("PATCH excludes the draft itself from the one-draft check and refuses a confirm that skips the original", async () => {
    mock.state.results = [[draft(BLOCK)], [{ id: OLD, isDraft: false }], [], [draft(BLOCK, { replacesBlockId: OLD })]];
    expect((await req(`/time-blocks/${BLOCK}`, "PATCH", { replacesBlockId: OLD })).status).toBe(200);
    expect(sqlOf(mock.state.predicates[2]!).params).toEqual(expect.arrayContaining([BLOCK]));

    mock.state.results = [[draft(BLOCK)]];
    const res = await req(`/time-blocks/${BLOCK}`, "PATCH", { isDraft: false });
    expect(res.status).toBe(400);
    expect(mock.state.sets).toHaveLength(1);
  });

  it("confirming a draft whose original is already gone fails instead of becoming a plain block", async () => {
    mock.state.results = [[draft(D2)], [draft(D2)], [] /* original already deleted */];
    const res = await req(`/time-blocks/${D2}/confirm`, "POST");
    expect(res.status).toBe(409);
    expect(((await res.json()) as any).error.message).toContain("이미 다른 초안으로 대체되었거나 삭제");
    expect(mock.state.sets).toHaveLength(0); // the draft was never flipped
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("bulk confirm fails as a whole when two drafts replace the same block", async () => {
    mock.state.results = [
      [draft(BLOCK), draft(D2)],
      [draft(BLOCK)], [{ id: OLD, isDraft: false, externalEventId: null }], [{ ...draft(BLOCK), isDraft: false }],
      [draft(D2)], [], // second draft: original already deleted by the first
    ];
    const res = await req("/time-blocks/drafts/confirm", "POST", { date: "2026-12-04" });
    expect(res.status).toBe(409);
    // The thrown error rolls the transaction back, so nothing is published.
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("a retried or concurrent confirm of an already confirmed draft returns it without deleting anything", async () => {
    const done = { ...draft(BLOCK), isDraft: false, replacesBlockId: null };
    mock.state.results = [[draft(BLOCK)], [done] /* locked re-read: someone else confirmed it */, [done]];
    const res = await req(`/time-blocks/${BLOCK}/confirm`, "POST");
    expect(res.status).toBe(200);
    expect(((await res.json()) as any).data).toMatchObject({ id: BLOCK, isDraft: false, replacedBlockId: null });
    expect(mock.db.delete).not.toHaveBeenCalled();
    expect(mock.state.sets).toHaveLength(0);
  });

  it("bulk confirm skips drafts another request already confirmed", async () => {
    mock.state.results = [[draft(BLOCK)], [{ ...draft(BLOCK), isDraft: false }]];
    const res = await req("/time-blocks/drafts/confirm", "POST", { date: "2026-12-04" });
    expect(((await res.json()) as any).data).toEqual([]);
    expect(mock.db.delete).not.toHaveBeenCalled();
  });

  it("locks each draft row while confirming", async () => {
    const forSpy = vi.fn();
    const select = mock.db.select as ReturnType<typeof vi.fn>;
    select.mockImplementationOnce(select.getMockImplementation()!);
    select.mockImplementationOnce(() => {
      const c = (select.getMockImplementation() as () => any)();
      const from = c.from;
      c.from = (...a: unknown[]) => {
        const n = from(...a);
        const where = n.where;
        n.where = (p: unknown) => {
          const w = where(p);
          w.for = (mode: string) => { forSpy(mode); return w; };
          return w;
        };
        return n;
      };
      return c;
    });
    mock.state.results = [[{ ...draft(BLOCK), replacesBlockId: null }], [{ ...draft(BLOCK), replacesBlockId: null }], [{ id: BLOCK, isDraft: false }]];
    await req(`/time-blocks/${BLOCK}/confirm`, "POST");
    expect(forSpy).toHaveBeenCalledWith("update");
  });
});
