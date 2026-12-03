import { Link } from "@tanstack/react-router";
import { addDays, format, parse } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { shiftWeek } from "@/lib/week";
import { cn } from "@/lib/utils";

type Tab = "overview" | "plan" | "review";

/** Week switcher plus tabs between the week views. */
export function WeekNav({ weekStart, tab }: { weekStart: string; tab: Tab }) {
  const start = parse(weekStart, "yyyy-MM-dd", new Date());
  const label = `${format(start, "M월 d일")} – ${format(addDays(start, 6), "M월 d일")}`;
  const to = { overview: "/app/week", plan: "/app/week/plan", review: "/app/week/review" } as const;
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-1">
        {([-1, 1] as const).map((d) => (
          <Link
            key={d}
            to={to[tab]}
            search={{ week: shiftWeek(weekStart, d) }}
            aria-label={d < 0 ? "이전 주" : "다음 주"}
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-accent"
          >
            {d < 0 ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </Link>
        ))}
        <span className="ml-1 text-sm font-medium">{label}</span>
      </div>
      <div className="flex gap-1 text-sm" role="tablist">
        {(["overview", "plan", "review"] as const).map((t) => (
          <Link
            key={t}
            to={to[t]}
            search={{ week: weekStart }}
            role="tab"
            aria-selected={tab === t}
            className={cn(
              "rounded-md px-2.5 py-1 capitalize",
              tab === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t === "overview" ? "이번 주" : t === "plan" ? "계획" : "회고"}
          </Link>
        ))}
      </div>
    </div>
  );
}
