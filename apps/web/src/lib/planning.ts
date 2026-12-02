/**
 * Pure helpers for the daily planning ritual: how much time a day has,
 * where free gaps are, and the plan write-up. Times are minutes since
 * midnight in the viewer's local day.
 */
import type { Channel, Task, UserPreferences } from "@open-sunsama/types";

export interface Interval {
  start: number;
  end: number;
}

export const DEFAULT_WORKLOAD_THRESHOLD = 480;
const DEFAULT_START_HOUR = 9;
const DEFAULT_END_HOUR = 18;

function parseClock(value: string): number {
  const [h = "0", m = "0"] = value.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * The working window for a weekday (0 = Sunday). `workingHours` wins when
 * set: a weekday missing from it is a day off (null). Without it, the
 * single workStartHour/workEndHour range applies to every day.
 */
export function workingWindow(
  weekday: number,
  prefs: Pick<UserPreferences, "workingHours" | "workStartHour" | "workEndHour"> | null | undefined
): Interval | null {
  const hours = prefs?.workingHours;
  if (hours && Object.keys(hours).length > 0) {
    const day = hours[String(weekday)];
    if (!day) return null;
    const start = parseClock(day.start);
    const end = parseClock(day.end);
    return end > start ? { start, end } : null;
  }
  return {
    start: (prefs?.workStartHour ?? DEFAULT_START_HOUR) * 60,
    end: (prefs?.workEndHour ?? DEFAULT_END_HOUR) * 60,
  };
}

/** Sorts and merges overlapping intervals, clipped to `within`. */
export function mergeIntervals(intervals: Interval[], within?: Interval): Interval[] {
  const clipped = intervals
    .map((i) =>
      within
        ? { start: Math.max(i.start, within.start), end: Math.min(i.end, within.end) }
        : i
    )
    .filter((i) => i.end > i.start)
    .sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const i of clipped) {
    const last = out[out.length - 1];
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** The gaps in `window` that no busy interval covers. */
export function freeSlots(window: Interval, busy: Interval[]): Interval[] {
  const merged = mergeIntervals(busy, window);
  const out: Interval[] = [];
  let cursor = window.start;
  for (const b of merged) {
    if (b.start > cursor) out.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < window.end) out.push({ start: cursor, end: window.end });
  return out;
}

/** Minutes of the window left after meetings and other busy time. */
export function availableMins(window: Interval | null, busy: Interval[]): number {
  if (!window) return 0;
  return freeSlots(window, busy).reduce((sum, s) => sum + (s.end - s.start), 0);
}

export interface Placement {
  taskId: string;
  start: number;
  end: number;
}

/**
 * Lays tasks one after another, in order, into the free gaps. A task goes
 * in the first gap after the previous one that is long enough; tasks with
 * no estimate are skipped, and so are those that fit nowhere.
 */
export function autoFill(
  tasks: { id: string; mins: number | null }[],
  slots: Interval[],
  notBefore = 0
): { placed: Placement[]; unplaced: string[] } {
  const placed: Placement[] = [];
  const unplaced: string[] = [];
  let cursor = notBefore;
  for (const task of tasks) {
    if (!task.mins || task.mins <= 0) continue;
    let done = false;
    for (const slot of slots) {
      const start = Math.max(slot.start, cursor);
      if (start + task.mins <= slot.end) {
        placed.push({ taskId: task.id, start, end: start + task.mins });
        cursor = start + task.mins;
        done = true;
        break;
      }
    }
    if (!done) unplaced.push(task.id);
  }
  return { placed, unplaced };
}

export function formatMins(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function plannedMinsOf(tasks: Pick<Task, "estimatedMins">[]): number {
  return tasks.reduce((sum, t) => sum + (t.estimatedMins ?? 0), 0);
}

/**
 * The shareable "Daily plan" text: tasks grouped by channel, with the
 * planned time of each and a total.
 */
export function buildPlanText(
  dayLabel: string,
  tasks: Pick<Task, "title" | "estimatedMins" | "channelId">[],
  channels: Map<string, Channel>
): string {
  if (tasks.length === 0) return `Plan for ${dayLabel}\n\n(no tasks)`;
  const groups = new Map<string, typeof tasks>();
  for (const t of tasks) {
    const key = t.channelId && channels.has(t.channelId) ? t.channelId : "";
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  const lines = [`Plan for ${dayLabel}`, ""];
  const ordered = [...groups.entries()].sort(([a], [b]) => {
    if (a === b) return 0;
    if (a === "") return 1;
    if (b === "") return -1;
    return (channels.get(a)!.position ?? 0) - (channels.get(b)!.position ?? 0);
  });
  for (const [id, list] of ordered) {
    lines.push(id ? `#${channels.get(id)!.name}` : "No channel");
    for (const t of list) {
      lines.push(`- ${t.title}${t.estimatedMins ? ` (${formatMins(t.estimatedMins)})` : ""}`);
    }
    lines.push("");
  }
  lines.push(`Total: ${formatMins(plannedMinsOf(tasks))}`);
  return lines.join("\n");
}
