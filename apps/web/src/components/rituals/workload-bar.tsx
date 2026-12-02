import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatMins } from "@/lib/planning";

interface WorkloadBarProps {
  plannedMins: number;
  /** Minutes the day has once meetings are taken out. */
  availableMins: number;
  /** Planned minutes above this raise the warning. */
  thresholdMins: number;
  className?: string;
}

/** Planned time against the time the day has, with a warning past the threshold. */
export function WorkloadBar({
  plannedMins,
  availableMins,
  thresholdMins,
  className,
}: WorkloadBarProps) {
  const over = plannedMins > thresholdMins || plannedMins > availableMins;
  const scale = Math.max(availableMins, thresholdMins, plannedMins, 1);
  const pct = Math.min(100, (plannedMins / scale) * 100);
  const limitPct = Math.min(100, (Math.min(availableMins, thresholdMins) / scale) * 100);
  return (
    <div className={cn("space-y-1.5", className)} data-testid="workload-bar">
      <div className="flex items-baseline justify-between text-[13px]">
        <span>
          <span className={cn("font-semibold tabular-nums", over && "text-destructive")}>
            {formatMins(plannedMins)}
          </span>{" "}
          <span className="text-muted-foreground">planned</span>
        </span>
        <span className="text-muted-foreground tabular-nums">
          {formatMins(availableMins)} available · limit {formatMins(thresholdMins)}
        </span>
      </div>
      <div className="relative h-2 rounded-full bg-muted">
        <div
          className={cn(
            "h-full rounded-full transition-[width]",
            over ? "bg-destructive" : "bg-primary"
          )}
          style={{ width: `${pct}%` }}
        />
        <div
          className="absolute -top-0.5 h-3 w-px bg-foreground/50"
          style={{ left: `${limitPct}%` }}
          aria-hidden
        />
      </div>
      {over && (
        <p className="flex items-center gap-1.5 text-xs text-destructive" role="alert">
          <AlertTriangle className="h-3.5 w-3.5" />
          {formatMins(plannedMins - Math.min(availableMins, thresholdMins))} over what fits in this day.
        </p>
      )}
    </div>
  );
}
