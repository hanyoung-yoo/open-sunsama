import { describe, expect, it } from "vitest";
import type { CalendarAccount } from "@open-sunsama/types";
import { summarizeSync, syncLabel } from "./sync-status";

const account = (over: Partial<CalendarAccount>): CalendarAccount => ({
  id: "a", userId: "u", provider: "google", email: "x@example.com", syncStatus: "idle",
  syncError: null, lastSyncedAt: "2026-12-04T01:00:00Z", isActive: true,
  createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z", ...over,
});

describe("summarizeSync", () => {
  it("is null without accounts", () => {
    expect(summarizeSync([])).toBeNull();
  });
  it("uses the stalest active account", () => {
    const s = summarizeSync([
      account({ id: "a", lastSyncedAt: "2026-12-04T01:00:00Z" }),
      account({ id: "b", lastSyncedAt: "2026-12-04T00:40:00Z" }),
      account({ id: "c", lastSyncedAt: null, isActive: false }),
    ])!;
    expect(s.oldest?.toISOString()).toBe("2026-12-04T00:40:00.000Z");
    expect(s.syncable.map((a) => a.id)).toEqual(["a", "b"]);
    expect(s.needsReconnect).toBe(true);
  });
  it("flags errors and never-synced accounts", () => {
    const s = summarizeSync([account({ syncStatus: "error" }), account({ id: "n", lastSyncedAt: null })])!;
    expect(s.needsReconnect).toBe(true);
    expect(s.oldest).toBeNull();
  });
});

describe("syncLabel", () => {
  const now = Date.parse("2026-12-04T01:03:30Z");
  it("reads in Korean", () => {
    expect(syncLabel(new Date("2026-12-04T01:00:00Z"), now)).toBe("3분 전 동기화");
    expect(syncLabel(new Date("2026-12-04T01:03:00Z"), now)).toBe("방금 동기화");
    expect(syncLabel(new Date("2026-12-03T23:00:00Z"), now)).toBe("2시간 전 동기화");
    expect(syncLabel(null, now)).toBe("동기화 전");
  });
});
