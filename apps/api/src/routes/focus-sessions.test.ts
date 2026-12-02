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
import { focusSessionsRouter } from "./focus-sessions.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const TASK = "8d796a75-0c5f-47b3-8eb9-792663fbbdba";
const SESSION = "0d4b6f0a-3b7c-4a55-9d0e-2f1f6f0f9c11";
const app = new Hono().route("/focus-sessions", focusSessionsRouter).onError(errorHandler);
const token = signToken(USER);
const mock = createMockDb();

function req(path: string, method = "GET", body?: unknown) {
  return app.request(`/focus-sessions${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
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

describe("focus-sessions routes", () => {
  it("requires authentication", async () => {
    expect((await app.request("/focus-sessions")).status).toBe(401);
  });

  it("records a focus phase for an owned task", async () => {
    mock.state.results = [[{ id: TASK }], [{ id: SESSION, kind: "focus", targetMins: 25 }]];
    const res = await req("", "POST", { taskId: TASK, kind: "focus", targetMins: 25 });
    expect(res.status).toBe(201);
    expect(mock.state.values[0]).toMatchObject({ userId: USER, taskId: TASK, kind: "focus", targetMins: 25 });
  });

  it("rejects a task the user doesn't own", async () => {
    mock.state.results = [[]];
    const res = await req("", "POST", { taskId: TASK, kind: "break", targetMins: 5 });
    expect(res.status).toBe(400);
    expect(mock.db.insert).not.toHaveBeenCalled();
  });

  it("rejects an unknown kind and an absurd length", async () => {
    expect((await req("", "POST", { kind: "nap", targetMins: 5 })).status).toBe(400);
    expect((await req("", "POST", { kind: "focus", targetMins: 9999 })).status).toBe(400);
  });

  it("finishes a session scoped to the user", async () => {
    mock.state.results = [[{ id: SESSION, status: "completed" }]];
    const res = await req(`/${SESSION}`, "PATCH", { status: "completed" });
    expect(res.status).toBe(200);
    expect(mock.state.sets[0]).toMatchObject({ status: "completed" });
    expect(sqlOf(mock.state.predicates[0]!).params).toContain(USER);
  });

  it("404s when finishing someone else's session", async () => {
    mock.state.results = [[]];
    expect((await req(`/${SESSION}`, "PATCH", { status: "cancelled" })).status).toBe(404);
  });
});
