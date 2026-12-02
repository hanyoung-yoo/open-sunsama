import { beforeEach, describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { signToken } from "../lib/jwt.js";
import { errorHandler } from "../middleware/error.js";
import { createMockDb } from "../test-utils/mock-db.js";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@open-sunsama/database", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getDb: mocks.getDb,
}));
import { dailyWrapsRouter, dailyPlansRouter, weeklyReviewsRouter } from "./rituals.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const app = new Hono()
  .route("/daily-wraps", dailyWrapsRouter)
  .route("/daily-plans", dailyPlansRouter)
  .route("/weekly-reviews", weeklyReviewsRouter)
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

beforeEach(() => {
  vi.clearAllMocks();
  mock.state.results = [];
  mock.state.values = [];
  mocks.getDb.mockReturnValue(mock.db);
});

describe("ritual routes", () => {
  it("returns null when no wrap exists for the date", async () => {
    mock.state.results = [[]];
    const res = await req("/daily-wraps/2026-12-02");
    expect(await res.json()).toEqual({ success: true, data: null });
  });

  it("rejects a malformed date", async () => {
    expect((await req("/daily-wraps/yesterday")).status).toBe(400);
  });

  it("upserts a daily wrap for the caller", async () => {
    const row = { id: "x", userId: USER, date: "2026-12-02", emoji: "😌" };
    mock.state.results = [[row]];
    const res = await req("/daily-wraps/2026-12-02", "PUT", {
      notes: "good day",
      emoji: "😌",
      highlights: [{ title: "Shipped M1" }],
      actualMins: 240,
    });
    expect(res.status).toBe(200);
    expect(mock.state.values[0]).toMatchObject({
      userId: USER,
      date: "2026-12-02",
      actualMins: 240,
    });
  });

  it("marks a plan completed with a timestamp", async () => {
    mock.state.results = [[{ id: "p" }]];
    await req("/daily-plans/2026-12-02", "PUT", { text: "plan", completed: true });
    const v = mock.state.values[0] as { completedAt: Date; text: string };
    expect(v.text).toBe("plan");
    expect(v.completedAt).toBeInstanceOf(Date);
  });

  it("saves weekly review notes", async () => {
    mock.state.results = [[{ id: "w" }]];
    const res = await req("/weekly-reviews/2026-11-30", "PUT", { reviewNotes: "ok" });
    expect(res.status).toBe(200);
    expect(mock.state.values[0]).toMatchObject({ userId: USER, weekStart: "2026-11-30" });
  });
});
