import { addDays, format, parseISO, differenceInCalendarDays } from "date-fns";
import type { Task, TimeHorizon } from "@open-sunsama/types";

export const HORIZON_ORDER: TimeHorizon[] = [
  "this_week",
  "next_week",
  "this_month",
  "next_month",
  "someday",
  "none",
];

export const HORIZON_LABELS: Record<TimeHorizon, string> = {
  this_week: "This week",
  next_week: "Next week",
  this_month: "This month",
  next_month: "Next month",
  someday: "Someday",
  none: "No horizon",
};

/** A snoozed task stays out of the backlog until its snooze date arrives. */
export function isSnoozed(task: Pick<Task, "snoozeUntil">, today: string): boolean {
  return !!task.snoozeUntil && task.snoozeUntil > today;
}

export function snoozeDate(kind: "day" | "week", today: string): string {
  return format(addDays(parseISO(today), kind === "day" ? 1 : 7), "yyyy-MM-dd");
}

export type DueState = "overdue" | "today" | "soon" | "later";

/** How urgent a due date is: past, today, within three days, or further out. */
export function dueState(dueDate: string, today: string): DueState {
  if (dueDate < today) return "overdue";
  if (dueDate === today) return "today";
  const days = differenceInCalendarDays(parseISO(dueDate), parseISO(today));
  return days <= 3 ? "soon" : "later";
}

export function dueLabel(dueDate: string, today: string): string {
  const days = differenceInCalendarDays(parseISO(dueDate), parseISO(today));
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "Due yesterday";
  if (days < 0) return `${-days}d overdue`;
  return `Due ${format(parseISO(dueDate), "M월 d일")}`;
}

export interface TaskGroup {
  key: string;
  label: string;
  tasks: Task[];
}

/** Horizon groups in a fixed order; empty groups are dropped. */
export function groupByHorizon(tasks: Task[]): TaskGroup[] {
  return HORIZON_ORDER.map((h) => ({
    key: h,
    label: HORIZON_LABELS[h],
    tasks: tasks.filter((t) => (t.timeHorizon ?? "none") === h),
  })).filter((g) => g.tasks.length > 0);
}

/** One group per folder (in folder order), then the unfiled tasks. Empty folders are kept so they can be drop targets. */
export function groupByFolder(
  tasks: Task[],
  folders: { id: string; name: string }[]
): TaskGroup[] {
  const known = new Set(folders.map((f) => f.id));
  const groups: TaskGroup[] = folders.map((f) => ({
    key: f.id,
    label: f.name,
    tasks: tasks.filter((t) => t.backlogFolderId === f.id),
  }));
  groups.push({
    key: "none",
    label: "No folder",
    tasks: tasks.filter((t) => !t.backlogFolderId || !known.has(t.backlogFolderId)),
  });
  return groups;
}

/** Soonest due date first, tasks without one last, ties by position. */
export function sortByDue(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.dueDate && b.dueDate) {
      return a.dueDate === b.dueDate ? a.position - b.position : a.dueDate < b.dueDate ? -1 : 1;
    }
    if (a.dueDate) return -1;
    if (b.dueDate) return 1;
    return a.position - b.position;
  });
}
