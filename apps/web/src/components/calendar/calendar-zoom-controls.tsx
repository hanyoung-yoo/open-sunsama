import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useCalendarZoomControls,
  type CalendarZoomKind,
} from "@/hooks/calendar-zoom";

interface CalendarZoomControlsProps {
  kind?: CalendarZoomKind;
  className?: string;
}

/** Small −/+ pair (tap the middle to reset) as an alternative to pinching. */
export function CalendarZoomControls({
  kind = "desktop",
  className,
}: CalendarZoomControlsProps) {
  const { zoomIn, zoomOut, reset, canZoomIn, canZoomOut, isDefault } =
    useCalendarZoomControls(kind);
  const btn =
    "grid h-7 w-7 place-items-center rounded text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40 disabled:hover:text-muted-foreground";
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-md border border-border/50 bg-muted/30 p-0.5",
        className
      )}
      role="group"
      aria-label="시간 간격"
    >
      <button
        type="button"
        className={btn}
        onClick={zoomOut}
        disabled={!canZoomOut}
        aria-label="시간 간격 줄이기"
        title="시간 간격 줄이기 (핀치로도 조절)"
      >
        <Minus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className={cn(btn, "w-auto px-1.5 text-[11px] font-medium")}
        onClick={reset}
        disabled={isDefault}
        aria-label="기본 크기로"
        title="기본 크기로"
      >
        기본
      </button>
      <button
        type="button"
        className={btn}
        onClick={zoomIn}
        disabled={!canZoomIn}
        aria-label="시간 간격 늘리기"
        title="시간 간격 늘리기 (핀치로도 조절)"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
