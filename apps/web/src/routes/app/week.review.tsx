import * as React from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { WeekNav } from "@/components/rituals/week-nav";
import { Button } from "@/components/ui";
import { useUpdateObjective } from "@/hooks/useObjectives";
import { useSaveWeeklyReview, useWeeklyReview } from "@/hooks/useRituals";
import { useWeekData, useWeekStart } from "@/hooks/useWeek";
import { formatMins } from "@/lib/planning";
import { shiftWeek } from "@/lib/week";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { WeeklyInsightsSection } from "@/components/metacognition/weekly-insights-section";

export default function WeekReviewPage() {
  const { week } = useSearch({ from: "/app/week/review" });
  const weekStart = useWeekStart(week);
  const navigate = useNavigate();
  const { tasks, progress } = useWeekData(weekStart);
  const update = useUpdateObjective();
  const { data: weekly } = useWeeklyReview(weekStart);
  const saveReview = useSaveWeeklyReview(weekStart);
  const [notes, setNotes] = React.useState<string | null>(null);

  const done = tasks.filter((t) => t.completedAt);
  const totalActual = done.reduce((s, t) => s + (t.actualMins ?? 0), 0);
  const noObjective = done.filter((t) => !t.objectiveId || !progress.some((p) => p.objective.id === t.objectiveId));
  const incomplete = progress.filter((p) => !p.objective.completedAt);

  const carryOver = async () => {
    const next = shiftWeek(weekStart, 1);
    for (const p of incomplete) await update.mutateAsync({ id: p.objective.id, data: { periodStart: next } });
    toast({ title: `목표 ${incomplete.length}개를 다음 주로 옮겼어요` });
  };

  const finish = async () => {
    await saveReview.mutateAsync({ reviewNotes: notes ?? weekly?.reviewNotes ?? "" });
    toast({ title: "주간 회고를 저장했어요" });
    void navigate({ to: "/app/week", search: { week: weekStart } });
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <WeekNav weekStart={weekStart} tab="review" />
      <h2 className="text-xl font-semibold">주간 회고</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">이번 주를 돌아봐요.</p>

      <WeeklyInsightsSection weekStart={weekStart} />

      <h3 className="mb-2 text-sm font-medium">끝낸 일</h3>
      <p className="mb-3 text-sm text-muted-foreground" data-testid="week-done-summary">
        {done.length} task{done.length === 1 ? "" : "s"} completed · {formatMins(totalActual)} worked
      </p>
      <div className="space-y-4">
        {progress.map((p) => {
          const finished = p.tasks.filter((t) => t.completedAt);
          return (
            <section key={p.objective.id} className="rounded-lg border border-border/60 p-3">
              <label className="flex cursor-pointer items-center gap-2">
                <input type="checkbox" checked={!!p.objective.completedAt} onChange={(e) => update.mutate({ id: p.objective.id, data: { completedAt: e.target.checked ? new Date().toISOString() : null } })} />
                <span className={cn("text-sm font-medium", p.objective.completedAt && "text-muted-foreground line-through")}>{p.objective.text}</span>
                <span className="ml-auto text-xs tabular-nums text-muted-foreground">{p.doneTasks}/{p.tasks.length}개 · {formatMins(p.actualMins)}</span>
              </label>
              {finished.length > 0 && (
                <ul className="mt-2 space-y-0.5 pl-6 text-sm text-muted-foreground">
                  {finished.map((t) => <li key={t.id}>{t.title}</li>)}
                </ul>
              )}
            </section>
          );
        })}
        {noObjective.length > 0 && (
          <section className="rounded-lg border border-border/60 p-3">
            <div className="text-sm font-medium">그 밖의 할 일</div>
            <ul className="mt-2 space-y-0.5 pl-1 text-sm text-muted-foreground">
              {noObjective.map((t) => <li key={t.id}>{t.title}</li>)}
            </ul>
          </section>
        )}
      </div>

      {incomplete.length > 0 && (
        <div className="mt-5 flex items-center justify-between rounded-lg bg-muted/40 px-3 py-2 text-sm">
          <span>끝내지 못한 목표가 {incomplete.length}개 있어요.</span>
          <Button size="sm" variant="outline" onClick={() => void carryOver()}>다음 주로 이월</Button>
        </div>
      )}

      <h3 className="mb-2 mt-8 text-sm font-medium">회고 메모</h3>
      <textarea
        value={notes ?? weekly?.reviewNotes ?? ""}
        onChange={(e) => setNotes(e.target.value)}
        rows={7}
        aria-label="주간 회고 메모"
        placeholder="잘된 점은? 바꿀 점은?"
        className="w-full rounded-lg border border-border/60 bg-transparent p-3 text-sm outline-hidden focus:border-primary"
      />
      <div className="mt-6 flex justify-between">
        <Link to="/app/week/plan" search={{ week: shiftWeek(weekStart, 1) }} className="self-center text-xs text-muted-foreground hover:text-foreground">다음 주 계획</Link>
        <Button onClick={() => void finish()} disabled={saveReview.isPending}>회고 저장</Button>
      </div>
    </div>
  );
}
