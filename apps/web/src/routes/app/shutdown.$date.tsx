import * as React from "react";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { addDays, format, isToday, parse } from "date-fns";
import { Check } from "lucide-react";
import type { DailyWrapHighlight, Task } from "@open-sunsama/types";
import { Button } from "@/components/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DurationPicker } from "@/components/ui/duration-picker";
import { cn } from "@/lib/utils";
import { useTasks, useUpdateTask } from "@/hooks/useTasks";
import { useWorkSessionsForDay } from "@/hooks/useWorkSessionsForDay";
import { useDailyWrap, useSaveDailyWrap } from "@/hooks/useRituals";
import { toast } from "@/hooks/use-toast";
import { formatMins } from "@/lib/planning";
import {
  DAY_EMOJIS,
  DISPOSITION_LABELS,
  barScale,
  barTicks,
  compareToEstimate,
  minsByTask,
  retroAction,
  totalMins,
  type Disposition,
} from "@/lib/shutdown";
import { useCarryOver, useWontDoTask } from "@/hooks/useMetacognition";
import { ReasonPicker } from "@/components/metacognition/reason-picker";

const STEPS = ["오늘 돌아보기", "끝내지 못한 일", "회고"] as const;

export default function ShutdownPage() {
  const { date } = useParams({ from: "/app/shutdown/$date" });
  const navigate = useNavigate();
  const day = React.useMemo(() => parse(date, "yyyy-MM-dd", new Date()), [date]);
  const dayLabel = isToday(day) ? "오늘" : format(day, "M월 d일 (EEE)");
  const tomorrow = format(addDays(day, 1), "yyyy-MM-dd");
  const nextWeek = format(addDays(day, 7), "yyyy-MM-dd");

  const [step, setStep] = React.useState(0);
  const { data: tasks = [] } = useTasks({ scheduledDate: date, limit: 200 });
  const { data: sessions = [] } = useWorkSessionsForDay(date);
  const { data: saved } = useDailyWrap(date);
  const saveWrap = useSaveDailyWrap(date);
  const updateTask = useUpdateTask();
  const carryOver = useCarryOver();
  const wontDo = useWontDoTask();

  const worked = React.useMemo(() => minsByTask(sessions), [sessions]);
  const total = totalMins(sessions);
  const scale = barScale(total);

  // "Worked on": every task with time logged that day, plus the ones completed.
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const titleById = new Map(sessions.map((s) => [s.taskId, s.taskTitle]));
  const workedRows = [...new Set([...worked.keys(), ...tasks.filter((t) => t.completedAt).map((t) => t.id)])].map(
    (id) => ({
      id,
      title: taskById.get(id)?.title ?? titleById.get(id) ?? "할 일",
      task: taskById.get(id),
      actual: worked.get(id) ?? taskById.get(id)?.actualMins ?? 0,
    })
  );

  const unfinished = tasks.filter((t) => !t.completedAt);
  const [dispo, setDispo] = React.useState<Record<string, Disposition>>({});
  const dispoOf = (id: string): Disposition => dispo[id] ?? "tomorrow";
  // One optional reason chip per unfinished task; tapping it again clears it.
  const [reasonChip, setReasonChip] = React.useState<Record<string, string | null>>({});

  const completed = tasks.filter((t) => t.completedAt);
  const [notes, setNotes] = React.useState<string | null>(null);
  const [emoji, setEmoji] = React.useState<string | null | undefined>(undefined);
  const [highlightIds, setHighlightIds] = React.useState<Set<string> | null>(null);
  const notesValue = notes ?? saved?.notes ?? "";
  const emojiValue = emoji === undefined ? saved?.emoji ?? null : emoji;
  const highlights = highlightIds ?? new Set((saved?.highlights ?? []).map((h) => h.taskId).filter(Boolean) as string[]);

  const applyDispositions = async () => {
    for (const t of unfinished) {
      const action = retroAction(dispoOf(t.id), reasonChip[t.id], { tomorrow, nextWeek });
      if (action.type === "carry") {
        await carryOver.mutateAsync({
          taskId: t.id,
          scheduledDate: action.scheduledDate,
          reason: { chips: action.chips },
        });
      } else if (action.type === "wont_do") {
        await wontDo.mutateAsync({ taskId: t.id, reason: { chips: action.chips } });
      } else {
        await updateTask.mutateAsync({ id: t.id, data: { archivedAt: new Date().toISOString() } });
      }
    }
  };

  const [finishing, setFinishing] = React.useState(false);
  const finish = async () => {
    setFinishing(true);
    try {
      const hl: DailyWrapHighlight[] = completed
        .filter((t) => highlights.has(t.id))
        .map((t) => ({ taskId: t.id, title: t.title }));
      await saveWrap.mutateAsync({
        notes: notesValue || null,
        emoji: emojiValue,
        highlights: hl,
        plannedMins: tasks.reduce((s, t) => s + (t.estimatedMins ?? 0), 0),
        actualMins: total,
      });
      await applyDispositions();
      toast({ title: "하루를 마무리했어요", description: "내일 만나요." });
      void navigate({ to: "/app/shutdown" });
    } finally {
      setFinishing(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <ol className="mb-6 flex flex-wrap gap-1.5 text-xs" aria-label="하루 마무리 단계">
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

      {step === 0 && (
        <section>
          <h2 className="text-xl font-semibold">하루 마무리</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">{dayLabel}은(는) 어땠나요?</p>
          <h3 className="mb-2 text-sm font-medium">오늘 돌아보기</h3>
          <div className="mb-6" data-testid="worked-bar">
            <div className="mb-1 flex items-baseline justify-between text-[13px]">
              <span><span className="font-semibold tabular-nums">{formatMins(total)}</span> <span className="text-muted-foreground">작업</span></span>
            </div>
            <div className="relative h-3 rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (total / scale) * 100)}%` }} />
              {barTicks(scale).map((t) => (
                <div key={t} className="absolute top-0 h-3 w-px bg-foreground/40" style={{ left: `${(t / scale) * 100}%` }}>
                  <span className="absolute left-1/2 top-4 -translate-x-1/2 text-[10px] text-muted-foreground">{t / 60}h</span>
                </div>
              ))}
            </div>
          </div>
          <h3 className="mb-2 mt-8 text-sm font-medium">작업한 내용</h3>
          {workedRows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border/60 px-3 py-6 text-center text-sm text-muted-foreground">기록된 시간이 아직 없어요.</p>
          ) : (
            <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
              {workedRows.map((r) => (
                <WorkedRow key={r.id} row={r} onSetActual={(mins) => r.task && updateTask.mutate({ id: r.id, data: { actualMins: mins ?? 0 } })} />
              ))}
            </ul>
          )}
        </section>
      )}

      {step === 1 && (
        <section>
          <h2 className="text-xl font-semibold">끝내지 못한 할 일</h2>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">
            각각 어디로 보낼지 정하고, 못 끝낸 이유를 한 번 눌러 남기세요(건너뛰어도 돼요). 하루 마무리를 끝내면 옮겨져요.
          </p>
          {unfinished.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border/60 px-3 py-6 text-center text-sm text-muted-foreground">모두 끝냈어요. 잘했어요.</p>
          ) : (
            <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
              {unfinished.map((t) => (
                <li key={t.id} className="space-y-2 px-3 py-2" data-testid="retro-row">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {t.title}
                      {(t.rolloverCount ?? 0) > 0 && (
                        <span className="ml-1.5 text-[11px] text-muted-foreground" title="이월된 횟수">
                          이월 {t.rolloverCount}회
                        </span>
                      )}
                    </span>
                    <div role="radiogroup" aria-label={`${t.title}의 이동 위치`} className="flex flex-wrap gap-1">
                      {DISPOSITION_LABELS.map(([v, label]) => (
                        <button
                          key={v}
                          role="radio"
                          aria-checked={dispoOf(t.id) === v}
                          onClick={() => setDispo((d) => ({ ...d, [t.id]: v }))}
                          className={cn(
                            "rounded-md px-2 py-1 text-xs",
                            dispoOf(t.id) === v ? "bg-primary text-primary-foreground" : "bg-muted/60 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {dispoOf(t.id) !== "archive" && (
                    <ReasonPicker
                      size="sm"
                      selected={reasonChip[t.id] ?? null}
                      onPick={(chip) =>
                        setReasonChip((r) => ({ ...r, [t.id]: r[t.id] === chip ? null : chip }))
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {step === 2 && (
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold">회고</h2>
            <p className="mt-1 text-sm text-muted-foreground">{dayLabel}은(는) 어땠나요?</p>
          </div>
          <div role="radiogroup" aria-label="오늘 하루는 어땠나요" className="flex gap-2">
            {DAY_EMOJIS.map((e) => (
              <button
                key={e}
                role="radio"
                aria-checked={emojiValue === e}
                onClick={() => setEmoji(emojiValue === e ? null : e)}
                className={cn("h-10 w-10 rounded-full text-xl", emojiValue === e ? "bg-primary/20 ring-2 ring-primary" : "bg-muted/60 hover:bg-muted")}
              >
                {e}
              </button>
            ))}
          </div>
          <textarea
            value={notesValue}
            onChange={(e) => setNotes(e.target.value)}
            rows={8}
            aria-label="회고 메모"
            placeholder="잘된 점은? 바꾸고 싶은 점은? (마크다운 사용 가능)"
            className="w-full rounded-lg border border-border/60 bg-transparent p-3 text-sm outline-hidden focus:border-primary"
          />
          <div>
            <h3 className="mb-2 text-sm font-medium">하이라이트</h3>
            {completed.length === 0 ? (
              <p className="text-sm text-muted-foreground">할 일을 완료하면 하이라이트로 표시돼요.</p>
            ) : (
              <ul className="space-y-1">
                {completed.map((t) => (
                  <li key={t.id}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={highlights.has(t.id)}
                        onChange={() => {
                          const next = new Set(highlights);
                          if (next.has(t.id)) next.delete(t.id);
                          else next.add(t.id);
                          setHighlightIds(next);
                        }}
                      />
                      {t.title}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      <div className="mt-8 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>이전</Button>
          <Link to="/app/shutdown" className="text-xs text-muted-foreground hover:text-foreground">지난 하루 마무리</Link>
        </div>
        {step < STEPS.length - 1 ? (
          <Button onClick={() => setStep(step + 1)}>다음</Button>
        ) : (
          <Button onClick={() => void finish()} disabled={finishing}>하루 마무리 완료</Button>
        )}
      </div>
    </div>
  );
}

function WorkedRow({
  row,
  onSetActual,
}: {
  row: { id: string; title: string; task?: Task; actual: number };
  onSetActual: (mins: number | null) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const estimate = row.task?.estimatedMins ?? null;
  const cmp = compareToEstimate(row.actual, estimate);
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <span className="min-w-0 flex-1 truncate text-sm">{row.title}</span>
      {estimate && (
        <span
          className={cn("text-xs tabular-nums", cmp === "over" ? "text-destructive" : cmp === "under" ? "text-emerald-500" : "text-muted-foreground")}
          title="계획 대비 실제"
        >
          planned {formatMins(estimate)}
        </span>
      )}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`${row.title} 실제 시간 수정`}
            className="rounded bg-muted/60 px-2 py-0.5 text-sm font-medium tabular-nums hover:bg-muted"
          >
            {formatMins(row.actual)}
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <DurationPicker
            label="실제"
            value={row.actual || null}
            onChange={(m) => {
              onSetActual(m);
              setOpen(false);
            }}
            onClose={() => setOpen(false)}
          />
        </PopoverContent>
      </Popover>
    </li>
  );
}
