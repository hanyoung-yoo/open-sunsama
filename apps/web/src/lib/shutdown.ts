/** Helpers for the daily shutdown ritual. */

export interface SessionLike {
  taskId: string;
  startedAt: string | Date;
  endedAt: string | Date;
}

/** Minutes between two instants, rounded to the nearest minute. */
export function sessionMins(s: SessionLike): number {
  const ms = new Date(s.endedAt).getTime() - new Date(s.startedAt).getTime();
  return Math.max(0, Math.round(ms / 60000));
}

/** Minutes worked per task, summed over its sessions. */
export function minsByTask(sessions: SessionLike[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) out.set(s.taskId, (out.get(s.taskId) ?? 0) + sessionMins(s));
  return out;
}

export function totalMins(sessions: SessionLike[]): number {
  return sessions.reduce((sum, s) => sum + sessionMins(s), 0);
}

/**
 * Scale for the "today in review" bar: wide enough for the worked time and
 * the 8h mark, growing in 2h steps past that.
 */
export function barScale(workedMins: number): number {
  const base = 8 * 60;
  if (workedMins <= base) return base;
  return Math.ceil(workedMins / 120) * 120;
}

/** Hour marks to draw on the bar (6h and 8h, then every 2h past that). */
export function barTicks(scaleMins: number): number[] {
  const ticks = [6 * 60, 8 * 60];
  for (let m = 10 * 60; m <= scaleMins; m += 120) ticks.push(m);
  return ticks.filter((t) => t <= scaleMins);
}

/** How actual time compares to the estimate, for the "Worked on" rows. */
export function compareToEstimate(
  actual: number,
  estimate: number | null | undefined
): "none" | "under" | "on" | "over" {
  if (!estimate) return "none";
  if (actual > estimate * 1.1) return "over";
  if (actual < estimate * 0.9) return "under";
  return "on";
}

export const DAY_EMOJIS = ["😄", "🙂", "😌", "😐", "😓", "😫"];

/** Where an unfinished task goes at the end of the day. */
export type Disposition = "tomorrow" | "next_week" | "backlog" | "wont_do" | "archive";

export const DISPOSITION_LABELS: ReadonlyArray<readonly [Disposition, string]> = [
  ["tomorrow", "내일"],
  ["next_week", "다음 주"],
  ["backlog", "백로그"],
  ["wont_do", "Won't do"],
  ["archive", "보관"],
];

export type RetroAction =
  | { type: "carry"; scheduledDate: string | null; chips: string[] }
  | { type: "wont_do"; chips: string[] }
  | { type: "archive" };

/**
 * What the retro does with one unfinished task. Carrying over goes through
 * the carry-over endpoint so it counts as a rollover and keeps its reason;
 * the reason chip is optional everywhere.
 */
export function retroAction(
  disposition: Disposition,
  chip: string | null | undefined,
  dates: { tomorrow: string; nextWeek: string }
): RetroAction {
  const chips = chip ? [chip] : [];
  switch (disposition) {
    case "tomorrow":
      return { type: "carry", scheduledDate: dates.tomorrow, chips };
    case "next_week":
      return { type: "carry", scheduledDate: dates.nextWeek, chips };
    case "backlog":
      return { type: "carry", scheduledDate: null, chips };
    case "wont_do":
      return { type: "wont_do", chips };
    case "archive":
      return { type: "archive" };
  }
}
