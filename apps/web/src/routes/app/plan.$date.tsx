import * as React from "react";
import { useNavigate, useParams } from "@tanstack/react-router";
import { addDays, format, getDay, parse, isToday } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Copy, Plus, Wand2 } from "lucide-react";
import type { Task } from "@open-sunsama/types";
import { Button } from "@/components/ui";
import { cn } from "@/lib/utils";
import { useTasks, useUpdateTask, useReorderTasks } from "@/hooks/useTasks";
import { useCalendarEvents } from "@/hooks/useCalendars";
import { useTimeBlocksForDate } from "@/hooks/useTimeBlocks";
import { useChannelMap } from "@/hooks/useChannels";
import { useAuth } from "@/hooks/useAuth";
import { useDailyPlan, useSaveDailyPlan } from "@/hooks/useRituals";
import { getApi } from "@/lib/api";
import { timeBlockKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";
import { WorkloadBar } from "@/components/rituals/workload-bar";
import {
  DEFAULT_WORKLOAD_THRESHOLD,
  autoFill,
  availableMins,
  buildPlanText,
  formatMins,
  freeSlots,
  plannedMinsOf,
  workingWindow,
  type Interval,
} from "@/lib/planning";

const STEPS = ["할 일 추가", "시간 계획", "미룰 일", "정리", "하루 계획"] as const;
const QUICK_MINS = [15, 30, 45, 60, 90, 120];

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

export default function PlanPage() {
  const { date } = useParams({ from: "/app/plan/$date" });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const prefs = user?.preferences;
  const channels = useChannelMap();
  const day = React.useMemo(() => parse(date, "yyyy-MM-dd", new Date()), [date]);
  const dayLabel = isToday(day) ? "오늘" : format(day, "M월 d일 (EEE)");
  const yesterday = format(addDays(day, -1), "yyyy-MM-dd");
  const tomorrow = format(addDays(day, 1), "yyyy-MM-dd");
  const nextWeek = format(addDays(day, 7), "yyyy-MM-dd");

  const [step, setStep] = React.useState(0);
  const [source, setSource] = React.useState<"yesterday" | "backlog">("yesterday");

  const { data: dayTasks = [] } = useTasks({ scheduledDate: date, limit: 200 });
  const { data: yesterdayTasks = [] } = useTasks({ scheduledDate: yesterday, completed: false, limit: 200 });
  const { data: backlogTasks = [] } = useTasks({ backlog: true, completed: false, limit: 500 });
  const { data: events = [] } = useCalendarEvents(date, date);
  const { data: blocks = [] } = useTimeBlocksForDate(date);
  const updateTask = useUpdateTask();
  const reorder = useReorderTasks();

  const open = React.useMemo(
    () => dayTasks.filter((t) => !t.completedAt).sort((a, b) => a.position - b.position),
    [dayTasks]
  );

  const window = workingWindow(getDay(day), prefs);
  const eventBusy: Interval[] = React.useMemo(
    () =>
      events
        .filter((e) => !e.isAllDay && e.status !== "cancelled" && e.responseStatus !== "declined")
        .map((e) => ({
          start: minutesOfDay(new Date(e.startTime)),
          end: minutesOfDay(new Date(e.endTime)) || 24 * 60,
        })),
    [events]
  );
  const available = availableMins(window, eventBusy);
  const threshold = prefs?.workloadThresholdMins ?? DEFAULT_WORKLOAD_THRESHOLD;
  const planned = plannedMinsOf(open);

  const move = (task: Task, to: string | null) =>
    updateTask.mutate({ id: task.id, data: { scheduledDate: to } });

  // ───────────── step bodies ─────────────
  const pool = (source === "yesterday" ? yesterdayTasks : backlogTasks).filter(
    (t) => !t.completedAt && t.scheduledDate !== date
  );

  const stepAdd = (
    <div className="grid gap-6 md:grid-cols-2">
      <section aria-label="오늘 할 일">
        <h3 className="mb-2 text-sm font-medium">{dayLabel} 할 일 ({open.length})</h3>
        <TaskList tasks={open} empty="아직 없어요. 오른쪽에서 할 일을 가져오세요." />
      </section>
      <section aria-label="가져올 할 일">
        <div className="mb-2 flex gap-1" role="tablist">
          {(["yesterday", "backlog"] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={source === s}
              onClick={() => setSource(s)}
              className={cn(
                "rounded-md px-2.5 py-1 text-sm",
                source === s ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {s === "yesterday" ? `어제 못 끝낸 일 (${yesterdayTasks.filter((t) => !t.completedAt).length})` : `백로그 (${backlogTasks.length})`}
            </button>
          ))}
        </div>
        <TaskList
          tasks={pool}
          empty={source === "yesterday" ? "어제 남은 일이 없어요." : "백로그가 비어 있어요."}
          action={(t) => (
            <Button size="sm" variant="ghost" className="h-7 gap-1" onClick={() => move(t, date)} aria-label={`${t.title}을(를) ${dayLabel}에 추가`}>
              <Plus className="h-3.5 w-3.5" /> 추가
            </Button>
          )}
        />
        {events.length > 0 && (
          <div className="mt-5">
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">캘린더</h4>
            <ul className="space-y-0.5 text-sm text-muted-foreground">
              {events
                .filter((e) => !e.isAllDay)
                .map((e) => (
                  <li key={e.id} className="flex gap-2">
                    <span className="w-24 shrink-0 tabular-nums">
                      {format(new Date(e.startTime), "HH:mm")}–{format(new Date(e.endTime), "HH:mm")}
                    </span>
                    <span className="truncate">{e.title}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );

  const stepTime = (
    <div className="space-y-5">
      <WorkloadBar plannedMins={planned} availableMins={available} thresholdMins={threshold} />
      <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
        {open.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="min-w-0 basis-full truncate text-sm sm:basis-0 sm:flex-1">{t.title}</span>
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`${t.title} 예상 시간`}>
              {QUICK_MINS.map((m) => (
                <button
                  key={m}
                  onClick={() => updateTask.mutate({ id: t.id, data: { estimatedMins: t.estimatedMins === m ? null : m } })}
                  aria-pressed={t.estimatedMins === m}
                  className={cn(
                    "rounded-md px-2 py-1 text-xs tabular-nums",
                    t.estimatedMins === m ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  {formatMins(m)}
                </button>
              ))}
            </div>
          </li>
        ))}
        {open.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">계획된 할 일이 없어요.</li>}
      </ul>
    </div>
  );

  const overBy = Math.max(0, planned - Math.min(available, threshold));
  const stepWait = (
    <div className="space-y-5">
      <WorkloadBar plannedMins={planned} availableMins={available} thresholdMins={threshold} />
      <p className="text-sm text-muted-foreground">
        {overBy > 0
          ? `꼭 필요하지 않은 ${formatMins(overBy)} 분량의 할 일을 미루세요.`
          : "모두 들어가요. 그래도 일부를 미룰 수 있어요."}
      </p>
      <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
        {open.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {t.estimatedMins ? formatMins(t.estimatedMins) : "–"}
            </span>
            <Button size="sm" variant="outline" className="h-7" onClick={() => move(t, tomorrow)}>내일</Button>
            <Button size="sm" variant="outline" className="h-7" onClick={() => move(t, nextWeek)}>다음 주</Button>
            <Button size="sm" variant="outline" className="h-7" onClick={() => move(t, null)}>백로그</Button>
          </li>
        ))}
      </ul>
    </div>
  );

  const blockedTaskIds = new Set(blocks.map((b) => b.taskId).filter(Boolean));
  const swap = (i: number, d: number) => {
    const ids = open.map((t) => t.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    reorder.mutate({ date, taskIds: ids });
  };
  const [filling, setFilling] = React.useState(false);
  const fill = async () => {
    if (!window) return;
    setFilling(true);
    try {
      const blockBusy = blocks.map((b) => ({
        start: minutesOfDay(new Date(b.startTime)),
        end: minutesOfDay(new Date(b.endTime)) || 24 * 60,
      }));
      const slots = freeSlots(window, [...eventBusy, ...blockBusy]);
      const now = new Date();
      const notBefore = isToday(day) ? Math.ceil(minutesOfDay(now) / 15) * 15 : 0;
      const todo = open.filter((t) => !blockedTaskIds.has(t.id)).map((t) => ({ id: t.id, mins: t.estimatedMins }));
      const { placed, unplaced } = autoFill(todo, slots, notBefore);
      const byId = new Map(open.map((t) => [t.id, t]));
      for (const p of placed) {
        const base = new Date(day);
        const start = new Date(base.setHours(0, p.start, 0, 0));
        const end = new Date(new Date(day).setHours(0, p.end, 0, 0));
        await getApi().timeBlocks.create({ taskId: p.taskId, title: byId.get(p.taskId)!.title, startTime: start, endTime: end });
      }
      await qc.invalidateQueries({ queryKey: timeBlockKeys.lists() });
      toast({
        title: `타임블록 ${placed.length}개를 추가했어요`,
        description: unplaced.length ? `${unplaced.length}개는 빈 시간에 들어가지 않았어요.` : undefined,
      });
    } finally {
      setFilling(false);
    }
  };

  const stepFinalize = (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Button size="sm" onClick={() => void fill()} disabled={filling || !window} className="gap-1.5">
          <Wand2 className="h-3.5 w-3.5" /> 빈 시간 채우기
        </Button>
      </div>
      <ol className="divide-y divide-border/60 rounded-lg border border-border/60">
        {open.map((t, i) => (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2">
            <span className="w-5 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
            {blockedTaskIds.has(t.id) && <span className="text-xs text-primary">캘린더에 있음</span>}
            <span className="text-xs tabular-nums text-muted-foreground">{t.estimatedMins ? formatMins(t.estimatedMins) : "–"}</span>
            <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => swap(i, -1)} aria-label={`${t.title} 위로 이동`}><ArrowUp className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === open.length - 1} onClick={() => swap(i, 1)} aria-label={`${t.title} 아래로 이동`}><ArrowDown className="h-4 w-4" /></Button>
          </li>
        ))}
      </ol>
    </div>
  );

  // Daily plan write-up
  const { data: savedPlan } = useDailyPlan(date);
  const savePlan = useSaveDailyPlan(date);
  const generated = React.useMemo(
    () => buildPlanText(format(day, "M월 d일 (EEE)"), open, channels),
    [day, open, channels]
  );
  const [text, setText] = React.useState<string | null>(null);
  const planText = text ?? savedPlan?.text ?? generated;
  const stepPlan = (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">계획을 정리하고 공유하세요.</p>
      <textarea
        value={planText}
        onChange={(e) => setText(e.target.value)}
        aria-label="하루 계획"
        rows={14}
        className="w-full rounded-lg border border-border/60 bg-transparent p-3 font-mono text-sm outline-hidden focus:border-primary"
      />
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            void navigator.clipboard?.writeText(planText);
            toast({ title: "계획을 복사했어요" });
          }}
        >
          <Copy className="h-3.5 w-3.5" /> 복사
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setText(generated)}>다시 만들기</Button>
      </div>
    </div>
  );

  const finish = async () => {
    await savePlan.mutateAsync({ text: planText, completed: true });
    toast({ title: "계획을 저장했어요", description: "좋은 하루 보내세요." });
    void navigate({ to: "/app/board" });
  };

  const bodies = [stepAdd, stepTime, stepWait, stepFinalize, stepPlan];
  const headings = [
    [`${dayLabel} 무엇을 끝내고 싶나요?`, `${dayLabel} 할 일을 추가하세요.`],
    ["시간을 얼마나 쓸 계획인가요?", "각 할 일에 예상 시간을 정해 주세요."],
    ["미룰 수 있는 일은?", "꼭 필요하지 않은 할 일은 미루세요."],
    [`${dayLabel} 계획 정리`, "할 일을 작업할 순서대로 배치하세요."],
    ["하루 계획", "계획을 정리하고 공유하세요."],
  ] as const;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <ol className="mb-6 flex flex-wrap gap-1.5 text-xs" aria-label="계획 단계">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button
              onClick={() => setStep(i)}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1",
                i === step ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:text-foreground"
              )}
            >
              {i < step && <Check className="h-3 w-3" />}
              {i + 1}. {s}
            </button>
          </li>
        ))}
      </ol>
      <h2 className="text-xl font-semibold">{headings[step]![0]}</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">{headings[step]![1]}</p>
      {step === 0 && open.length > 0 && (
        <WorkloadBar className="mb-5" plannedMins={planned} availableMins={available} thresholdMins={threshold} />
      )}
      {bodies[step]}
      <div className="mt-8 flex justify-between">
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>이전</Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={() => setStep(step + 1)}>다음</Button>
        ) : (
          <Button onClick={() => void finish()} disabled={savePlan.isPending}>계획 완료</Button>
        )}
      </div>
    </div>
  );
}

function TaskList({
  tasks,
  empty,
  action,
}: {
  tasks: Task[];
  empty: string;
  action?: (t: Task) => React.ReactNode;
}) {
  const channels = useChannelMap();
  if (tasks.length === 0) return <p className="rounded-lg border border-dashed border-border/60 px-3 py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
      {tasks.map((t) => {
        const ch = t.channelId ? channels.get(t.channelId) : undefined;
        return (
          <li key={t.id} className="flex items-center gap-2 px-3 py-1.5">
            {ch && <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: ch.color }} />}
            <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
            {t.estimatedMins ? <span className="text-xs tabular-nums text-muted-foreground">{formatMins(t.estimatedMins)}</span> : null}
            {action?.(t)}
          </li>
        );
      })}
    </ul>
  );
}
