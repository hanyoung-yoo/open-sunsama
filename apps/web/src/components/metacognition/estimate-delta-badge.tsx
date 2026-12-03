import { estimateDelta, formatEstimateDelta } from "@open-sunsama/utils/metacognition";
import { cn } from "@/lib/utils";

/**
 * "+15분 초과" / "-10분 단축" for a task with both an estimate and an
 * actual time; renders nothing when either is missing.
 */
export function EstimateDeltaBadge({
  estimatedMins,
  actualMins,
  className,
}: {
  estimatedMins: number | null | undefined;
  actualMins: number | null | undefined;
  className?: string;
}) {
  const delta = estimateDelta(estimatedMins, actualMins);
  if (delta === null) return null;
  return (
    <span
      data-testid="estimate-delta"
      title={`예상 ${estimatedMins}분 · 실제 ${actualMins}분`}
      className={cn(
        "shrink-0 text-[11px] font-medium tabular-nums",
        delta > 0 ? "text-amber-600 dark:text-amber-500" : delta < 0 ? "text-emerald-600 dark:text-emerald-500" : "text-muted-foreground",
        className
      )}
    >
      {formatEstimateDelta(delta)}
    </span>
  );
}
