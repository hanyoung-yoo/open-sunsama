import * as React from "react";
import { format } from "date-fns";
import { useTimeBlocksForDate } from "@/hooks/useTimeBlocks";
import { useCalendarEvents } from "@/hooks/useCalendars";
import { useClock } from "@/hooks/useClock";
import { blockProgress, formatMinutesKo, minutesUntilNext } from "@/lib/block-progress";

/**
 * Focus mode's time sense: a shrinking bar for the block in progress for
 * this task, with "남은 23분 · 다음 일정까지 41분". Hidden when no block of
 * the task is running now.
 */
export function BlockTimeBar({ taskId }: { taskId: string }) {
  const clock = useClock();
  const today = format(clock, "yyyy-MM-dd");
  const { data: blocks = [] } = useTimeBlocksForDate(today);
  // Local-day bounds as real instants, as the calendar view sends them.
  const [from, to] = React.useMemo(() => {
    const start = new Date(`${today}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return [start.toISOString(), end.toISOString()];
  }, [today]);
  const { data: events = [] } = useCalendarEvents(from, to);

  const current = React.useMemo(
    () =>
      blocks
        .filter((b) => b.taskId === taskId && !b.isDraft)
        .map((b) => ({ block: b, progress: blockProgress(b.startTime, b.endTime, clock) }))
        .find((x) => x.progress),
    [blocks, taskId, clock]
  );
  if (!current?.progress) return null;
  const { block, progress } = current;

  const upcoming = [
    ...blocks.filter((b) => !b.isDraft).map((b) => ({ id: b.id, startTime: b.startTime })),
    ...events
      .filter((e) => !e.isAllDay && e.status !== "cancelled" && e.responseStatus !== "declined")
      .map((e) => ({ id: e.id, startTime: e.startTime })),
  ];
  const nextIn = minutesUntilNext(upcoming, block.endTime, clock, block.id);
  const left = 1 - progress.elapsed;

  return (
    <div className="mb-6" role="status" aria-live="off">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
          style={{ width: `${left * 100}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs tabular-nums text-muted-foreground">
        <span className="font-medium text-foreground">남은 {formatMinutesKo(progress.remainingMins)}</span>
        {nextIn !== null && <> · 다음 일정까지 {formatMinutesKo(nextIn)}</>}
      </p>
    </div>
  );
}
