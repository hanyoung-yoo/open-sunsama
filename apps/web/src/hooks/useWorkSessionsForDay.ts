import { useQuery } from "@tanstack/react-query";
import type { WorkSession } from "@open-sunsama/types";
import { getApiClient } from "@/lib/api";
import { workSessionKeys } from "@/lib/query-keys";

/** Raw work sessions for one local day (not merged, not hidden by display settings). */
export function useWorkSessionsForDay(date: string) {
  return useQuery({
    queryKey: [...workSessionKeys.all, "day", date],
    queryFn: async (): Promise<WorkSession[]> => {
      const res = await getApiClient().get<{ success: boolean; data: WorkSession[] }>(
        "work-sessions",
        { searchParams: { date } }
      );
      return res.data;
    },
  });
}
