export type HomeTab = "board" | "tasks" | "calendar";

let firstAppPath: string | null = null;
let homeTabSpent = false;

/** Called by the app layout: the first app path this page load showed. */
export function noteFirstAppPath(pathname: string): void {
  firstAppPath ??= pathname;
}

/**
 * Where `/app` sends you instead of the board. A calendar home tab picks
 * the screen the app opens on, so it applies once, when this page load
 * started at `/app` (the PWA's start_url, or after login). Tapping the
 * bottom bar's "할 일" later must show the board: redirecting then bounced
 * the tap straight back to the calendar and the tab seemed dead.
 */
export function homeTabRedirect(p: {
  homeTab: HomeTab;
  firstAppPath: string | null;
  spent: boolean;
}): "/app/tasks" | "/app/calendar" | null {
  // The task list is another face of the "할 일" tab: no bounce, always.
  if (p.homeTab === "tasks") return "/app/tasks";
  if (p.spent || p.firstAppPath !== "/app") return null;
  if (p.homeTab === "calendar") return "/app/calendar";
  return null;
}

/** `homeTabRedirect` for this page load, until `spendHomeTab` runs. */
export function pendingHomeTabRedirect(homeTab: HomeTab): ReturnType<typeof homeTabRedirect> {
  return homeTabRedirect({ homeTab, firstAppPath, spent: homeTabSpent });
}

/** After the first `/app` visit the home tab no longer redirects. */
export function spendHomeTab(): void {
  homeTabSpent = true;
}
