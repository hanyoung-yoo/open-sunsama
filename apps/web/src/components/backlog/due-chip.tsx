import { format } from "date-fns";
import { CalendarClock } from "lucide-react";
import { dueLabel, dueState } from "@/lib/backlog";
import { cn } from "@/lib/utils";

const TONE = {
  overdue: "text-red-600 dark:text-red-400",
  today: "text-amber-600 dark:text-amber-400",
  soon: "text-foreground/70",
  later: "text-muted-foreground",
} as const;

/** Due date on a card: red once past, amber on the day. */
export function DueChip({ dueDate }: { dueDate: string }) {
  const today = format(new Date(), "yyyy-MM-dd");
  const state = dueState(dueDate, today);
  return (
    <span
      data-testid="due-chip"
      data-state={state}
      className={cn("flex items-center gap-0.5 text-[11px] font-medium", TONE[state])}
      title={`Due ${dueDate}`}
    >
      <CalendarClock className="h-3 w-3" />
      {dueLabel(dueDate, today)}
    </span>
  );
}
