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
import { channelsRouter } from "./channels.js";

const USER = "b1593d7c-102c-49df-8fa8-5e5fc70abe03";
const CH = "8d796a75-0c5f-47b3-8eb9-792663fbbdba";
const app = new Hono().route("/channels", channelsRouter).onError(errorHandler);
const token = signToken(USER);
const mock = createMockDb();

function req(path: string, method = "GET", body?: unknown) {
  return app.request(`/channels${path}`, {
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

describe("channels routes", () => {
  it("requires authentication", async () => {
    const res = await app.request("/channels");
    expect(res.status).toBe(401);
  });

  it("creates the default channel on first list", async () => {
    const created = { id: CH, userId: USER, name: "일반" };
    // select default (none) -> insert returning -> list
    mock.state.results = [[], [created], [created]];
    const res = await req("");
    expect(res.status).toBe(200);
    expect(mock.db.insert).toHaveBeenCalledTimes(1);
    expect(mock.state.values[0]).toMatchObject({ userId: USER, name: "일반" });
    const json = (await res.json()) as { data: unknown[] };
    expect(json.data).toHaveLength(1);
  });

  it("rejects a duplicate channel name", async () => {
    mock.state.results = [[{ id: CH }]];
    const res = await req("", "POST", { name: "Work" });
    expect(res.status).toBe(409);
    expect(mock.db.insert).not.toHaveBeenCalled();
  });

  it("validates the color", async () => {
    const res = await req("", "POST", { name: "Work", color: "red" });
    expect(res.status).toBe(400);
  });

  it("scopes updates to the caller and 404s on someone else's channel", async () => {
    mock.state.results = [[]];
    const res = await req(`/${CH}`, "PATCH", { color: "#112233" });
    expect(res.status).toBe(404);
    const q = sqlOf(mock.state.predicates[0]!);
    expect(q.sql).toContain('"user_id"');
    expect(q.params).toEqual(expect.arrayContaining([USER, CH]));
  });

  it("refuses to delete the default channel", async () => {
    mock.state.results = [[{ id: CH, userId: USER, name: "일반" }]];
    const res = await req(`/${CH}`, "DELETE");
    expect(res.status).toBe(400);
    expect(mock.db.delete).not.toHaveBeenCalled();
  });

  it("deletes another channel", async () => {
    mock.state.results = [[{ id: CH, userId: USER, name: "Work" }], []];
    const res = await req(`/${CH}`, "DELETE");
    expect(res.status).toBe(200);
    expect(mock.db.delete).toHaveBeenCalledTimes(1);
  });
});
