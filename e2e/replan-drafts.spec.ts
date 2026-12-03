import { expect, test } from "@playwright/test";

// Re-plan drafts against a real database: deleting a confirmed block takes
// the draft that would replace it along, so "confirm all" still works.
const API = `http://localhost:${process.env.API_PORT ?? 3201}`;
const PASSWORD = "E2e-Passw0rd";
const DAY = "2026-12-04";

async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as any };
}

test("deleting the original removes its replacement draft and confirm-all succeeds", async () => {
  const email = `e2e-replan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const { json: reg } = await call("POST", "/auth/register", { email, password: PASSWORD, name: "Replan tester" });
  const token = reg.data.token as string;

  const block = { date: DAY, startTime: "09:00", endTime: "10:00" };
  const original = await call("POST", "/time-blocks", { ...block, title: "원래 계획" }, token);
  expect(original.status).toBe(201);
  const replacement = await call(
    "POST", "/time-blocks",
    { ...block, title: "재계획", startTime: "11:00", endTime: "12:00", isDraft: true, replacesBlockId: original.json.data.id },
    token,
  );
  expect(replacement.status).toBe(201);
  const other = await call("POST", "/time-blocks", { ...block, title: "다른 초안", startTime: "13:00", endTime: "14:00", isDraft: true }, token);
  expect(other.status).toBe(201);

  expect((await call("DELETE", `/time-blocks/${original.json.data.id}`, undefined, token)).status).toBe(200);
  const drafts = await call("GET", `/time-blocks?date=${DAY}&draft=true`, undefined, token);
  expect(drafts.json.data.map((b: { id: string }) => b.id)).toEqual([other.json.data.id]);

  const confirmed = await call("POST", "/time-blocks/drafts/confirm", { date: DAY }, token);
  expect(confirmed.status).toBe(200);
  expect(confirmed.json.data.map((b: { id: string }) => b.id)).toEqual([other.json.data.id]);
});
