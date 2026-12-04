import * as React from "react";
import { useCascadeResizeTimeBlock } from "@/hooks";
import {
  endOfDay,
  format,
  isSameDay,
  isToday,
  startOfDay,
} from "date-fns";
import type { CalendarEvent, TimeBlock } from "@open-sunsama/types";
import { cn } from "@/lib/utils";
import { DraftConfirmButton } from "@/components/calendar/draft-confirm-button";
import { DRAFT_BLOCK_CLASS, DraftTag } from "@/components/calendar/draft-block";
import { declinedEventClass } from "@/lib/declined-event";
import { ScrollArea } from "@/components/ui";
import {
  TIMELINE_START_HOUR,
  TIMELINE_END_HOUR,
} from "@/hooks/calendar-dnd-utils";
import {
  getHourHeight,
  useHourHeight,
  useCalendarPinchZoom,
  shouldShowHourLabel,
} from "@/hooks/calendar-zoom";
import { useVisibleCalendarEvents } from "@/hooks/useVisibleCalendarEvents";
import { useTimeBlocksForDateRange } from "@/hooks/useTimeBlocks";
import { useWorkSessions } from "@/hooks/useWorkSessions";
import {
  WorkSessionBlock,
  sessionLayoutItem,
  sessionsOnDay,
} from "@/components/calendar/work-session-block";
import type { LayoutItem, LayoutResult } from "@/components/calendar/event-layout";
import { laneBox, layoutWithOverflow, maxLanesFor } from "@/lib/column-lanes";
import { formatHourLabel, timePattern } from "@/lib/time-format";
import { dayKey } from "@/lib/mobile-drag";
import {
  NO_TOUCH_CALLOUT_STYLE,
  suppressTouchContextMenu,
  useMobileTouchDrag,
  TIMELINE_SCROLL_CLASS,
} from "./use-mobile-touch-drag";
import { BLOCK_DRAG_PREFIX, useMobileBlockMove } from "./use-mobile-block-move";
import {
  BlockActionBar,
  BlockHandles,
  DRAG_LABEL_OFFSET,
  DragTimeLabel,
  KEEP_SELECTION_ATTR,
  SELECTED_BLOCK_CLASS,
  useBlockActions,
  useEventActions,
  type useBlockSelection,
} from "./mobile-block-edit";
import {
  eventSelectionId,
  selectedEventId,
  type EventEditTools,
} from "@/lib/event-edit";
import { actionBarPlacement, showsResizeHandles } from "@/lib/block-edit";
import {
  blockColor,
  blockSurface,
  blockTaskDone,
  eventChipSurface,
  showsCheckCircle,
} from "@/lib/block-color";
import { TaskCheckCircle } from "@/components/calendar/task-check-circle";
import { EMPTY_SLOT_ATTR, type MobileCreateDrag } from "./use-mobile-create-drag";
import { CreateDraftPreview } from "./create-draft-preview";
import { nextCarried, withCarried, type Carried } from "@/lib/carry-drag";

/** The hour gutter, wide enough for "오전 10시" on one line (w-11 = 44px). */
const GUTTER_CLASS = "w-11 shrink-0 border-r bg-muted/30";
const GUTTER_PX = 44;

/** Full width, for an item the lane layout has no entry for. */
const FULL_LANE: LayoutResult = { lane: 0, columnCount: 1 };

interface MobileMultiDayViewProps {
  /** Days to show side by side (3 for the 3-day view, 7 for the week). */
  days: Date[];
  /** Tap a column header to drop into the single-day timeline for that date. */
  onSelectDate: (date: Date) => void;
  onEventClick: (event: CalendarEvent) => void;
  /** What a long-pressed event's action bar may do, from its calendar. */
  eventTools: (event: CalendarEvent) => EventEditTools;
  onBlockClick: (block: TimeBlock) => void;
  /** Reports a block drag starting and ending, so swipes can stand down. */
  onDraggingChange?: (dragging: boolean) => void;
  /**
   * Set to a getter for the finger holding a block a second finger may
   * carry to the next or previous period (see useSwipePager).
   */
  carryTouchIdRef?: React.MutableRefObject<() => number | null>;
  /** Long-press empty space and drag to make a new block. */
  createDrag?: MobileCreateDrag;
  /** The calendar's block selection, kept when switching to the day view. */
  selection: ReturnType<typeof useBlockSelection>;
  /** Opens the 1-day timeline on `day`, where narrow columns' blocks resize. */
  onOpenDay: (day: Date) => void;
  className?: string;
}

