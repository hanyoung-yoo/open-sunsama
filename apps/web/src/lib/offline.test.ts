import { afterEach, describe, expect, it, vi } from "vitest";
import {
  OFFLINE_SAVE_MESSAGE,
  OfflineSaveError,
  isSignedOutError,
  lastSyncedAt,
  offlineAwareFetch,
  offlineLabel,
  refusesOffline,
  requestMethod,
} from "./offline";

afterEach(() => vi.unstubAllGlobals());

describe("offline writes", () => {
  it("refuses writes, never reads, while offline", () => {
    expect(refusesOffline("PATCH", false)).toBe(true);
    expect(refusesOffline("POST", false)).toBe(true);
    expect(refusesOffline("GET", false)).toBe(false);
    expect(refusesOffline("PATCH", true)).toBe(false);
  });

  it("reads the method from init or the Request", () => {
    expect(requestMethod("https://api.test/x", { method: "post" })).toBe("POST");
    expect(requestMethod(new Request("https://api.test/x", { method: "DELETE" }))).toBe("DELETE");
    expect(requestMethod("https://api.test/x")).toBe("GET");
  });

  it("fails a write at once instead of sending it", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const f = offlineAwareFetch(() => false);
    await expect(f(new Request("https://api.test/x", { method: "PATCH" }))).rejects.toThrow(
      OFFLINE_SAVE_MESSAGE
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("names a write the network dropped as offline", async () => {
    let online = true;
    vi.stubGlobal("fetch", vi.fn(async () => {
      online = false;
      throw new TypeError("Load failed");
    }));
    const f = offlineAwareFetch(() => online);
    await expect(f("https://api.test/x", { method: "POST" })).rejects.toBeInstanceOf(OfflineSaveError);
  });

  it("lets reads through while offline", async () => {
    const res = new Response("ok");
    vi.stubGlobal("fetch", vi.fn(async () => res));
    expect(await offlineAwareFetch(() => false)("https://api.test/x")).toBe(res);
  });
});

describe("isSignedOutError", () => {
  it("signs out only on the server's answer", () => {
    expect(isSignedOutError({ status: 401 })).toBe(true);
    expect(isSignedOutError({ status: 0 })).toBe(false);
    expect(isSignedOutError(new TypeError("Load failed"))).toBe(false);
    expect(isSignedOutError({ status: 503 })).toBe(false);
  });
});

describe("offline banner", () => {
  it("shows the last sync time", () => {
    const at = new Date(2026, 11, 3, 9, 5).getTime();
    expect(offlineLabel(at)).toBe("오프라인 · 마지막 동기화 09:05");
    expect(offlineLabel(null)).toBe("오프라인");
    expect(offlineLabel(at, 3)).toBe("오프라인 · 저장 대기 3개");
    expect(offlineLabel(at, 2, true)).toBe("저장 대기 2개 반영 중");
  });

  it("takes the newest fetch", () => {
    expect(lastSyncedAt([{ state: { dataUpdatedAt: 5 } }, { state: { dataUpdatedAt: 9 } }])).toBe(9);
    expect(lastSyncedAt([{ state: { dataUpdatedAt: 0 } }])).toBeNull();
  });
});

describe("loadedAssetUrls", () => {
  it("keeps this origin's files", async () => {
    const { loadedAssetUrls } = await import("./service-worker");
    expect(
      loadedAssetUrls(
        [
          "https://opensunsama.com/assets/index-abc.js",
          "https://opensunsama.com/assets/index-abc.js",
          "https://api.opensunsama.com/assets/x.js",
          "https://opensunsama.com/fonts/geist.woff2",
        ],
        "https://opensunsama.com"
      )
    ).toEqual(["/assets/index-abc.js", "/fonts/geist.woff2"]);
  });
});
