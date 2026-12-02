import { Link, useSearch } from "@tanstack/react-router";
import { format, parse } from "date-fns";
import { WeekNav } from "@/components/rituals/week-nav";
import { useWeekData, useWeekStart } from "@/hooks/useWeek";
import { formatMins } from "@/lib/planning";

/** "This week": planned against actual time per day, and objective progress. */
export default function WeekOverviewPage() {
  const { week } = useSearch({ from: "/app/week" });
  const weekStart = useWeekStart(week);
  const { days, tasks, progress } = useWeekData(weekStart);

  const perDay = days.map((d) => {
    const list = tasks.filter((t) => t.scheduledDate === d);
    return {
      day: d,
      planned: list.reduce((s, t) => s + (t.estimatedMins ?? 0), 0),
      actual: list.reduce((s, t) => s + (t.actualMins ?? 0), 0),
    };
  });
  const max = Math.max(60, ...perDay.map((d) => Math.max(d.planned, d.actual)));
  const planned = perDay.reduce((s, d) => s + d.planned, 0);
  const actual = perDay.reduce((s, d) => s + d.actual, 0);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <WeekNav weekStart={weekStart} tab="overview" />
      <div className="mb-6 flex gap-8 text-sm" data-testid="week-totals">
        <div><div className="text-2xl font-semibold tabular-nums">{formatMins(planned)}</div><div className="text-muted-foreground">planned</div></div>
        <div><div className="text-2xl font-semibold tabular-nums">{formatMins(actual)}</div><div className="text-muted-foreground">actual</div></div>
      </div>
      <ul className="mb-8 space-y-2">
        {perDay.map((d) => (
          <li key={d.day} className="flex items-center gap-3 text-sm">
            <span className="w-14 text-muted-foreground">{format(parse(d.day, "yyyy-MM-dd", new Date()), "EEE d")}</span>
            <div className="flex-1 space-y-0.5">
              <div className="h-2 rounded-full bg-primary/30" style={{ width: `${(d.planned / max) * 100}%` }} title={`Planned ${formatMins(d.planned)}`} />
              <div className="h-2 rounded-full bg-primary" style={{ width: `${(d.actual / max) * 100}%` }} title={`Actual ${formatMins(d.actual)}`} />
            </div>
            <span className="w-24 text-right text-xs tabular-nums text-muted-foreground">{formatMins(d.planned)} / {formatMins(d.actual)}</span>
          </li>
        ))}
      </ul>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-medium">Objectives</h3>
        <Link to="/app/week/plan" search={{ week: weekStart }} className="text-xs text-muted-foreground hover:text-foreground">Edit</Link>
      </div>
      {progress.length === 0 ? (
        <p className="text-sm text-muted-foreground">No objectives set for this week.</p>
      ) : (
        <ul className="space-y-2">
          {progress.map((p) => {
            const pct = p.tasks.length ? Math.round((p.doneTasks / p.tasks.length) * 100) : p.objective.completedAt ? 100 : 0;
            return (
              <li key={p.objective.id} className="text-sm">
                <div className="mb-1 flex justify-between"><span>{p.objective.text}</span><span className="tabular-nums text-muted-foreground">{pct}%</span></div>
                <div className="h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
