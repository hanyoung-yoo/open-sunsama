import * as React from "react";
import { Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useCompleteTask } from "@/hooks";
import { timeBlockKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/**
 * The ◯ before a task block's title (Apple Calendar's reminder circle).
 * Tapping it completes the task through the usual completion hook and
 * fills it with ✓. It never starts the block's drag, long press or detail:
 * every press stops here, as on DraftConfirmButton. The hit area reaches
 * 8px past the circle for fingers. Offline, the hook fails at once with
 * the offline message and the circle goes back.
 */
export function TaskCheckCircle({
  taskId,
  done,
  color,
  size = 14,
  inButton = false,
  className,
}: {
  taskId: string;
  done: boolean;
  color: string;
  /** Drawn size in px; 12 is the least. */
  size?: number;
  /** Inside a chip that is itself a <button>: render a span, not a button. */
  inButton?: boolean;
  className?: string;
}) {
  const completeTask = useCompleteTask();
  const queryClient = useQueryClient();
  // The block carries its task from the last fetch; show the tap at once.
  const [optimistic, setOptimistic] = React.useState<boolean | null>(null);
  React.useEffect(() => setOptimistic(null), [done]);
  const checked = optimistic ?? done;
  const px = Math.max(12, size);

  const toggle = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const next = !checked;
    setOptimistic(next);
    completeTask.mutate(
      { id: taskId, completed: next },
      {
        onError: () => setOptimistic(null),
        onSettled: () => {
          void queryClient.invalidateQueries({ queryKey: timeBlockKeys.lists() });
        },
      }
    );
  };
  const Tag = inButton ? "span" : "button";

  return (
    <Tag
      {...(inButton ? { tabIndex: 0 } : { type: "button" as const })}
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? "완료 취소" : "완료"}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors",
        // A bigger target than the circle, without moving the layout.
        "before:absolute before:-inset-2 before:content-['']",
        className
      )}
      style={{
        width: px,
        height: px,
        borderColor: color,
        backgroundColor: checked ? color : "transparent",
      }}
      onMouseDown={stop}
      onPointerDown={stop}
      onPointerDownCapture={stop}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onContextMenu={stop}
      onClick={toggle}
      onKeyDown={(e: React.KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") toggle(e);
      }}
    >
      {checked && <Check className="text-white" style={{ width: px - 4, height: px - 4 }} strokeWidth={3} />}
    </Tag>
  );
}
