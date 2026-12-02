import { Link } from "@tanstack/react-router";
import { Target } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useObjectives } from "@/hooks/useObjectives";
import { weekStartOf } from "@/lib/week";
import { cn } from "@/lib/utils";

/** This week's objectives as small chips above the board. */
export function WeekObjectiveChips() {
  const { user } = useAuth();
  const weekStart = weekStartOf(new Date(), user?.preferences?.weekStartsOn ?? 1);
  const { data: objectives = [] } = useObjectives(weekStart);
  if (objectives.length === 0) return null;
  return (
    <div className="mx-3 mb-1 flex flex-wrap items-center gap-1.5 sm:mx-4" aria-label="This week's objectives">
      <Target className="h-3.5 w-3.5 text-muted-foreground" />
      {objectives.map((o) => (
        <Link
          key={o.id}
          to="/app/week/plan"
          search={{ week: weekStart }}
          className={cn(
            "max-w-[16rem] truncate rounded-full border border-border/60 px-2.5 py-0.5 text-xs text-muted-foreground hover:text-foreground",
            o.completedAt && "line-through opacity-60"
          )}
          title={o.text}
        >
          {o.text}
        </Link>
      ))}
    </div>
  );
}
