import * as React from "react";
import { Coffee, Play, SkipForward, Square } from "lucide-react";
import type { Task } from "@open-sunsama/types";
import { usePomodoro } from "@/hooks/usePomodoro";
import { formatCountdown } from "@/lib/pomodoro";
import { cn } from "@/lib/utils";

/** Focus / Pomodoro tabs above the timer: the plain timer, or the focus-break cycle. */
export function PomodoroPanel({
  task,
  children,
}: {
  task: Task;
  /** The regular focus timer, shown on the Focus tab. */
  children: React.ReactNode;
}) {
  const pomo = usePomodoro(task);
  const [tab, setTab] = React.useState<"focus" | "pomodoro">(pomo.state ? "pomodoro" : "focus");
  const onBreak = pomo.state?.phase === "break";

  return (
    <div className="flex flex-col items-start gap-3 sm:items-end">
      <div role="tablist" className="flex rounded-md bg-muted p-0.5 text-xs">
        {(["focus", "pomodoro"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "rounded px-3 py-1 font-medium capitalize transition-colors",
              tab === t ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {t === "focus" ? "Focus" : "Pomodoro"}
          </button>
        ))}
      </div>

      {tab === "focus" ? (
        children
      ) : (
        <div className="flex flex-col items-start gap-2 sm:items-end" data-testid="pomodoro-panel">
          <div className="flex items-end gap-4">
            <div className="flex flex-col items-center gap-1">
              <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                {onBreak && <Coffee className="h-3 w-3" />}
                {pomo.state ? (onBreak ? "Break" : "Focus") : "Ready"}
              </span>
              <span
                data-testid="pomodoro-clock"
                className={cn(
                  "font-sans text-[28px] leading-9 tabular-nums",
                  onBreak ? "text-sky-500" : pomo.state ? "text-emerald-500" : "text-muted-foreground"
                )}
              >
                {formatCountdown(pomo.secondsLeft)}
              </span>
            </div>
            {pomo.state ? (
              <>
                <button
                  type="button"
                  onClick={() => void pomo.skip()}
                  aria-label="Skip to next phase"
                  className="mb-0.5 flex h-10 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:bg-accent"
                >
                  <SkipForward className="h-4 w-4" />
                  Skip
                </button>
                <button
                  type="button"
                  onClick={() => void pomo.stop()}
                  aria-label="Stop pomodoro"
                  className="mb-0.5 flex h-10 items-center gap-1.5 rounded-md border border-emerald-500 px-3 text-xs font-semibold uppercase tracking-wider text-emerald-500 hover:bg-emerald-500/10"
                >
                  <Square className="h-4 w-4" />
                  Stop
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => void pomo.start()}
                aria-label="Start pomodoro"
                className="mb-0.5 flex h-10 items-center gap-2 rounded-md border border-emerald-500 bg-emerald-500 px-4 text-xs font-semibold uppercase tracking-wider text-white hover:bg-emerald-600"
              >
                <Play className="h-4 w-4" />
                Start
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <label className="flex items-center gap-1">
              Focus
              <input
                type="number"
                min={1}
                max={120}
                disabled={!!pomo.state}
                defaultValue={pomo.settings.focusMins}
                key={`f${pomo.settings.focusMins}`}
                onBlur={(e) => {
                  const v = Math.min(120, Math.max(1, Number(e.target.value) || pomo.settings.focusMins));
                  if (v !== pomo.settings.focusMins) pomo.saveSettings({ focusMins: v });
                }}
                aria-label="Focus minutes"
                className="h-7 w-12 rounded border bg-background px-1 text-center"
              />
              min
            </label>
            <label className="flex items-center gap-1">
              Break
              <input
                type="number"
                min={1}
                max={60}
                disabled={!!pomo.state}
                defaultValue={pomo.settings.breakMins}
                key={`b${pomo.settings.breakMins}`}
                onBlur={(e) => {
                  const v = Math.min(60, Math.max(1, Number(e.target.value) || pomo.settings.breakMins));
                  if (v !== pomo.settings.breakMins) pomo.saveSettings({ breakMins: v });
                }}
                aria-label="Break minutes"
                className="h-7 w-12 rounded border bg-background px-1 text-center"
              />
              min
            </label>
            {pomo.state && pomo.state.cycles > 0 && <span>· {pomo.state.cycles} done</span>}
          </div>
        </div>
      )}
    </div>
  );
}
