export type FocusTab = "focus" | "pomodoro";
type TabStorage = Pick<Storage, "getItem" | "setItem">;

const KEY = "hycalendar:focus-timer-tab";

export function initialFocusTab(hasRunningPomodoro: boolean, storage?: TabStorage): FocusTab {
  if (hasRunningPomodoro) return "pomodoro";
  try {
    return (storage ?? window.localStorage).getItem(KEY) === "pomodoro" ? "pomodoro" : "focus";
  } catch {
    return "focus";
  }
}

export function rememberFocusTab(tab: FocusTab, storage?: TabStorage): void {
  try {
    (storage ?? window.localStorage).setItem(KEY, tab);
  } catch {
    // The tab still works for this visit when storage is unavailable.
  }
}
