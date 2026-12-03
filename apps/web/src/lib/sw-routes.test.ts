import { describe, expect, it } from "vitest";
import "../../public/sw-routes.js";

type Route = "shell" | "asset" | "static" | "network";
const swRoute = (globalThis as unknown as {
  swRoute: (req: { url: string; origin: string; mode: string; method: string }) => Route;
}).swRoute;

const origin = "https://opensunsama.com";
const get = (url: string, mode = "cors") => ({ url, origin, mode, method: "GET" });

describe("swRoute", () => {
  it("serves app pages from the shell", () => {
    expect(swRoute(get(`${origin}/app`, "navigate"))).toBe("shell");
    expect(swRoute(get(`${origin}/app/calendar?date=2026-12-03`, "navigate"))).toBe("shell");
  });

  it("leaves marketing pages and look-alike paths to the network", () => {
    expect(swRoute(get(`${origin}/`, "navigate"))).toBe("network");
    expect(swRoute(get(`${origin}/apple-touch-icon.png`, "navigate"))).toBe("network");
    expect(swRoute(get(`${origin}/application`, "navigate"))).toBe("network");
  });

  it("caches hashed assets and icons", () => {
    expect(swRoute(get(`${origin}/assets/index-abc123.js`))).toBe("asset");
    expect(swRoute(get(`${origin}/site.webmanifest`))).toBe("static");
    expect(swRoute(get(`${origin}/android-chrome-192x192.png`))).toBe("static");
    expect(swRoute(get(`${origin}/fonts/pretendard.woff2`))).toBe("static");
  });

  it("never touches the API", () => {
    expect(swRoute(get("https://api.opensunsama.com/time-blocks?date=2026-12-03"))).toBe("network");
    expect(swRoute(get("http://localhost:4444/assets/x.js"))).toBe("network");
    expect(swRoute({ ...get(`${origin}/assets/x.js`), method: "POST" })).toBe("network");
    expect(swRoute(get(`${origin}/api/tasks`))).toBe("network");
  });
});
