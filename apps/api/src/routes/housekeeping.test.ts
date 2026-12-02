import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { signToken } from "../lib/jwt.js";
import { errorHandler } from "../middleware/error.js";
import { createMockDb, sqlOf } from "../test-utils/mock-db.js";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@open-sunsama/database", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDb: mocks.getDb,
}));
import { tasksRouter } from "./tasks.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const app = new Hono().route("/tasks", tasksRouter).onError(errorHandler);
const token = signToken(USER);
const mock = createMockDb();

function post(body: unknown) {
  return app.request("/tasks/housekeeping", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mock.state.results = [];
  mock.state.predicates = [];
  mock.state.values = [];
  mock.state.sets = [];
  mocks.getDb.mockReturnValue(mock.db);
});

describe("POST /tasks/housekeeping", () => {
  it("requires authentication", async () => {
    const res = await app.request("/tasks/housekeeping", { method: "POST" });
    expect(res.status).toBe(401);
  });

  it("rejects a malformed date", async () => {
    const res = await post({ today: "tomorrow" });
    expect(res.status).toBe(400);
  });

  it("wakes due snoozed tasks onto today, after the existing ones", async () => {
    mock.state.results = [
      [{ id: "t1" }, { id: "t2" }], // snoozed and due
      [{ max: 3 }], // last position today
      [], // update t1
      [], // update t2
      [{ preferences: { autoArchiveAfterDays: 10 } }],
      [], // nothing stale
    ];
    const res = await post({ today: "2026-12-03" });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: { woken: number; archived: number } };
    expect(json.data).toEqual({ woken: 2, archived: 0 });
    expect(mock.state.sets[0]).toMatchObject({ scheduledDate: "2026-12-03", snoozeUntil: null, position: 4 });
    expect(mock.state.sets[1]).toMatchObject({ position: 5 });
  });

  it("archives stale unscheduled tasks, scoped to the user", async () => {
    mock.state.results = [
      [], // nothing snoozed
      [{ preferences: {} }],
      [{ id: "old1" }],
    ];
    const res = await post({ today: "2026-12-03" });
    const json = (await res.json()) as { data: { woken: number; archived: number } };
    expect(json.data).toEqual({ woken: 0, archived: 1 });
    expect(mock.state.sets[0]).toHaveProperty("archivedAt");
    const q = sqlOf(mock.state.predicates.at(-1)!);
    expect(q.sql).toContain('"user_id"');
    expect(q.sql).toContain("is null");
    expect(q.params).toContain(USER);
  });
});
