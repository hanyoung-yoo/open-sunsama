import { format, isSameMonth, isToday } from "date-fns";
import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";
import { blockSurface, blockTaskDone, eventChipSurface } from "@/lib/block-color";
import { declinedEventClass } from "@/lib/declined-event";
import { getMonthDayEntries } from "@/lib/mobile-calendar-month";
import { dayKey } from "@/lib/mobile-drag";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];
const VISIBLE_ENTRIES = 2;

interface MobileMonthViewProps {
  month: Date;
  days: Date[];
  events: CalendarEvent[];
  blocks: TimeBlock[];
  isLoading: boolean;
  onOpenDay: (day: Date) => void;
  onEventClick: (event: CalendarEvent) => void;
  onBlockClick?: (block: TimeBlock) => void;
}

export function MobileMonthView({
  month,
  days,
  events,
  blocks,
  isLoading,
  onOpenDay,
  onEventClick,
  onBlockClick,
}: MobileMonthViewProps) {
  return (
    <section
      aria-label="월간 캘린더"
      aria-busy={isLoading}
      data-mobile-month
      className="flex min-h-0 min-w-0 flex-1 flex-col"
    >
      <div className="grid shrink-0 grid-cols-7 border-b text-center text-xs text-muted-foreground">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1.5">{day}</span>
        ))}
      </div>
      <div className="min-h-0 flex-1 touch-pan-y touch-pinch-zoom overflow-x-hidden overflow-y-auto overscroll-y-contain">
        <div className="grid min-h-full auto-rows-[minmax(6.75rem,1fr)] grid-cols-7 pb-20">
          {days.map((day) => {
            const dateLabel = format(day, "yyyy년 M월 d일");
            const today = isToday(day);
            const inMonth = isSameMonth(day, month);
            const entries = getMonthDayEntries(day, events, blocks);
            const hidden = entries.length - VISIBLE_ENTRIES;
            return (
              <div
                key={dayKey(day)}
                data-month-day={dayKey(day)}
                className={cn(
                  "flex min-w-0 flex-col gap-0.5 border-r border-b p-0.5",
                  !inMonth && "bg-muted/30"
                )}
              >
                <button
                  type="button"
                  data-month-date
                  aria-label={dateLabel}
                  aria-current={today ? "date" : undefined}
                  onClick={() => onOpenDay(day)}
                  className={cn(
                    "flex h-6 w-full items-center justify-center rounded text-xs font-medium tabular-nums hover:bg-accent",
                    !inMonth && "text-muted-foreground"
                  )}
                >
                  <span className={cn(
                    "grid size-5 place-items-center",
                    today && "rounded-full bg-primary text-primary-foreground"
                  )}>
                    {format(day, "d")}
                  </span>
                </button>
                {entries.slice(0, VISIBLE_ENTRIES).map((entry) => {
                  const label = entry.time ? `${entry.time} ${entry.item.title}` : entry.item.title;
                  return (
                    <button
                      key={`${entry.kind}:${entry.item.id}`}
                      type="button"
                      data-month-entry={entry.kind}
                      aria-label={label}
                      title={label}
                      onClick={() => {
                        if (entry.kind === "event") onEventClick(entry.item);
                        else onBlockClick?.(entry.item);
                      }}
                      className={cn(
                        "w-full min-w-0 rounded-sm px-0.5 py-px text-left text-[11px] leading-3 hover:brightness-90",
                        entry.kind === "event" && declinedEventClass(entry.item),
                        entry.kind === "block" && entry.item.isDraft && "border border-dashed"
                      )}
                      style={entry.kind === "event" ? eventChipSurface(entry.item) : blockSurface(entry.item)}
                    >
                      {entry.time && <span className="block font-medium tabular-nums">{entry.time}</span>}
                      <span className={cn(
                        "block truncate",
                        entry.kind === "block" && blockTaskDone(entry.item) && "line-through"
                      )}>
                        {entry.item.title}
                      </span>
                    </button>
                  );
                })}
                {hidden > 0 && (
                  <button
                    type="button"
                    data-month-overflow
                    aria-label={`${dateLabel} 일정 ${hidden}개 더 보기`}
                    onClick={() => onOpenDay(day)}
                    className="h-5 w-full rounded text-center text-[11px] font-medium tabular-nums text-muted-foreground hover:bg-accent"
                  >
                    +{hidden}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
