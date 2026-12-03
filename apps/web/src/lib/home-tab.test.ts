import { describe, expect, it } from "vitest";
import { homeTabRedirect } from "./home-tab";

describe("homeTabRedirect", () => {
  it("opens the home tab when the app starts at /app", () => {
    expect(homeTabRedirect({ homeTab: "calendar", firstAppPath: "/app", spent: false })).toBe(
      "/app/calendar"
    );
    expect(homeTabRedirect({ homeTab: "tasks", firstAppPath: "/app", spent: false })).toBe(
      "/app/tasks"
    );
    expect(homeTabRedirect({ homeTab: "board", firstAppPath: "/app", spent: false })).toBeNull();
  });

  it("always shows the task list for a tasks home tab", () => {
    expect(homeTabRedirect({ homeTab: "tasks", firstAppPath: "/app/calendar", spent: true })).toBe(
      "/app/tasks"
    );
  });

  it("shows the board when 할 일 is tapped later", () => {
    // Already redirected once this page load.
    expect(homeTabRedirect({ homeTab: "calendar", firstAppPath: "/app", spent: true })).toBeNull();
    // The app started on another screen.
    expect(
      homeTabRedirect({ homeTab: "calendar", firstAppPath: "/app/calendar", spent: false })
    ).toBeNull();
  });
});
