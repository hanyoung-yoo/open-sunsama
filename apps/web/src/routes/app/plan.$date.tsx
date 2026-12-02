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

const STEPS = ["Add tasks", "Plan time", "What can wait", "Finalize", "Daily plan"] as const;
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
  const dayLabel = isToday(day) ? "today" : format(day, "EEEE, MMM d");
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
      <section aria-label="Tasks for the day">
        <h3 className="mb-2 text-sm font-medium">On {dayLabel} ({open.length})</h3>
        <TaskList tasks={open} empty="Nothing yet. Pull tasks in from the right." />
      </section>
      <section aria-label="Tasks to pull in">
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
              {s === "yesterday" ? `Unfinished yesterday (${yesterdayTasks.filter((t) => !t.completedAt).length})` : `Backlog (${backlogTasks.length})`}
            </button>
          ))}
        </div>
        <TaskList
          tasks={pool}
          empty={source === "yesterday" ? "Nothing left over from yesterday." : "The backlog is empty."}
          action={(t) => (
            <Button size="sm" variant="ghost" className="h-7 gap-1" onClick={() => move(t, date)} aria-label={`Add ${t.title} to ${dayLabel}`}>
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          )}
        />
        {events.length > 0 && (
          <div className="mt-5">
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Calendar</h4>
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
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Planned time for ${t.title}`}>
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
        {open.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No tasks planned.</li>}
      </ul>
    </div>
  );

  const overBy = Math.max(0, planned - Math.min(available, threshold));
  const stepWait = (
    <div className="space-y-5">
      <WorkloadBar plannedMins={planned} availableMins={available} thresholdMins={threshold} />
      <p className="text-sm text-muted-foreground">
        {overBy > 0
          ? `Bump back ${formatMins(overBy)} of tasks that aren't essential.`
          : "Everything fits. You can still bump tasks back."}
      </p>
      <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
        {open.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {t.estimatedMins ? formatMins(t.estimatedMins) : "–"}
            </span>
            <Button size="sm" variant="outline" className="h-7" onClick={() => move(t, tomorrow)}>Tomorrow</Button>
            <Button size="sm" variant="outline" className="h-7" onClick={() => move(t, nextWeek)}>Next week</Button>
            <Button size="sm" variant="outline" className="h-7" onClick={() => move(t, null)}>Backlog</Button>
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
        title: `${placed.length} time block${placed.length === 1 ? "" : "s"} added`,
        description: unplaced.length ? `${unplaced.length} didn't fit in the free time.` : undefined,
      });
    } finally {
      setFilling(false);
    }
  };

  const stepFinalize = (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Button size="sm" onClick={() => void fill()} disabled={filling || !window} className="gap-1.5">
          <Wand2 className="h-3.5 w-3.5" /> Fill free time
        </Button>
      </div>
      <ol className="divide-y divide-border/60 rounded-lg border border-border/60">
        {open.map((t, i) => (
          <li key={t.id} className="flex items-center gap-3 px-3 py-2">
            <span className="w-5 text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
            {blockedTaskIds.has(t.id) && <span className="text-xs text-primary">on calendar</span>}
            <span className="text-xs tabular-nums text-muted-foreground">{t.estimatedMins ? formatMins(t.estimatedMins) : "–"}</span>
            <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => swap(i, -1)} aria-label={`Move ${t.title} up`}><ArrowUp className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === open.length - 1} onClick={() => swap(i, 1)} aria-label={`Move ${t.title} down`}><ArrowDown className="h-4 w-4" /></Button>
          </li>
        ))}
      </ol>
    </div>
  );

  // Daily plan write-up
  const { data: savedPlan } = useDailyPlan(date);
  const savePlan = useSaveDailyPlan(date);
  const generated = React.useMemo(
    () => buildPlanText(format(day, "EEEE, MMM d"), open, channels),
    [day, open, channels]
  );
  const [text, setText] = React.useState<string | null>(null);
  const planText = text ?? savedPlan?.text ?? generated;
  const stepPlan = (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Document and share your plan.</p>
      <textarea
        value={planText}
        onChange={(e) => setText(e.target.value)}
        aria-label="Daily plan"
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
            toast({ title: "Plan copied" });
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Copy
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setText(generated)}>Regenerate</Button>
      </div>
    </div>
  );

  const finish = async () => {
    await savePlan.mutateAsync({ text: planText, completed: true });
    toast({ title: "Plan saved", description: "Have a good day." });
    void navigate({ to: "/app/board" });
  };

  const bodies = [stepAdd, stepTime, stepWait, stepFinalize, stepPlan];
  const headings = [
    [`What do you want to get done ${dayLabel}?`, `Add tasks you want to work on ${dayLabel}.`],
    ["How much time do you plan to spend on that?", "Give each task a planned time."],
    ["What can wait?", "Bump back tasks that aren't essential."],
    [`Finalize your plan for ${dayLabel}`, "Arrange your tasks in the order that you want to work on them."],
    ["Daily plan", "Document and share your plan."],
  ] as const;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6">
      <ol className="mb-6 flex flex-wrap gap-1.5 text-xs" aria-label="Planning steps">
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
        <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={() => setStep(step + 1)}>Next</Button>
        ) : (
          <Button onClick={() => void finish()} disabled={savePlan.isPending}>Finish planning</Button>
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
