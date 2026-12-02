/** Week helpers and objective maths for the weekly rituals. */
import { addDays, format, parse, startOfWeek } from "date-fns";
import type { Objective, Task } from "@open-sunsama/types";

export const dateKey = (d: Date) => format(d, "yyyy-MM-dd");

/** First day (YYYY-MM-DD) of the week containing `date`. */
export function weekStartOf(date: Date, weekStartsOn: 0 | 1 = 1): string {
  return dateKey(startOfWeek(date, { weekStartsOn }));
}

export function weekDays(weekStart: string): string[] {
  const start = parse(weekStart, "yyyy-MM-dd", new Date());
  return Array.from({ length: 7 }, (_, i) => dateKey(addDays(start, i)));
}

export function shiftWeek(weekStart: string, weeks: number): string {
  return dateKey(addDays(parse(weekStart, "yyyy-MM-dd", new Date()), weeks * 7));
}

export interface ObjectiveProgress {
  objective: Objective;
  tasks: Task[];
  plannedMins: number;
  actualMins: number;
  doneTasks: number;
  /** Estimate minus the time already planned on linked tasks, never below 0. */
  unplannedMins: number;
}

/** Per-objective totals from the tasks linked to it. */
export function objectiveProgress(objectives: Objective[], tasks: Task[]): ObjectiveProgress[] {
  return objectives.map((objective) => {
    const linked = tasks.filter((t) => t.objectiveId === objective.id);
    const plannedMins = linked.reduce((s, t) => s + (t.estimatedMins ?? 0), 0);
    const actualMins = linked.reduce((s, t) => s + (t.actualMins ?? 0), 0);
    return {
      objective,
      tasks: linked,
      plannedMins,
      actualMins,
      doneTasks: linked.filter((t) => t.completedAt).length,
      unplannedMins: Math.max(0, (objective.timeEstimateMins ?? 0) - plannedMins),
    };
  });
}

/** Minutes still to plan or do across the objectives that are not complete. */
export function remainingObjectiveMins(progress: ObjectiveProgress[]): number {
  return progress
    .filter((p) => !p.objective.completedAt)
    .reduce(
      (sum, p) =>
        sum +
        Math.max(
          0,
          (p.objective.timeEstimateMins ?? p.plannedMins) -
            p.tasks.filter((t) => t.completedAt).reduce((s, t) => s + (t.actualMins || t.estimatedMins || 0), 0)
        ),
      0
    );
}
