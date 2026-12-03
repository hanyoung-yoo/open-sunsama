import { format } from "date-fns";
import { TIMELINE_START_HOUR } from "@/hooks/useCalendarDnd";
import { useHourHeight } from "@/hooks/calendar-zoom";
import { timePattern } from "@/lib/time-format";
import { cn } from "@/lib/utils";
import type { CreateDraft } from "./use-mobile-create-drag";

/**
 * The block a long-press create-drag is making, drawn in its day column:
 * solid while the finger stretches it, then kept (dashed) while the
 * create sheet is open. `compact` for the narrow 3-day / week columns.
 */
export function CreateDraftPreview({
  draft,
  compact = false,
}: {
  draft: CreateDraft;
  compact?: boolean;
}) {
  const hourHeight = useHourHeight("mobile");
  const top = ((draft.startMin - TIMELINE_START_HOUR * 60) / 60) * hourHeight;
  const height = Math.max(((draft.endMin - draft.startMin) / 60) * hourHeight, 16);
  const at = (min: number) => new Date(2000, 0, 1, 0, min);
  const label = `${format(at(draft.startMin), timePattern())} – ${format(at(draft.endMin), timePattern())}`;
  return (
    <div
      data-create-draft
      aria-hidden
      className={cn(
        "pointer-events-none absolute z-30 overflow-hidden rounded-md border-l-[3px] border-primary bg-primary/20 text-foreground shadow-sm",
        "motion-safe:transition-[top,height] motion-safe:duration-75",
        compact ? "inset-x-0.5 px-0.5 py-0.5 text-[10px] leading-tight" : "inset-x-1 px-2 py-1 text-xs",
        !draft.dragging && "border-dashed"
      )}
      style={{ top, height }}
    >
      <span className="block whitespace-nowrap font-semibold">새 일정</span>
      <span className="block whitespace-nowrap tabular-nums text-primary">{label}</span>
    </div>
  );
}
