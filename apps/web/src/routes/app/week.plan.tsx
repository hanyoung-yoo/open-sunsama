import * as React from "react";
import { useSearch } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { WeekNav } from "@/components/rituals/week-nav";
import { useChannelMap, useChannels } from "@/hooks/useChannels";
import { useCreateObjective, useDeleteObjective, useUpdateObjective } from "@/hooks/useObjectives";
import { useSaveWeeklyReview, useWeeklyReview } from "@/hooks/useRituals";
import { useTasks, useUpdateTask } from "@/hooks/useTasks";
import { useWeekData, useWeekStart } from "@/hooks/useWeek";
import { formatMins } from "@/lib/planning";
import { remainingObjectiveMins } from "@/lib/week";
import { cn } from "@/lib/utils";

export default function WeekPlanPage() {
  const { week } = useSearch({ from: "/app/week/plan" });
  const weekStart = useWeekStart(week);
  const { progress } = useWeekData(weekStart);
  const channels = useChannelMap();
  const { data: channelList = [] } = useChannels();
  const create = useCreateObjective();
  const update = useUpdateObjective();
  const remove = useDeleteObjective();
  const updateTask = useUpdateTask();
  const { data: backlog = [] } = useTasks({ backlog: true, completed: false, limit: 300 });
  const { data: weekly } = useWeeklyReview(weekStart);
  const saveReview = useSaveWeeklyReview(weekStart);

  const [text, setText] = React.useState("");
  const [mins, setMins] = React.useState("");
  const [channelId, setChannelId] = React.useState("");
  const [notes, setNotes] = React.useState<string | null>(null);
  const [linkingFor, setLinkingFor] = React.useState<string | null>(null);

  const add = async () => {
    const t = text.trim();
    if (!t) return;
    const hours = Number(mins);
    await create.mutateAsync({
      text: t,
      periodStart: weekStart,
      timeEstimateMins: hours > 0 ? Math.round(hours * 60) : null,
      channelId: channelId || null,
    });
    setText("");
    setMins("");
  };

  const remaining = remainingObjectiveMins(progress);
  const unlinked = backlog.filter((t) => !t.objectiveId);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <WeekNav weekStart={weekStart} tab="plan" />
      <h2 className="text-xl font-semibold">주간 목표</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">이번 주에 이루고 싶은 목표를 정해요.</p>

      <form
        className="mb-4 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="이번 주에 무엇을 이루고 싶나요?" aria-label="목표" className="min-w-[14rem] flex-1" maxLength={500} />
        <Input value={mins} onChange={(e) => setMins(e.target.value)} placeholder="시간" aria-label="예상 시간(시간)" type="number" min={0} step={0.5} className="w-24" />
        <select value={channelId} onChange={(e) => setChannelId(e.target.value)} aria-label="채널" className="h-9 rounded-md border border-input bg-transparent px-2 text-sm">
          <option value="">채널 없음</option>
          {channelList.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
        </select>
        <Button type="submit" disabled={!text.trim() || create.isPending}><Plus className="mr-1 h-4 w-4" />추가</Button>
      </form>

      <div className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground" data-testid="week-remaining">
        이번 주 남은 목표 시간: {formatMins(remaining)}
      </div>

      <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
        {progress.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">아직 목표가 없어요.</li>}
        {progress.map((p) => {
          const o = p.objective;
          const ch = o.channelId ? channels.get(o.channelId) : undefined;
          return (
            <li key={o.id} className="px-3 py-2.5">
              <div className="flex items-center gap-3">
                <input type="checkbox" checked={!!o.completedAt} onChange={(e) => update.mutate({ id: o.id, data: { completedAt: e.target.checked ? new Date().toISOString() : null } })} aria-label={`${o.text} 완료`} />
                <span className={cn("min-w-0 flex-1 text-sm", o.completedAt && "text-muted-foreground line-through")}>
                  {ch && <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ backgroundColor: ch.color }} />}
                  {o.text}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">
                  계획 {formatMins(p.plannedMins)}{o.timeEstimateMins ? ` / ${formatMins(o.timeEstimateMins)}` : ""}
                </span>
                <Button variant="ghost" size="sm" className="h-7" onClick={() => setLinkingFor(linkingFor === o.id ? null : o.id)}>
                  Tasks ({p.tasks.length})
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7" aria-label={`${o.text} 삭제`} onClick={() => remove.mutate(o.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
              {linkingFor === o.id && (
                <div className="mt-2 rounded-md bg-muted/40 p-2">
                  {p.tasks.map((t) => (
                    <div key={t.id} className="flex items-center gap-2 py-0.5 text-sm">
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      <button className="text-xs text-muted-foreground hover:text-foreground" onClick={() => updateTask.mutate({ id: t.id, data: { objectiveId: null } })}>연결 해제</button>
                    </div>
                  ))}
                  <select
                    aria-label={`${o.text}에 할 일 연결`}
                    value=""
                    onChange={(e) => e.target.value && updateTask.mutate({ id: e.target.value, data: { objectiveId: o.id } })}
                    className="mt-1 h-8 w-full rounded-md border border-input bg-transparent px-2 text-sm"
                  >
                    <option value="">백로그 할 일 연결…</option>
                    {unlinked.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                  </select>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <h3 className="mb-2 mt-8 text-lg font-semibold">주간 계획</h3>
      <textarea
        value={notes ?? weekly?.planNotes ?? ""}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={() => notes !== null && saveReview.mutate({ planNotes: notes })}
        rows={6}
        aria-label="주간 계획 메모"
        placeholder="이번 주를 어떻게 보낼 계획인가요?"
        className="w-full rounded-lg border border-border/60 bg-transparent p-3 text-sm outline-hidden focus:border-primary"
      />
    </div>
  );
}
