import * as React from "react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { taskKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";

/**
 * Once per day per session: bring snoozed tasks back to today's column and
 * auto-archive stale backlog tasks. The server does the work; the board
 * refetches when something changed.
 */
export function useHousekeeping() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const ranFor = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!user) return;
    const today = format(new Date(), "yyyy-MM-dd");
    if (ranFor.current === today) return;
    ranFor.current = today;
    getApi()
      .tasks.housekeeping(today)
      .then((r) => {
        if (r.woken > 0 || r.archived > 0) {
          qc.invalidateQueries({ queryKey: taskKeys.all });
          const parts = [];
          if (r.woken > 0) parts.push(`미뤘던 ${r.woken}개가 오늘로 돌아왔어요`);
          if (r.archived > 0) parts.push(`오래된 ${r.archived}개를 보관했어요`);
          toast({ title: parts.join(" · ") });
        }
      })
      .catch(() => {
        ranFor.current = null;
      });
  }, [user, qc]);
}