/** Minutes from the top of the timeline for a given instant on `day`. */
function minutesFromTop(day: Date, time: Date) {
  const start = startOfDay(day);
  const mins = (time.getTime() - start.getTime()) / 60000;
  return mins - TIMELINE_START_HOUR * 60;
}

/** Chip geometry: clamped to the visible window, with a readable minimum. */
function chipStyle(day: Date, start: Date, end: Date, hourHeight: number) {
  const topMins = Math.max(minutesFromTop(day, start), 0);
  const endMins = Math.min(
    minutesFromTop(day, end),
    (TIMELINE_END_HOUR + 1 - TIMELINE_START_HOUR) * 60
  );
  const height = Math.max(((endMins - topMins) / 60) * hourHeight, 16);
  return { top: (topMins / 60) * hourHeight, height };
}

/**
 * An item's slot for the lane layout: clipped to the day and at least as
 * tall as its chip is drawn, so a short chip doesn't overlap the next.
 */
function laneItem(
  id: string,
  day: Date,
  start: Date,
  end: Date,
  hourHeight: number
): LayoutItem {
  const dayStart = startOfDay(day);
  const dayEnd = endOfDay(day);
  const s = start < dayStart ? dayStart : start;
  const e = end > dayEnd ? dayEnd : end;
  const minEnd = new Date(s.getTime() + (16 / hourHeight) * 3_600_000);
  return { id, start: s, end: e > minEnd ? e : minEnd };
}

/**
 * The 3-day and week modes of the mobile calendar.
 *
 * Standard phone-calendar treatment: one shared hour gutter, a narrow column
 * per day, and compact chips you tap to open. Long-press a time block to
 * drag it: up and down changes the time, sideways moves it to another day
 * (and its task with it). Tap-empty-slot to create stays in the 1-day
 * timeline — tapping a day header jumps there.
 */
