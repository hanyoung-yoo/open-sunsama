import { format } from "date-fns";
import { ko } from "date-fns/locale";
import type { Task } from "@open-sunsama/types";
import { parseDayKey } from "./mobile-drag";

/**
 * What the mobile '미배정 할 일' drawer lists: for every day on screen
 * (1, 3 or 7), that day's open tasks without a time block, under a date
 * heading; then '날짜 없음' with every open undated (backlog) task.
 *
 * The drawer used to list only `selectedDate`'s tasks. In the 3-day and
 * week views that is one of several days on screen (after a swipe, often
 * not the one being looked at), so it showed "0개" while the days on
 * screen had open tasks.
 */

export interface DrawerSection {
  /** `yyyy-MM-dd`, or null for the undated section. */
  date: string | null;
  label: string;
  tasks: Task[];
}

export const UNDATED_LABEL = "날짜 없음";

/** `12월 3일 (목)` for a `yyyy-MM-dd` key. */
export function drawerDayLabel(day: string): string {
  const date = parseDayKey(day);
  return date ? format(date, "M월 d일 (EEE)", { locale: ko }) : day;
}

function isOpen(task: Task, blocked: ReadonlySet<string>): boolean {
  return !task.completedAt && !blocked.has(task.id);
}

export function drawerSections(p: {
  /** The days on screen, `yyyy-MM-dd`, in order. */
  days: readonly string[];
  /** Tasks scheduled on (at least) those days. */
  datedTasks: readonly Task[];
  /** Undated tasks. Any with a date are ignored here. */
  undatedTasks: readonly Task[];
  /** Ids of tasks that already have a time block. */
  blockedTaskIds: ReadonlySet<string>;
}): DrawerSection[] {
  const sections: DrawerSection[] = p.days.map((day) => ({
    date: day,
    label: drawerDayLabel(day),
    tasks: p.datedTasks.filter(
      (t) => t.scheduledDate === day && isOpen(t, p.blockedTaskIds)
    ),
  }));
  const seen = new Set<string>();
  const undated = p.undatedTasks.filter((t) => {
    if (t.scheduledDate || seen.has(t.id) || !isOpen(t, p.blockedTaskIds)) return false;
    seen.add(t.id);
    return true;
  });
  sections.push({ date: null, label: UNDATED_LABEL, tasks: undated });
  return sections;
}

/** Every task across the sections (the drawer's count). */
export function drawerTaskCount(sections: readonly DrawerSection[]): number {
  return sections.reduce((n, s) => n + s.tasks.length, 0);
}
