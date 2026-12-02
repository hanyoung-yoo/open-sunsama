import { useQueries } from "@tanstack/react-query";
import type { Task } from "@open-sunsama/types";
import { useAuth } from "@/hooks/useAuth";
import { useTasks } from "@/hooks/useTasks";
import { useObjectives } from "@/hooks/useObjectives";
import { getApi } from "@/lib/api";
import { taskKeys } from "@/lib/query-keys";
import { weekDays, weekStartOf, objectiveProgress } from "@/lib/week";

/** The week to show: the `?week=` param, or the one containing today. */
export function useWeekStart(param: string | undefined): string {
  const { user } = useAuth();
  return param ?? weekStartOf(new Date(), user?.preferences?.weekStartsOn ?? 1);
}

/**
 * A week's tasks and objectives with per-objective progress. Tasks linked to
 * an objective count wherever they are scheduled (a backlog task linked to
 * this week's objective belongs to it).
 */
export function useWeekData(weekStart: string) {
  const days = weekDays(weekStart);
  const weekTasks = useTasks({ scheduledDateFrom: days[0]!, scheduledDateTo: days[6]!, limit: 1000 });
  const objectives = useObjectives(weekStart);
  const list = objectives.data ?? [];
  const linkedQueries = useQueries({
    queries: list.map((o) => ({
      // Under the list prefix so task mutations keep these fresh too.
      queryKey: taskKeys.list({ objectiveId: o.id, limit: 500 }),
      queryFn: async (): Promise<Task[]> => (await getApi().tasks.list({ objectiveId: o.id, limit: 500 })).data,
    })),
  });

  const byId = new Map<string, Task>();
  for (const t of weekTasks.data ?? []) byId.set(t.id, t);
  for (const q of linkedQueries) for (const t of q.data ?? []) byId.set(t.id, t);
  const all = [...byId.values()];
  const progress = objectiveProgress(list, all);
  return {
    days,
    tasks: weekTasks.data ?? [],
    allLinkedTasks: all,
    objectives: list,
    progress,
    isLoading: weekTasks.isLoading || objectives.isLoading,
  };
}