export function MobileMultiDayView({
  days,
  onSelectDate,
  onEventClick,
  eventTools,
  onBlockClick,
  onDraggingChange,
  carryTouchIdRef,
  createDrag,
  selection,
  onOpenDay,
  className,
}: MobileMultiDayViewProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const hourHeight = useHourHeight("mobile");
  // While a block or a new block is dragged, a second finger pages; it
  // never zooms.
  const pinchSuspendedRef = React.useRef(false);
  useCalendarPinchZoom(scrollRef, "mobile", 0, () => pinchSuspendedRef.current);
  const hours = React.useMemo(
    () =>
      Array.from(
        { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
        (_, i) => i + TIMELINE_START_HOUR
      ),
    []
  );

  const rangeStart = days[0] ?? new Date();
  const rangeEnd = days[days.length - 1] ?? rangeStart;

  const { data: blocks = [] } = useTimeBlocksForDateRange(
    startOfDay(rangeStart),
    endOfDay(rangeEnd)
  );
  // Without the events a block mirrors (see useVisibleCalendarEvents).
  const rangeFrom = startOfDay(rangeStart).toISOString();
  const rangeTo = endOfDay(rangeEnd).toISOString();
  const { data: events } = useVisibleCalendarEvents(rangeFrom, rangeTo, blocks);
  const { data: sessions = [] } = useWorkSessions(
    startOfDay(rangeStart).toISOString(),
    endOfDay(rangeEnd).toISOString()
  );

  const commitBlockMove = useMobileBlockMove();
  const cascadeResize = useCascadeResizeTimeBlock();
  const blockActions = useBlockActions();
  const eventActions = useEventActions(rangeFrom, rangeTo);
  // The dragged block and its column, kept while a second finger pages to
  // a period that doesn't load it (see `carried` below).
  const carriedRef = React.useRef<{ block: TimeBlock; column: number } | null>(null);
  // Blocks drag as `block:<id>`, events by their own id.
  const touchDrag = useMobileTouchDrag({
    onLongPress: (dragId) =>
      selection.dispatch({
        type: "long-press",
        blockId: dragId.startsWith(BLOCK_DRAG_PREFIX)
          ? dragId.slice(BLOCK_DRAG_PREFIX.length)
          : eventSelectionId(dragId),
      }),
    onCommit: (dragId, startTime, endTime, mode) => {
      if (!dragId.startsWith(BLOCK_DRAG_PREFIX)) {
        eventActions.retime(dragId, startTime, endTime);
        return;
      }
      const blockId = dragId.slice(BLOCK_DRAG_PREFIX.length);
      const block =
        blocks.find((b) => b.id === blockId) ??
        (carriedRef.current?.block.id === blockId ? carriedRef.current.block : undefined);
      if (!block) return;
      if (mode === "move") commitBlockMove(block, startTime, endTime);
      else cascadeResize.mutate({ id: block.id, startTime, endTime });
    },
  });
  const drag = touchDrag.dragState;
  const isDragging = touchDrag.isDragging;
  pinchSuspendedRef.current = isDragging || createDrag?.draft?.dragging === true;
  React.useEffect(() => {
    onDraggingChange?.(isDragging);
  }, [isDragging, onDraggingChange]);
  const { carryTouchId, reposition } = touchDrag;
  React.useEffect(() => {
    if (!carryTouchIdRef) return;
    carryTouchIdRef.current = () => carryTouchId(isCarryableRef.current);
    return () => {
      carryTouchIdRef.current = () => null;
    };
  }, [carryTouchIdRef, carryTouchId]);
  // The days changed under a carried block: re-place it on the new page.
  const firstDayKey = dayKey(rangeStart);
  React.useEffect(() => {
    reposition();
  }, [firstDayKey, reposition]);

  // The dragged block stays rendered (hidden) in the column it started in
  // when the page no longer loads it: iOS sends a touch's events to the
  // element it began on, and a removed one's never reach the drag's
  // document listeners. Columns are keyed by position, so paging by whole
  // pages keeps that element where it was.
  const dragBlockId = drag?.eventId.startsWith(BLOCK_DRAG_PREFIX)
    ? drag.eventId.slice(BLOCK_DRAG_PREFIX.length)
    : null;
  const liveDragBlock = dragBlockId ? blocks.find((b) => b.id === dragBlockId) : undefined;
  const [carried, setCarried] = React.useState<{ block: TimeBlock; column: number } | null>(
    null
  );
  if (!dragBlockId && carried) setCarried(null);
  if (liveDragBlock && liveDragBlock !== carried?.block) {
    const column = days.findIndex((d) => isSameDay(d, new Date(liveDragBlock.startTime)));
    if (column >= 0) setCarried({ block: liveDragBlock, column });
  }
  carriedRef.current = dragBlockId ? carried : null;
  const dragBlock = drag
    ? (blocks.find((b) => `${BLOCK_DRAG_PREFIX}${b.id}` === drag.eventId) ??
      (carried && `${BLOCK_DRAG_PREFIX}${carried.block.id}` === drag.eventId
        ? carried.block
        : undefined))
    : undefined;
  // The same for a calendar event carried to another period.
  const dragEventId = drag && !drag.eventId.startsWith(BLOCK_DRAG_PREFIX) ? drag.eventId : null;
  const liveDragEvent = dragEventId ? events.find((e) => e.id === dragEventId) : undefined;
  const [carriedEvent, setCarriedEvent] = React.useState<Carried<CalendarEvent> | null>(null);
  const nextCarriedEvent = nextCarried(
    carriedEvent,
    dragEventId,
    liveDragEvent,
    liveDragEvent
      ? days.findIndex((d) => isSameDay(d, new Date(liveDragEvent.startTime)))
      : -1
  );
  if (nextCarriedEvent !== carriedEvent) setCarriedEvent(nextCarriedEvent);
  // Blocks, and events their calendar lets you move, ride a page change.
  const isCarryableRef = React.useRef<(dragId: string) => boolean>(() => false);
  isCarryableRef.current = (dragId) => {
    if (dragId.startsWith(BLOCK_DRAG_PREFIX)) return true;
    const event =
      events.find((e) => e.id === dragId) ??
      (nextCarriedEvent?.item.id === dragId ? nextCarriedEvent.item : undefined);
    return !!event && eventTools(event).edit;
  };
  const dragEvent = drag && !dragBlock
    ? (liveDragEvent ?? (nextCarriedEvent?.item.id === drag.eventId ? nextCarriedEvent.item : undefined))
    : undefined;
  const dragTitle = dragBlock?.title ?? dragEvent?.title;
  const selectedBlock = selection.selectedId
    ? blocks.find((b) => b.id === selection.selectedId)
    : undefined;
  const selectedEventKey = selectedEventId(selection.selectedId);
  const selectedEvent = selectedEventKey
    ? events.find((e) => e.id === selectedEventKey)
    : undefined;
  const selectedEventTools = selectedEvent ? eventTools(selectedEvent) : null;
  // What the handles (or the week's 길이 조절) resize.
  const handleTarget = selectedBlock
    ? {
        dragId: `${BLOCK_DRAG_PREFIX}${selectedBlock.id}`,
        layoutKey: `block:${selectedBlock.id}`,
        startTime: new Date(selectedBlock.startTime),
        endTime: new Date(selectedBlock.endTime),
      }
    : selectedEvent && selectedEventTools?.edit
      ? {
          dragId: selectedEvent.id,
          layoutKey: `event:${selectedEvent.id}`,
          startTime: new Date(selectedEvent.startTime),
          endTime: new Date(selectedEvent.endTime),
        }
      : null;
  // Columns narrower than a handle pair (the week) offer the day view instead.
  const columnWidth =
    ((scrollRef.current?.clientWidth ?? window.innerWidth) - GUTTER_PX) / days.length;
  const withHandles = showsResizeHandles(columnWidth);
  // Items at the same time sit side by side, as on the desktop; a narrow
  // column gives up after a few lanes and shows `+N`.
  const maxLanes = maxLanesFor(columnWidth);

  // Scroll to the working day (08:00) on mount, like the day view does.
  React.useEffect(() => {
    const viewport = scrollRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    );
    if (viewport) {
      viewport.scrollTop = Math.max((8 - TIMELINE_START_HOUR) * getHourHeight("mobile"), 0);
    }
  }, []);

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      {/* Day headers — tap one to open that day full-width */}
      <div className="flex shrink-0 border-b bg-background">
        <div className={GUTTER_CLASS} />
        {days.map((day) => (
          <button
            key={day.toISOString()}
            onClick={() => onSelectDate(day)}
            className={cn(
              "flex-1 border-r border-border/40 py-1.5 text-center last:border-r-0 active:bg-muted",
              isToday(day) && "bg-primary/5"
            )}
          >
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {format(day, "EEE")}
            </div>
            <div
              className={cn(
                "mx-auto mt-0.5 grid h-6 w-6 place-items-center rounded-full text-[13px] font-semibold tabular-nums",
                isToday(day) && "bg-primary text-primary-foreground"
              )}
            >
              {format(day, "d")}
            </div>
          </button>
        ))}
      </div>

      <ScrollArea className={TIMELINE_SCROLL_CLASS} ref={scrollRef}>
        <div
          data-mobile-columns
          className="relative flex"
          style={{ minHeight: hours.length * hourHeight, ...NO_TOUCH_CALLOUT_STYLE }}
        >
          {/* Hour gutter */}
          <div className={GUTTER_CLASS}>
            {hours.map((hour) => (
              <div
                key={hour}
                className="relative border-b border-border/50"
                style={{ height: hourHeight }}
              >
                <span className="absolute -top-1.5 right-1 whitespace-nowrap text-[9px] font-medium tabular-nums text-muted-foreground">
                  {shouldShowHourLabel(hour, hourHeight) ? formatHourLabel(hour) : null}
                </span>
              </div>
            ))}
          </div>

          {/* One column per day */}
          {days.map((day, columnIndex) => {
            const dayEvents = events.filter(
              (event) =>
                !event.isAllDay && isSameDay(new Date(event.startTime), day)
            );
            const dayBlocks = blocks.filter((block) =>
              isSameDay(new Date(block.startTime), day)
            );
            // The carried block, kept (hidden) in the column it began in.
            const renderedBlocks =
              carried &&
              dragBlockId === carried.block.id &&
              carried.column === columnIndex &&
              !dayBlocks.some((b) => b.id === carried.block.id)
                ? [...dayBlocks, carried.block]
                : dayBlocks;
            const daySessions = sessionsOnDay(sessions, day);
            const { lanes, overflows } = layoutWithOverflow(
              [
                ...dayEvents.map((event) =>
                  laneItem(
                    `event:${event.id}`,
                    day,
                    new Date(event.startTime),
                    new Date(event.endTime),
                    hourHeight
                  )
                ),
                ...dayBlocks.map((block) =>
                  laneItem(
                    `block:${block.id}`,
                    day,
                    new Date(block.startTime),
                    new Date(block.endTime),
                    hourHeight
                  )
                ),
                ...daySessions.map((session) => {
                  const slot = sessionLayoutItem(session, day);
                  return laneItem(slot.id, day, slot.start, slot.end, hourHeight);
                }),
              ],
              maxLanes
            );
            const nowTop = isToday(day)
              ? (minutesFromTop(day, new Date()) / 60) * hourHeight
              : null;

            return (
              <div
                // By position, not date: a block carried to another page by
                // a second finger keeps its (hidden) element in this column.
                key={columnIndex}
                // The touch drag finds day columns by these attributes.
                data-mobile-timeline
                data-day={dayKey(day)}
                className={cn(
                  "relative min-w-0 flex-1 touch-pan-y border-r border-border/40 last:border-r-0",
                  isToday(day) && "bg-primary/3"
                )}
                onTouchStart={createDrag?.handleTouchStart}
                onTouchMove={createDrag?.handleTouchMove}
                onTouchEnd={createDrag?.handleTouchEnd}
                onTouchCancel={createDrag?.handleTouchEnd}
              >
                {hours.map((hour) => (
                  <div
                    key={hour}
                    {...{ [EMPTY_SLOT_ATTR]: "" }}
                    className="border-b border-border/30"
                    style={{ height: hourHeight }}
                  />
                ))}

                {createDrag?.draft?.day === dayKey(day) && (
                  <CreateDraftPreview draft={createDrag.draft} compact />
                )}

                {renderedBlocks.map((block) => {
                  const carriedAway = !isSameDay(new Date(block.startTime), day);
                  const lane = lanes.get(`block:${block.id}`);
                  if (!lane && selection.selectedId !== block.id && !carriedAway) return null;
                  const box = laneBox(lane ?? FULL_LANE);
                  const { top, height } = chipStyle(
                    day,
                    new Date(block.startTime),
                    new Date(block.endTime),
                    hourHeight
                  );
                  const dragId = `${BLOCK_DRAG_PREFIX}${block.id}`;
                  const isSelected = selection.selectedId === block.id;
                  const chip = (
                    <button
                      key={block.id}
                      {...(isSelected ? { [KEEP_SELECTION_ATTR]: "" } : {})}
                      {...suppressTouchContextMenu}
                      // A selected block moves at first touch, no long press.
                      onTouchStart={(e) =>
                        touchDrag.handleTouchStart(
                          dragId,
                          day,
                          new Date(block.startTime),
                          new Date(block.endTime),
                          e,
                          { crossDay: true, immediate: isSelected }
                        )
                      }
                      onTouchMove={touchDrag.handleTouchMove}
                      onTouchEnd={touchDrag.handleTouchEnd}
                      onTouchCancel={touchDrag.handleTouchEnd}
                      onClick={() => {
                        if (touchDrag.shouldSuppressClick()) return;
                        if (selection.tapSwallowed()) return;
                        const open = selection.dispatch({
                          type: "tap-block",
                          blockId: block.id,
                        });
                        if (open) onBlockClick(block);
                      }}
                      // Same tint and edge as the day view's TimeBlock.
                      style={{
                        ...blockSurface(block),
                        ...(block.isDraft ? {} : { top, height, ...box }),
                      }}
                      className={cn(
                        "absolute z-10 flex items-start overflow-hidden rounded border-l-[3px] px-1 py-0.5 text-left text-[11px] leading-tight text-foreground transition-all active:brightness-95",
                        block.isDraft && cn(DRAFT_BLOCK_CLASS, "inset-0 pr-5"),
                        isSelected && SELECTED_BLOCK_CLASS,
                        drag?.eventId === dragId && "opacity-40",
                        carriedAway && "invisible pointer-events-none"
                      )}
                    >
                      <span
                        className={cn(
                          "flex min-w-0 items-start gap-0.5",
                          blockTaskDone(block) && "opacity-60"
                        )}
                      >
                        {showsCheckCircle(block) && block.taskId && (
                          <TaskCheckCircle
                            inButton
                            taskId={block.taskId}
                            done={blockTaskDone(block)}
                            color={blockColor(block)}
                            size={12}
                            className="mt-px"
                          />
                        )}
                        <span
                          className={cn(
                            "line-clamp-2 min-w-0 break-all",
                            blockTaskDone(block) && "line-through"
                          )}
                        >
                          {block.isDraft && <DraftTag />}
                          {block.title}
                        </span>
                      </span>
                    </button>
                  );
                  if (!block.isDraft) return chip;
                  // The ✓ can't nest inside the chip's <button>, so the
                  // two share a positioned wrapper.
                  return (
                    <div
                      key={block.id}
                      className={cn("absolute z-10", isSelected && "z-40")}
                      style={{ top, height, ...box }}
                    >
                      {chip}
                      {!isSelected && !carriedAway && (
                        <DraftConfirmButton
                          blockId={block.id}
                          touch
                          className="-right-0.5 -top-1"
                        />
                      )}
                    </div>
                  );
                })}

                {withCarried(dayEvents, nextCarriedEvent, columnIndex).map((event) => {
                  // Carried here from another period: mounted, not drawn.
                  const carriedAway = !dayEvents.some((e) => e.id === event.id);
                  const lane = lanes.get(`event:${event.id}`);
                  const isSelected =
                    selection.selectedId === eventSelectionId(event.id);
                  if (!lane && !isSelected && !carriedAway) return null;
                  const { top, height } = chipStyle(
                    day,
                    new Date(event.startTime),
                    new Date(event.endTime),
                    hourHeight
                  );
                  const canEdit = eventTools(event).edit;
                  return (
                    <button
                      key={event.id}
                      {...(isSelected ? { [KEEP_SELECTION_ATTR]: "" } : {})}
                      // Long press selects; an editable event then drags
                      // like a block, across days too.
                      onTouchStart={(e) =>
                        touchDrag.handleTouchStart(
                          event.id,
                          day,
                          new Date(event.startTime),
                          new Date(event.endTime),
                          e,
                          canEdit
                            ? { crossDay: true, immediate: isSelected }
                            : { pressOnly: true }
                        )
                      }
                      onTouchMove={touchDrag.handleTouchMove}
                      onTouchEnd={touchDrag.handleTouchEnd}
                      onTouchCancel={touchDrag.handleTouchEnd}
                      onClick={() => {
                        if (touchDrag.shouldSuppressClick()) return;
                        if (selection.tapSwallowed()) return;
                        const open = selection.dispatch({
                          type: "tap-block",
                          blockId: eventSelectionId(event.id),
                        });
                        if (open) onEventClick(event);
                      }}
                      // The calendar's color, as in the day view; an
                      // unanswered invitation is drawn hollow.
                      style={{
                        top,
                        height,
                        ...laneBox(lane ?? FULL_LANE),
                        ...eventChipSurface(event),
                      }}
                      className={cn(
                        "absolute z-9 flex items-start overflow-hidden rounded border-l-2 px-1 py-0.5 text-left text-[11px] leading-tight text-foreground transition-all active:brightness-95",
                        declinedEventClass(event),
                        isSelected && SELECTED_BLOCK_CLASS,
                        drag?.eventId === event.id && "opacity-40",
                        carriedAway && "invisible pointer-events-none"
                      )}
                    >
                      <span className="line-clamp-2">{event.title}</span>
                    </button>
                  );
                })}

                {daySessions.map((session) => {
                  const lane = lanes.get(`session:${session.id}`);
                  if (!lane) return null;
                  return (
                    <WorkSessionBlock
                      key={session.id}
                      session={session}
                      displayDate={day}
                      blocks={blocks}
                      layout={lane}
                    />
                  );
                })}

                {/* What the column had no lane for; the day view shows all. */}
                {overflows.map((overflow) => {
                  const { top } = chipStyle(
                    day,
                    overflow.start,
                    overflow.start,
                    hourHeight
                  );
                  return (
                    <button
                      key={overflow.hiddenIds[0]}
                      type="button"
                      onClick={() => onSelectDate(day)}
                      aria-label={`겹친 항목 ${overflow.hiddenIds.length}개 더 보기`}
                      className="absolute right-0.5 z-20 rounded-full bg-foreground/80 px-1 text-[9px] font-semibold leading-4 text-background tabular-nums active:bg-foreground"
                      style={{ top: top + 1 }}
                    >
                      +{overflow.hiddenIds.length}
                    </button>
                  );
                })}

                {/* The selected block's handles, following it while it drags. */}
                {handleTarget && withHandles && (() => {
                  const { dragId } = handleTarget;
                  const ds = drag?.eventId === dragId ? drag : null;
                  const shownDay = ds ? ds.dayDate : handleTarget.startTime;
                  if (!isSameDay(shownDay, day)) return null;
                  const { top, height } = chipStyle(
                    day,
                    ds?.previewStart ?? handleTarget.startTime,
                    ds?.previewEnd ?? handleTarget.endTime,
                    hourHeight
                  );
                  const box = laneBox(
                    (!ds && lanes.get(handleTarget.layoutKey)) || FULL_LANE
                  );
                  return (
                    <BlockHandles
                      top={top}
                      height={height}
                      left={box.left}
                      width={box.width}
                      onHandleTouchStart={(edge, e) =>
                        touchDrag.handleTouchStart(
                          dragId,
                          startOfDay(handleTarget.startTime),
                          handleTarget.startTime,
                          handleTarget.endTime,
                          e,
                          {
                            immediate: true,
                            mode: edge === "start" ? "resize-start" : "resize-end",
                          }
                        )
                      }
                    />
                  );
                })()}

                {/* Where the dragged block lands, with its new time. */}
                {drag && dragTitle && isSameDay(drag.dayDate, day) && (() => {
                  const { top, height } = chipStyle(
                    day,
                    drag.previewStart,
                    drag.previewEnd,
                    hourHeight
                  );
                  return (
                    <div
                      className="pointer-events-none absolute inset-x-0.5 z-30 overflow-hidden rounded border-2 border-dashed border-primary bg-primary/20 px-0.5 text-[10px] leading-tight text-foreground"
                      style={{ top, height: Math.max(height, 28) }}
                    >
                      <span className="block font-semibold tabular-nums text-primary">
                        {format(drag.previewStart, timePattern())}
                      </span>
                      <span className="line-clamp-1">{dragTitle}</span>
                    </div>
                  );
                })()}

                {nowTop !== null && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                    style={{ top: nowTop }}
                  >
                    <div className="-ml-1 h-1.5 w-1.5 rounded-full bg-red-500" />
                    <div className="h-px flex-1 bg-red-500" />
                  </div>
                )}
              </div>
            );
          })}

          {/* The dragged block's time, centered over its column. */}
          {drag && dragTitle && (() => {
            const index = days.findIndex((d) => isSameDay(d, drag.dayDate));
            if (index < 0) return null;
            const { top, height } = chipStyle(
              drag.dayDate,
              drag.previewStart,
              drag.previewEnd,
              hourHeight
            );
            // Kept off the screen edges: the label is wider than a column.
            const center = `clamp(76px, calc(40px + (100% - 40px) * ${(index + 0.5) / days.length}), calc(100% - 76px))`;
            return (
              <DragTimeLabel
                label={`${format(drag.previewStart, timePattern())} – ${format(drag.previewEnd, timePattern())}`}
                className="-translate-x-1/2"
                style={{ left: center }}
                top={
                  drag.mode === "resize-end"
                    ? top + height + 6
                    : top - DRAG_LABEL_OFFSET
                }
              />
            );
          })()}

          {/* The selected event's action bar, hidden while it drags. */}
          {selectedEvent && selectedEventTools && !isDragging && (() => {
            const day = startOfDay(new Date(selectedEvent.startTime));
            if (!days.some((d) => isSameDay(d, day))) return null;
            const { top, height } = chipStyle(
              day,
              new Date(selectedEvent.startTime),
              new Date(selectedEvent.endTime),
              hourHeight
            );
            const viewport = scrollRef.current?.querySelector<HTMLElement>(
              "[data-radix-scroll-area-viewport]"
            );
            const bar = actionBarPlacement({
              blockTop: top,
              blockBottom: top + height,
              scrollTop: viewport?.scrollTop ?? 0,
              viewportHeight: viewport?.clientHeight ?? 0,
            });
            const done = () => selection.dispatch({ type: "action-done" });
            const onDay = <T extends { startTime: Date | string }>(items: T[]) =>
              items.filter((item) => isSameDay(new Date(item.startTime), day));
            return (
              <BlockActionBar
                key={selectedEvent.id}
                block={{ title: selectedEvent.title }}
                top={bar.top}
                onDuplicate={
                  selectedEventTools.duplicate
                    ? () => {
                        eventActions.duplicate(selectedEvent, [
                          ...onDay(events).filter(
                            (e) => !e.isAllDay && e.id !== selectedEvent.id
                          ),
                          ...onDay(blocks),
                        ]);
                        done();
                      }
                    : undefined
                }
                onDelete={
                  selectedEventTools.remove
                    ? () => {
                        eventActions.remove(selectedEvent);
                        done();
                      }
                    : undefined
                }
                onDetail={() => {
                  done();
                  onEventClick(selectedEvent);
                }}
                // Keeps the selection: the day view opens with it.
                onResizeInDayView={
                  withHandles || !selectedEventTools.edit
                    ? undefined
                    : () => onOpenDay(day)
                }
              />
            );
          })()}

          {/* The selected block's action bar, hidden while it drags. */}
          {selectedBlock && !isDragging && (() => {
            const day = startOfDay(new Date(selectedBlock.startTime));
            if (!days.some((d) => isSameDay(d, day))) return null;
            const { top, height } = chipStyle(
              day,
              new Date(selectedBlock.startTime),
              new Date(selectedBlock.endTime),
              hourHeight
            );
            const viewport = scrollRef.current?.querySelector<HTMLElement>(
              "[data-radix-scroll-area-viewport]"
            );
            const bar = actionBarPlacement({
              blockTop: top,
              blockBottom: top + height,
              scrollTop: viewport?.scrollTop ?? 0,
              viewportHeight: viewport?.clientHeight ?? 0,
            });
            const done = () => selection.dispatch({ type: "action-done" });
            return (
              <BlockActionBar
                key={selectedBlock.id}
                block={selectedBlock}
                top={bar.top}
                onConfirm={() => {
                  blockActions.confirm(selectedBlock);
                  done();
                }}
                onDuplicate={() => {
                  blockActions.duplicate(
                    selectedBlock,
                    blocks.filter((b) => isSameDay(new Date(b.startTime), day))
                  );
                  done();
                }}
                onDelete={() => {
                  blockActions.remove(selectedBlock);
                  done();
                }}
                onDetail={() => {
                  done();
                  onBlockClick(selectedBlock);
                }}
                // Keeps the selection: the day view opens with it.
                onResizeInDayView={withHandles ? undefined : () => onOpenDay(day)}
              />
            );
          })()}
        </div>
      </ScrollArea>
    </div>
  );
}
