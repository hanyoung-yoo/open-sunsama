import * as React from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCalendarAccounts } from "@/hooks/useCalendars";
import { useClock } from "@/hooks/useClock";
import { toast } from "@/hooks/use-toast";
import { getApiClient } from "@/lib/api";
import { calendarKeys, timeBlockKeys } from "@/lib/query-keys";
import { summarizeSync, syncLabel } from "@/lib/sync-status";
import { cn } from "@/lib/utils";

/**
 * "3분 전 동기화" for the stalest connected calendar, a warning when an
 * account needs reconnecting, and a refresh button that syncs every account
 * now. Renders nothing when no calendar is connected.
 */
export function CalendarSyncStatus({ className }: { className?: string }) {
  const qc = useQueryClient();
  const { data: accounts = [] } = useCalendarAccounts();
  const now = useClock();
  const [pending, setPending] = React.useState(false);
  const summary = summarizeSync(accounts);
  if (!summary) return null;

  const refresh = async () => {
    if (pending || summary.syncable.length === 0) return;
    setPending(true);
    const client = getApiClient();
    const results = await Promise.allSettled(
      summary.syncable.map((a) => client.post(`calendar/accounts/${a.id}/sync`))
    );
    setPending(false);
    void qc.invalidateQueries({ queryKey: calendarKeys.all });
    void qc.invalidateQueries({ queryKey: timeBlockKeys.all });
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) {
      toast({
        variant: "destructive",
        title: `캘린더 ${failed}개를 동기화하지 못했어요`,
        description: "설정 > 캘린더에서 다시 연결해 보세요.",
      });
    }
  };

  const busy = pending || summary.syncing;
  const label = busy ? "동기화 중…" : syncLabel(summary.oldest, now);

  return (
    <div className={cn("flex items-center gap-0.5", className)}>
      {summary.needsReconnect ? (
        <Link
          to="/app/settings"
          search={{ tab: "calendars" }}
          className="flex min-h-8 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-amber-600 hover:bg-accent pointer-coarse:min-h-11 dark:text-amber-500"
          title={`${label} · 연결이 끊긴 캘린더가 있어요`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          재연결 필요
        </Link>
      ) : (
        <span className="whitespace-nowrap px-1 text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {label}
        </span>
      )}
      <button
        type="button"
        onClick={() => void refresh()}
        disabled={busy || summary.syncable.length === 0}
        aria-label="캘린더 지금 동기화"
        title="캘린더 지금 동기화"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:w-11"
      >
        <RefreshCw className={cn("h-4 w-4", busy && "animate-spin motion-reduce:animate-none")} />
      </button>
    </div>
  );
}
