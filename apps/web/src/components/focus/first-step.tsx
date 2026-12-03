import * as React from "react";
import { Footprints, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUpdateTask } from "@/hooks/useTasks";
import { useFiveMinute } from "@/hooks/useFiveMinute";
import { useFiveMinuteRun } from "@/lib/five-minute";
import { isSingleClick } from "@/hooks/useTaskTimerToggle";

const MAX_LENGTH = 200;

/**
 * "첫 동작": the tiniest first action, one editable line. Saves on blur or
 * Enter; an empty line clears it.
 */
export function FirstStepField({
  taskId,
  value,
  className,
  inputClassName,
  disabled,
}: {
  taskId: string;
  value: string | null | undefined;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
}) {
  const updateTask = useUpdateTask();
  const [draft, setDraft] = React.useState(value ?? "");
  React.useEffect(() => setDraft(value ?? ""), [value, taskId]);

  const save = () => {
    const next = draft.trim();
    if (next === (value ?? "")) return;
    updateTask.mutate({ id: taskId, data: { firstStep: next || null } });
  };

  return (
    <label className={cn("flex min-w-0 items-center gap-2", className)}>
      <Footprints className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="sr-only">첫 동작</span>
      <span className="shrink-0 text-xs font-medium text-muted-foreground">첫 동작</span>
      <input
        value={draft}
        disabled={disabled}
        maxLength={MAX_LENGTH}
        placeholder="예: 파일 열기"
        enterKeyHint="done"
        onChange={(e) => setDraft(e.target.value.replace(/[\r\n]+/g, " "))}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.blur();
          }
          if (e.key === "Escape") {
            setDraft(value ?? "");
            e.currentTarget.blur();
          }
          e.stopPropagation();
        }}
        className={cn(
          "min-w-0 flex-1 border-none bg-transparent p-0 text-sm shadow-none placeholder:text-muted-foreground/50 focus:outline-hidden focus:ring-0",
          inputClassName
        )}
      />
    </label>
  );
}

/**
 * "5분만": start the task's timer for a five-minute try. Hidden for finished
 * tasks; shows the countdown when this task's try is running.
 */
export function FiveMinuteButton({
  task,
  className,
  size = "md",
}: {
  task: { id: string; title: string; completedAt?: unknown; wontDoAt?: unknown };
  className?: string;
  size?: "sm" | "md";
}) {
  const { start } = useFiveMinute();
  const run = useFiveMinuteRun();
  const [pending, setPending] = React.useState(false);
  if (task.completedAt || task.wontDoAt) return null;
  const running = run?.taskId === task.id;

  return (
    <button
      type="button"
      disabled={pending || running}
      onClick={(e) => {
        e.stopPropagation();
        if (!isSingleClick(e)) return;
        setPending(true);
        void start({ id: task.id, title: task.title }).finally(() => setPending(false));
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1 rounded-md border border-border font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60",
        // Coarse pointers get a 44px target.
        size === "sm" ? "h-7 px-2 text-xs pointer-coarse:h-11" : "h-8 px-2.5 text-[13px] pointer-coarse:h-11",
        className
      )}
      aria-label={`${task.title} 5분만 시작`}
    >
      <Timer className={size === "sm" ? "h-3.5 w-3.5 text-primary" : "h-4 w-4 text-primary"} />
      {running ? "5분 진행 중" : "5분만"}
    </button>
  );
}
