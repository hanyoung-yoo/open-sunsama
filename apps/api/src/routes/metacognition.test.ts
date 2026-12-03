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
import { taskReasonsRouter, insightsRouter } from "./metacognition.js";
import { mergeCustomChips } from "../services/task-reasons.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const TASK = "0c8f6a3e-3f43-4c1f-9a51-1f9d1d3f7a10";
const app = new Hono()
  .route("/tasks", taskReasonsRouter)
  .route("/insights", insightsRouter)
  .onError(errorHandler);
const token = signToken(USER);
const mock = createMockDb();

function req(path: string, method = "GET", body?: unknown) {
  return app.request(path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const openTask = {
  id: TASK, userId: USER, title: "보고서", scheduledDate: "2026-12-03", completedAt: null,
  wontDoAt: null, timerStartedAt: null, rolloverCount: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  mock.state.results = [];
  mock.state.values = [];
  mock.state.sets = [];
  mock.state.predicates = [];
  mocks.getDb.mockReturnValue(mock.db);
});

describe("won't do", () => {
  it("closes the task, clears completion and records the reason", async () => {
    mock.state.results = [
      [openTask], // load task
      [], // running subtask timers
      [{ ...openTask, wontDoAt: new Date() }], // update returning
      [{ id: "r1", kind: "wont_do", chips: ["우선순위밀림"] }], // insert reason
      [{ preferences: { themeMode: "system" } }], // user prefs
    ];
    const res = await req(`/tasks/${TASK}/wont-do`, "POST", { chips: ["#우선순위밀림"] });
    expect(res.status).toBe(200);
    const set = mock.state.sets[0] as Record<string, unknown>;
    expect(set.wontDoAt).toBeInstanceOf(Date);
    expect(set.completedAt).toBeNull();
    expect(mock.state.values[0]).toMatchObject({ userId: USER, taskId: TASK, kind: "wont_do", chips: ["우선순위밀림"] });
    // A built-in chip is not saved as a custom one.
    expect(mock.state.sets).toHaveLength(1);
    expect(mocks.publish).toHaveBeenCalledWith(USER, "task:updated", expect.objectContaining({ taskId: TASK }));
  });

  it("records nothing when the reason sheet was skipped", async () => {
    mock.state.results = [[openTask], [], [{ ...openTask, wontDoAt: new Date() }]];
    const res = await req(`/tasks/${TASK}/wont-do`, "POST", {});
    expect(res.status).toBe(200);
    expect(mock.state.values).toHaveLength(0);
    expect(((await res.json()) as any).data.reason).toBeNull();
  });

  it("is scoped to the caller's own task", async () => {
    mock.state.results = [[]];
    const res = await req(`/tasks/${TASK}/wont-do`, "POST", {});
    expect(res.status).toBe(404);
    const where = sqlOf(mock.state.predicates[0]!);
    expect(where.params).toContain(USER);
  });

  it("reopens a won't-do task", async () => {
    mock.state.results = [[{ ...openTask, wontDoAt: new Date() }], [{ ...openTask }]];
    const res = await req(`/tasks/${TASK}/wont-do`, "DELETE");
    expect(res.status).toBe(200);
    expect(mock.state.sets[0]).toMatchObject({ wontDoAt: null });
  });
});

describe("reasons", () => {
  it("saves a late reason with a custom chip and remembers the chip", async () => {
    mock.state.results = [
      [openTask],
      [{ id: "r1" }],
      [{ preferences: { themeMode: "system", reasonChips: ["회의"] } }],
      [],
    ];
    const res = await req(`/tasks/${TASK}/reasons`, "POST", { kind: "late", chips: ["예상시간초과", "디버깅"], note: " 로그 " });
    expect(res.status).toBe(201);
    expect(mock.state.values[0]).toMatchObject({ kind: "late", chips: ["예상시간초과", "디버깅"], note: "로그" });
    expect(mock.state.sets[0]).toMatchObject({ preferences: { themeMode: "system", reasonChips: ["회의", "디버깅"] } });
  });

  it("rejects an empty reason", async () => {
    const res = await req(`/tasks/${TASK}/reasons`, "POST", { kind: "late", chips: [" #"] });
    expect(res.status).toBe(400);
  });

  it("rejects an unknown kind", async () => {
    const res = await req(`/tasks/${TASK}/reasons`, "POST", { kind: "lazy", chips: ["x"] });
    expect(res.status).toBe(400);
  });

  it("mergeCustomChips keeps the newest 20 and ignores built-ins", () => {
    expect(mergeCustomChips(undefined, ["돌발일정"])).toBeNull();
    expect(mergeCustomChips(["a"], ["a"])).toBeNull();
    const old = Array.from({ length: 20 }, (_, i) => `c${i}`);
    const merged = mergeCustomChips(old, ["new"])!;
    expect(merged).toHaveLength(20);
    expect(merged[19]).toBe("new");
    expect(merged[0]).toBe("c1");
  });
});

describe("carry-over", () => {
  it("moves the task, bumps rolloverCount and records an incomplete reason", async () => {
    mock.state.results = [
      [openTask],
      [{ ...openTask, scheduledDate: "2026-12-04", rolloverCount: 2 }],
      [], // blocks moved
      [{ id: "r1", kind: "incomplete" }],
      [{ preferences: null }],
    ];
    const res = await req(`/tasks/${TASK}/carry-over`, "POST", { scheduledDate: "2026-12-04", chips: ["돌발일정"] });
    expect(res.status).toBe(200);
    const set = mock.state.sets[0] as Record<string, unknown>;
    expect(set.scheduledDate).toBe("2026-12-04");
    expect(sqlOf(set.rolloverCount as never).sql).toContain('"rollover_count" + 1');
    expect(mock.state.values[0]).toMatchObject({ kind: "incomplete", chips: ["돌발일정"] });
  });

  it("refuses finished or won't-do tasks", async () => {
    mock.state.results = [[{ ...openTask, wontDoAt: new Date() }]];
    const res = await req(`/tasks/${TASK}/carry-over`, "POST", { scheduledDate: null });
    expect(res.status).toBe(400);
  });
});

describe("weekly insights", () => {
  it("normalizes weekStart to Monday in the user's timezone", async () => {
    mock.state.results = [[{ timezone: "Asia/Seoul" }], [], [], [], []];
    const res = await req(`/insights/weekly?weekStart=2026-12-03`);
    expect(res.status).toBe(200);
    const { data } = (await res.json()) as any;
    expect(data.weekStart).toBe("2026-11-30");
    expect(data.weekEnd).toBe("2026-12-06");
    expect(data.days).toHaveLength(7);
    expect(data.totals.rate).toBeNull();
  });
});
