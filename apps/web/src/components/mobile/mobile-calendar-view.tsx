import * as React from "react";
import { CalendarSyncStatus } from "@/components/calendar/calendar-sync-status";
import {
  format,
  isSameDay,
  setHours,
  setMinutes,
  addMinutes,
  startOfDay,
  endOfDay,
  addDays,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { useTimeBlocksForDateRange } from "@/hooks/useTimeBlocks";
import { dayKey } from "@/lib/mobile-drag";
import { drawerSections } from "@/lib/drawer-tasks";
import { nextCarried, withCarried, type Carried } from "@/lib/carry-drag";
import { EMPTY_SLOT_ATTR, useMobileCreateDrag } from "./use-mobile-create-drag";
import { CreateDraftPreview } from "./create-draft-preview";
import { MobileCreateSheet } from "./mobile-create-sheet";
import {
  Menu,
  Plus,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
} from "lucide-react";
import type {
  Task,
  TimeBlock as TimeBlockType,
  CalendarEvent,
} from "@open-sunsama/types";
import { cn } from "@/lib/utils";
import {
  useCascadeResizeTimeBlock,
  useCreateTimeBlock,
  useMoveTask,
  useTasks,
  useTimeBlocksForDate,
} from "@/hooks";
import { TaskDragLayer, useMobileTaskDrag } from "./use-mobile-task-drag";
import {
  useCalendars,
  useCalendarAccounts,
} from "@/hooks/useCalendars";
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
  useBlockSelection,
  useEventActions,
} from "./mobile-block-edit";
import { actionBarPlacement } from "@/lib/block-edit";
import {
  eventEditTools,
  eventSelectionId,
  selectedEventId,
} from "@/lib/event-edit";
import {
  getMonthDays,
  getMonthEventRange,
  readMobileCalendarMode,
  shiftMobileCalendarDate,
  type MobileCalendarMode,
} from "@/lib/mobile-calendar-month";
import type { SwipeDirection } from "@/lib/swipe-nav";
import { navDirection } from "@/lib/swipe-pager";
import { useSwipePager } from "./use-swipe-pager";
import { isCalendarReadOnlyForUi } from "@/lib/calendar-providers";
import { eventSurface } from "@/lib/event-response";
import {
  TIMELINE_START_HOUR,
  TIMELINE_END_HOUR,
  calculateYFromTime,
} from "@/hooks/useCalendarDnd";
import {
  CalendarZoomKindContext,
  getHourHeight,
  useHourHeight,
  useCalendarPinchZoom,
  shouldShowHourLabel,
} from "@/hooks/calendar-zoom";
import {
  ScrollArea,
  Sheet,
  SheetContent,
  SheetTrigger,
  Button,
} from "@/components/ui";
import { TimeBlock } from "@/components/calendar/time-block";
import { ExternalEvent } from "@/components/calendar/external-event";
import {
  WorkSessionBlock,
  sessionsOnDay,
  sessionLayoutItem,
} from "@/components/calendar/work-session-block";
import { useWorkSessions } from "@/hooks/useWorkSessions";
import { CalendarEventDetailSheet } from "@/components/calendar/calendar-event-detail-sheet";
import {
  layoutOverlappingItems,
  type LayoutResult,
} from "@/components/calendar/event-layout";
import { MobileMultiDayView } from "./mobile-multi-day-view";
import { MobileMonthView } from "./mobile-month-view";
import { UnscheduledTasksDrawer } from "./mobile-unscheduled-drawer";
import { formatHourLabel, timePattern } from "@/lib/time-format";
import { useVisibleCalendarEvents } from "@/hooks/useVisibleCalendarEvents";
import { eventColor } from "@/lib/block-color";

const DEFAULT_LAYOUT: LayoutResult = { lane: 0, columnCount: 1 };
// Imported from the central source so adding a new provider is a
// one-line change in one place.

interface MobileCalendarViewProps {
  /** Initial date to display */
  initialDate?: Date;
  /** Callback when a task is clicked */
  onTaskClick?: (task: Task) => void;
  /** Callback when a time block is clicked */
  onBlockClick?: (block: TimeBlockType) => void;
  /** Callback to view task details */
  onViewTask?: (taskId: string) => void;
  /** Custom className */
  className?: string;
}

const VIEW_MODE_KEY = "open-sunsama-mobile-calendar-days";
const VIEW_MODE_OPTIONS: { value: MobileCalendarMode; label: string }[] = [
  { value: 1, label: "하루" },
  { value: 3, label: "3일" },
  { value: 7, label: "주" },
  { value: "month", label: "월" },
];

function generateHours(): number[] {
  return Array.from(
    { length: TIMELINE_END_HOUR - TIMELINE_START_HOUR + 1 },
    (_, i) => i + TIMELINE_START_HOUR
  );
}

/**
 * MobileCalendarView — mobile day timeline with nav + external events.
 *
 * Brought up to feature parity with the board sidebar's calendar panel:
 * shows time blocks AND external Google/Outlook events on the same
 * timeline, with prev/next/today navigation, an "all-day" banner above
 * the timeline, and click-to-edit via the same detail sheet the
 * desktop uses (Radix Sheet renders fine on phones). Long-press drags
 * events and blocks (`useMobileTouchDrag`); sideways swipes slide to the
 * next or previous period (`useSwipePager`).
 */
export function MobileCalendarView({
  initialDate = new Date(),
  onTaskClick,
  onBlockClick,
  onViewTask,
  className,
}: MobileCalendarViewProps) {
  const [selectedDate, setSelectedDate] = React.useState<Date>(() =>
    startOfDay(initialDate)
  );
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  // While a task is dragged out of it, the drawer slides aside but stays
  // mounted, so the touch keeps reaching us (see useMobileTaskDrag).
  const [drawerAside, setDrawerAside] = React.useState(false);
  const createTimeBlock = useCreateTimeBlock();
  const moveTask = useMoveTask();
  const taskDrag = useMobileTaskDrag({
    onLift: () => setDrawerAside(true),
    onCancel: () => setDrawerAside(false),
    onDrop: (task, startTime, endTime) => {
      setDrawerAside(false);
      // Offline, both writes wait in the offline queue (lib/offline-queue).
      setDrawerOpen(false);
      // As on desktop: a task lives on the day it's blocked, and a block
      // the user places by hand is a confirmed one.
      const dropDate = format(startTime, "yyyy-MM-dd");
      if (task.scheduledDate !== dropDate) {
        moveTask.mutate({ id: task.id, targetDate: dropDate });
      }
      createTimeBlock.mutate({ taskId: task.id, title: task.title, startTime, endTime });
    },
  });
  const [mode, setMode] = React.useState<MobileCalendarMode>(() => {
    if (typeof window === "undefined") return 1;
    return readMobileCalendarMode(localStorage.getItem(VIEW_MODE_KEY));
  });

  const changeMode = React.useCallback((next: MobileCalendarMode) => {
    setMode(next);
    localStorage.setItem(VIEW_MODE_KEY, String(next));
  }, []);
  const isMonth = mode === "month";
  const scrollAreaRef = React.useRef<HTMLDivElement>(null);
  const hourHeight = useHourHeight("mobile");
  // A second finger while a block or a new block is being dragged pages
  // the calendar (or does nothing); it never zooms.
  const pinchSuspendedRef = React.useRef(false);
  useCalendarPinchZoom(scrollAreaRef, "mobile", 0, () => pinchSuspendedRef.current, mode === 1);
  const timelineRef = React.useRef<HTMLDivElement>(null);

  // Tick every minute so the now-line moves and the day-flip happens
  // automatically at midnight while the page is open.
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Auto-advance the displayed day when the wall-clock crosses
  // midnight and the user was looking at "today" before the flip.
  // Without this, the now-line vanishes at 00:00 but the timeline
  // keeps showing yesterday's events until the user manually taps
  // "Today" / "Next". The ref tracks the "today" we last saw — when
  // the tick produces a new "today" AND the user was previously on
  // the old "today", we slide forward; if they navigated elsewhere,
  // they stay put.
  const lastTodayRef = React.useRef(startOfDay(now));
  React.useEffect(() => {
    const todayStart = startOfDay(now);
    if (todayStart.getTime() === lastTodayRef.current.getTime()) return;
    const wasOnOldToday = isSameDay(selectedDate, lastTodayRef.current);
    lastTodayRef.current = todayStart;
    if (wasOnOldToday) {
      setSelectedDate(todayStart);
    }
  }, [now, selectedDate]);

  // The days on screen. A week view snaps to the Monday of the selected
  // week; 3-day rolls forward from the selected day, like Google Calendar.
  const visibleDays = React.useMemo(() => {
    if (mode === "month") return getMonthDays(selectedDate);
    if (mode === 1) return [selectedDate];
    const first =
      mode === 7
        ? startOfWeek(selectedDate, { weekStartsOn: 1 })
        : selectedDate;
    return Array.from({ length: mode }, (_, i) => addDays(first, i));
  }, [mode, selectedDate]);
  const firstVisibleDay = visibleDays[0]!;
  const lastVisibleDay = visibleDays[visibleDays.length - 1]!;

  // Format date for API calls
  const dateString = format(selectedDate, "yyyy-MM-dd");
  const dayStart = React.useMemo(
    () => startOfDay(selectedDate),
    [selectedDate]
  );
  const dayEnd = React.useMemo(() => endOfDay(selectedDate), [selectedDate]);
  const fromDate = dayStart.toISOString();
  const toDate = dayEnd.toISOString();

  // The drawer lists every day on screen plus the undated tasks
  // (lib/drawer-tasks). It used to fetch `selectedDate` only, which in the
  // 3-day / week views is just one of the days shown.
  const { data: visibleTasks = [], isLoading: isLoadingTasks } = useTasks(
    mode === 1
      ? { scheduledDate: dateString, limit: 200 }
      : {
          scheduledDateFrom: dayKey(firstVisibleDay),
          scheduledDateTo: dayKey(lastVisibleDay),
          limit: 500,
        }
  );
  const { data: undatedTasks = [], isLoading: isLoadingUndated } = useTasks({
    backlog: true,
    limit: 500,
  });
  const { data: visibleBlocks = [], isLoading: isLoadingVisibleBlocks } = useTimeBlocksForDateRange(
    startOfDay(firstVisibleDay),
    endOfDay(lastVisibleDay)
  );

  // Fetch time blocks for selected date
  const { data: timeBlocks = [], isLoading: isLoadingBlocks } =
    useTimeBlocksForDate(dateString);

  // External calendar events
  // Without the events a block mirrors (see useVisibleCalendarEvents).
  const [eventFrom, eventTo] = isMonth
    ? getMonthEventRange(firstVisibleDay, lastVisibleDay)
    : [fromDate, toDate];
  const { data: calendarEvents, isLoading: isLoadingEvents } = useVisibleCalendarEvents(
    eventFrom,
    eventTo,
    isMonth ? visibleBlocks : timeBlocks
  );
  const { data: workSessions = [] } = useWorkSessions(fromDate, toDate);

  // Per-calendar editability + provider maps for the detail sheet
  // (read-only gate + recurring-event disclosure copy).
  const { data: calendarsList = [] } = useCalendars();
  const { data: calendarAccounts = [] } = useCalendarAccounts();
  const accountProviderById = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const a of calendarAccounts) m.set(a.id, a.provider);
    return m;
  }, [calendarAccounts]);
  const calendarReadOnlyById = React.useMemo(() => {
    const m = new Map<string, boolean>();
    for (const c of calendarsList) {
      const provider = accountProviderById.get(c.accountId);
      m.set(c.id, isCalendarReadOnlyForUi(provider, c.isReadOnly));
    }
    return m;
  }, [calendarsList, accountProviderById]);
  const calendarProviderById = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const c of calendarsList) {
      const provider = accountProviderById.get(c.accountId);
      if (provider) m.set(c.id, provider);
    }
    return m;
  }, [calendarsList, accountProviderById]);

  // What the action bar may do to an event, from its calendar's rights.
  const eventTools = React.useCallback(
    (event: CalendarEvent) =>
      eventEditTools({
        readOnly: calendarReadOnlyById.get(event.calendarId) ?? true,
        provider: calendarProviderById.get(event.calendarId),
        event,
      }),
    [calendarReadOnlyById, calendarProviderById]
  );

  // Long-press-to-drag for external events and time blocks (drafts
  // included). Events use the desktop's write-back path —
  // useUpdateCalendarEvent handles optimistic update + rollback +
  // cross-range invalidation; blocks save like a desktop block move.
  const eventActions = useEventActions(fromDate, toDate);
  const commitBlockMove = useMobileBlockMove();
  // A handle's new start or end saves like a desktop resize: the server
  // pushes later confirmed blocks down, never drafts.
  const cascadeResize = useCascadeResizeTimeBlock();
  // Long-pressed block: lifted, with an action bar. Shared with the 3-day /
  // week view so a block stays selected across the switch to this view.
  const selection = useBlockSelection();
  const blockActions = useBlockActions();
  // The block a finger is dragging, kept while a second finger pages to
  // another period where it isn't in the loaded list (see the pager).
  const carriedBlockRef = React.useRef<TimeBlockType | null>(null);
  const touchDrag = useMobileTouchDrag({
    // A long press selects a block or an event alike: lifted, with its
    // handles (where its calendar can be written) and action bar.
    onLongPress: (eventId) => {
      selection.dispatch({
        type: "long-press",
        blockId: eventId.startsWith(BLOCK_DRAG_PREFIX)
          ? eventId.slice(BLOCK_DRAG_PREFIX.length)
          : eventSelectionId(eventId),
      });
    },
    onCommit: (eventId, startTime, endTime, mode) => {
      if (eventId.startsWith(BLOCK_DRAG_PREFIX)) {
        const blockId = eventId.slice(BLOCK_DRAG_PREFIX.length);
        const block =
          timeBlocks.find((b) => b.id === blockId) ??
          (carriedBlockRef.current?.id === blockId ? carriedBlockRef.current : undefined);
        if (!block) return;
        if (mode === "move") commitBlockMove(block, startTime, endTime);
        else cascadeResize.mutate({ id: block.id, startTime, endTime });
        return;
      }
      eventActions.retime(eventId, startTime, endTime);
    },
  });
  const dragBlockId = touchDrag.dragState?.eventId.startsWith(BLOCK_DRAG_PREFIX)
    ? touchDrag.dragState.eventId.slice(BLOCK_DRAG_PREFIX.length)
    : null;

  // Long-press empty timeline and drag: a new block, then the create sheet.
  const [createSheet, setCreateSheet] = React.useState(() => ({
    open: false,
    start: new Date(),
    end: new Date(),
  }));
  const createDrag = useMobileCreateDrag({
    onCreate: (start, end) => setCreateSheet({ open: true, start, end }),
  });

  // Bucket events into timed (drawn on timeline) and all-day (banner).
  const { timedEvents, allDayEvents } = React.useMemo(() => {
    const targetCalendarDate = `${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, "0")}-${String(selectedDate.getDate()).padStart(2, "0")}`;
    const timed: CalendarEvent[] = [];
    const allDay: CalendarEvent[] = [];
    for (const event of calendarEvents) {
      const start = new Date(event.startTime);
      const end = new Date(event.endTime);
      if (event.isAllDay) {
        const startDateStr = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, "0")}-${String(start.getUTCDate()).padStart(2, "0")}`;
        const endDateStr = `${end.getUTCFullYear()}-${String(end.getUTCMonth() + 1).padStart(2, "0")}-${String(end.getUTCDate()).padStart(2, "0")}`;
        if (
          targetCalendarDate >= startDateStr &&
          targetCalendarDate < endDateStr
        ) {
          allDay.push(event);
        }
      } else if (start < dayEnd && end > dayStart) {
        timed.push(event);
      }
    }
    return { timedEvents: timed, allDayEvents: allDay };
  }, [calendarEvents, selectedDate, dayStart, dayEnd]);

  // Filter blocks for this day
  const dayBlocks = React.useMemo(() => {
    return timeBlocks.filter((block) =>
      isSameDay(new Date(block.startTime), selectedDate)
    );
  }, [timeBlocks, selectedDate]);

  // Remember the dragged block while it's in the list; once a second
  // finger pages away from its day it isn't, and it must stay rendered
  // (hidden): iOS sends a touch's events to the element it began on, and a
  // removed element's events never reach the drag's document listeners.
  const liveDragBlock = dragBlockId
    ? timeBlocks.find((b) => b.id === dragBlockId)
    : undefined;
  const [carriedBlock, setCarriedBlock] = React.useState<TimeBlockType | null>(null);
  if (!dragBlockId && carriedBlock) setCarriedBlock(null);
  if (liveDragBlock && liveDragBlock !== carriedBlock) setCarriedBlock(liveDragBlock);
  carriedBlockRef.current = dragBlockId ? carriedBlock : null;
  const renderedBlocks = React.useMemo(
    () =>
      carriedBlock && dragBlockId && !dayBlocks.some((b) => b.id === carriedBlock.id)
        ? [...dayBlocks, carriedBlock]
        : dayBlocks,
    [dayBlocks, carriedBlock, dragBlockId]
  );

  // The same for a calendar event carried to another day.
  const dragEventId =
    touchDrag.dragState && !touchDrag.dragState.eventId.startsWith(BLOCK_DRAG_PREFIX)
      ? touchDrag.dragState.eventId
      : null;
  const liveDragEvent = dragEventId
    ? timedEvents.find((e) => e.id === dragEventId)
    : undefined;
  const [carriedEvent, setCarriedEvent] = React.useState<Carried<CalendarEvent> | null>(null);
  const nextCarriedEvent = nextCarried(carriedEvent, dragEventId, liveDragEvent, 0);
  if (nextCarriedEvent !== carriedEvent) setCarriedEvent(nextCarriedEvent);
  const renderedEvents = React.useMemo(
    () => withCarried(timedEvents, nextCarriedEvent, 0),
    [timedEvents, nextCarriedEvent]
  );
  /** Blocks, and events their calendar lets you move, ride a page change. */
  const isCarryable = (dragId: string) => {
    if (dragId.startsWith(BLOCK_DRAG_PREFIX)) return true;
    const event = renderedEvents.find((e) => e.id === dragId);
    return !!event && eventTools(event).edit;
  };

  const selectedBlock = selection.selectedId
    ? renderedBlocks.find((b) => b.id === selection.selectedId)
    : undefined;
  const selectedEvent = React.useMemo(() => {
    const id = selectedEventId(selection.selectedId);
    return id ? timedEvents.find((e) => e.id === id) : undefined;
  }, [selection.selectedId, timedEvents]);
  const selectedEventTools = selectedEvent ? eventTools(selectedEvent) : null;
  // What the handles resize: the selected block, or an event they can save.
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

  const daySessions = React.useMemo(
    () => sessionsOnDay(workSessions, selectedDate),
    [workSessions, selectedDate]
  );

  // Side-by-side overlap layout shared with the desktop views.
  const itemLayouts = React.useMemo(() => {
    const items = [
      ...timedEvents.map((e) => {
        const s = new Date(e.startTime);
        const en = new Date(e.endTime);
        return {
          id: `event:${e.id}`,
          start: s < dayStart ? dayStart : s,
          end: en > dayEnd ? dayEnd : en,
        };
      }),
      ...dayBlocks.map((b) => {
        const s = new Date(b.startTime);
        const en = new Date(b.endTime);
        return {
          id: `block:${b.id}`,
          start: s < dayStart ? dayStart : s,
          end: en > dayEnd ? dayEnd : en,
        };
      }),
      ...daySessions.map((session) => sessionLayoutItem(session, selectedDate)),
    ];
    return layoutOverlappingItems(items);
  }, [timedEvents, dayBlocks, daySessions, selectedDate, dayStart, dayEnd]);

  // Open tasks without a time block: per day on screen, then undated.
  const drawerTaskSections = React.useMemo(() => {
    const blockedTaskIds = new Set<string>();
    for (const b of [...timeBlocks, ...visibleBlocks]) {
      if (b.taskId) blockedTaskIds.add(b.taskId);
    }
    return drawerSections({
      days: visibleDays.map(dayKey),
      datedTasks: visibleTasks,
      undatedTasks,
      blockedTaskIds,
    });
  }, [visibleDays, visibleTasks, undatedTasks, timeBlocks, visibleBlocks]);

  const hours = React.useMemo(() => generateHours(), []);
  const isToday = isSameDay(selectedDate, now);

  // Now indicator position
  const currentTimePosition = React.useMemo(() => {
    if (!isToday) return null;
    return calculateYFromTime(now, hourHeight);
  }, [isToday, now, hourHeight]);

  // Auto-scroll to current time on mount AND on date change. Not while a
  // block is carried to this day by a two-finger page: the view stays put
  // under the finger.
  const dayDraggingRef = React.useRef(false);
  dayDraggingRef.current = touchDrag.dragState !== null;
  pinchSuspendedRef.current = dayDraggingRef.current || createDrag.draft?.dragging === true;
  React.useEffect(() => {
    if (!scrollAreaRef.current || dayDraggingRef.current) return;
    const targetHour = isToday ? Math.max(0, now.getHours() - 1) : 8;
    const scrollPosition = targetHour * getHourHeight("mobile");
    const viewport = scrollAreaRef.current.querySelector(
      "[data-radix-scroll-area-viewport]"
    );
    if (viewport) viewport.scrollTop = scrollPosition;
  }, [dateString, mode]);

  const isLoading = isLoadingBlocks;
  const isDrawerLoading = isLoadingTasks || isLoadingUndated;

  // External-event detail sheet — same component the desktop uses, so
  // mobile users get full edit/delete with a Radix Sheet that's already
  // mobile-friendly (slides up from the bottom in narrow viewports).
  const [selectedExternalEvent, setSelectedExternalEvent] =
    React.useState<CalendarEvent | null>(null);
  const [externalEventSheetOpen, setExternalEventSheetOpen] =
    React.useState(false);
  const handleExternalEventClick = React.useCallback((event: CalendarEvent) => {
    setSelectedExternalEvent(event);
    setExternalEventSheetOpen(true);
  }, []);
  const handleExternalEventSheetOpenChange = React.useCallback(
    (next: boolean) => {
      setExternalEventSheetOpen(next);
      if (!next) {
        setTimeout(() => setSelectedExternalEvent(null), 200);
      }
    },
    []
  );

  // Sideways swipes and the ‹ › / 오늘 buttons slide the timeline: the
  // current period leaves the way the finger went and the next one comes
  // in from the other side. Swipes stand down while an event or block is
  // being dragged, here or in the 3-day / week view.
  // While one finger holds a block, a second finger's swipe still pages,
  // and the block follows its own finger into the new period.
  const multiDayDraggingRef = React.useRef(false);
  const handleMultiDayDragging = React.useCallback((dragging: boolean) => {
    multiDayDraggingRef.current = dragging;
  }, []);
  const multiDayCarryRef = React.useRef<() => number | null>(() => null);
  const shiftPeriod = (direction: SwipeDirection) =>
    setSelectedDate((date) => shiftMobileCalendarDate(date, mode, direction));
  const pager = useSwipePager({
    onSwipe: shiftPeriod,
    isBlocked: () =>
      dayDraggingRef.current ||
      multiDayDraggingRef.current ||
      createDrag.isDragging(),
    carryTouchId: () => {
      if (isMonth) return null;
      return mode === 1
        ? touchDrag.carryTouchId(isCarryable)
        : multiDayCarryRef.current();
    },
  });
  // A page change under a carried block: re-place it on the new day.
  const { reposition } = touchDrag;
  React.useEffect(() => {
    if (dayDraggingRef.current) reposition();
  }, [dateString, reposition]);

  const goToToday = () => {
    const today = startOfDay(new Date());
    const direction = isMonth
      ? navDirection(startOfMonth(selectedDate), startOfMonth(today))
      : navDirection(selectedDate, today);
    void pager.slide(direction, () => setSelectedDate(today));
  };
  const openDay = (day: Date) => {
    setSelectedDate(startOfDay(day));
    changeMode(1);
  };

  return (
    // Definite height (viewport minus the bottom tab bar) so the timeline
    // ScrollArea scrolls internally and the header + all-day bar stay fixed.
    // `h-full` doesn't work here: the app shell is `min-h-screen` (no definite
    // height), so a percentage height can't resolve and the whole view would
    // page-scroll, carrying the header off-screen.
    <CalendarZoomKindContext.Provider value="mobile">
    <div
      className={cn(
        "flex h-full flex-col overflow-hidden bg-background",
        className
      )}
      ref={pager.surfaceRef}
    >
      {/* Header */}
      <header className="flex shrink-0 flex-col gap-2 border-b bg-background px-3 pb-2 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)]">
        <div className="flex items-center gap-2">
          <Sheet
            open={drawerOpen}
            onOpenChange={(open) => {
              // Never reopen slid aside: a drag that lost its end would
              // otherwise leave the drawer off screen (empty-looking).
              if (open) setDrawerAside(false);
              setDrawerOpen(open);
            }}
          >
            <SheetTrigger asChild>
              <button
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  "hover:bg-accent active:bg-accent/80 transition-colors"
                )}
                aria-label="미배정 할 일 열기"
              >
                <Menu className="h-5 w-5" />
              </button>
            </SheetTrigger>
            <SheetContent
              side="left"
              hideClose
              className={cn(
                "w-[70vw] min-w-[260px] max-w-sm p-0 flex flex-col transition-transform duration-200",
                drawerAside && "-translate-x-full"
              )}
              overlayClassName={cn(
                "transition-opacity duration-200",
                drawerAside && "opacity-0"
              )}
            >
              <UnscheduledTasksDrawer
                sections={drawerTaskSections}
                isLoading={isDrawerLoading}
                taskDrag={taskDrag}
                onTaskClick={(task) => {
                  onTaskClick?.(task);
                  setDrawerOpen(false);
                }}
              />
            </SheetContent>
          </Sheet>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-semibold leading-tight" aria-live={isMonth ? "polite" : undefined}>
              {isMonth ? format(selectedDate, "yyyy년 M월") : mode === 1
                ? format(selectedDate, "EEEE")
                : `${format(firstVisibleDay, "M월 d일")} – ${format(lastVisibleDay, "M월 d일")}`}
            </h1>
            {!isMonth && (
              <p className="text-xs leading-tight text-muted-foreground">
                {mode === 1 ? format(selectedDate, "yyyy년 M월 d일") : format(firstVisibleDay, "yyyy")}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void pager.slide(-1, () => shiftPeriod(-1))}
              aria-label="이전"
              className="h-9 w-9"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant={(isMonth ? isSameMonth(selectedDate, now) : isToday) ? "default" : "outline"}
              onClick={goToToday}
              className="h-9 px-3 text-xs"
            >
오늘
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void pager.slide(1, () => shiftPeriod(1))}
              aria-label={"다음"}
              className="h-9 w-9"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center rounded-lg bg-muted/60 p-0.5">
          {VIEW_MODE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => changeMode(option.value)}
              aria-pressed={mode === option.value}
              className={cn(
                "h-7 flex-1 rounded-md text-xs font-medium transition-colors",
                mode === option.value
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
        <CalendarSyncStatus className="-mr-1.5 shrink-0" />
        </div>
      </header>

      {/* The page the swipe pager slides sideways. */}
      <div ref={pager.pageRef} className="flex min-h-0 flex-1 flex-col">
      {isMonth && (
        <MobileMonthView
          month={selectedDate}
          days={visibleDays}
          events={calendarEvents}
          blocks={visibleBlocks}
          isLoading={isLoadingEvents || isLoadingVisibleBlocks}
          onOpenDay={openDay}
          onEventClick={handleExternalEventClick}
          onBlockClick={onBlockClick}
        />
      )}
      {/* 3-day / week: compact multi-column overview with long-press block
          drag across days. Tapping a day header drops back into this same
          view at 1 day, where tapping an empty slot creates a block. */}
      {(mode === 3 || mode === 7) && (
        <MobileMultiDayView
          days={visibleDays}
          onSelectDate={openDay}
          onEventClick={handleExternalEventClick}
          eventTools={eventTools}
          onBlockClick={(block) => {
            onBlockClick?.(block);
          }}
          onDraggingChange={handleMultiDayDragging}
          carryTouchIdRef={multiDayCarryRef}
          createDrag={createDrag}
          selection={selection}
          onOpenDay={openDay}
        />
      )}

      {mode === 1 && (
        <>
          {/* All-day banner — shown only when there's at least one all-day
          event for this day. Compact chips matching the desktop. */}
          {allDayEvents.length > 0 && (
            <div className="shrink-0 border-b bg-muted/30 px-2 py-1 space-y-0.5">
              {allDayEvents.map((event) => {
                const color = eventColor(event);
                return (
                  <button
                    key={event.id}
                    type="button"
                    data-all-day-event
                    onClick={() => handleExternalEventClick(event)}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs hover:brightness-90 cursor-pointer"
                    style={{
                      ...eventSurface(event, color, hexToRgba(color, 0.15)),
                      borderLeft: `3px solid ${hexToRgba(color, 0.6)}`,
                    }}
                    title={event.title}
                  >
                    <CalendarIcon
                      className="h-3 w-3 shrink-0"
                      style={{ color }}
                    />
                    <span className="truncate text-left">{event.title}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Timeline */}
          <ScrollArea className={TIMELINE_SCROLL_CLASS} ref={scrollAreaRef}>
            <div
              className="flex"
              style={{ minHeight: hours.length * hourHeight }}
            >
              {/* Time Labels Column — 12-hour to match desktop. */}
              <div className="w-14 shrink-0 border-r bg-muted/30">
                {hours.map((hour) => (
                  <div
                    key={hour}
                    className="relative border-b border-border/50"
                    style={{ height: hourHeight }}
                  >
                    <span className="absolute -top-2 right-2 text-[11px] text-muted-foreground font-medium tabular-nums">
                      {shouldShowHourLabel(hour, hourHeight) ? formatHourLabel(hour) : null}
                    </span>
                  </div>
                ))}
              </div>

              {/* Timeline Content */}
              <div
                ref={timelineRef}
                // `data-mobile-timeline` lets the touch-drag hook find
                // this element via element.closest() so it can compute
                // pixel-to-time math against the right rect.
                data-mobile-timeline
                data-day={format(selectedDate, "yyyy-MM-dd")}
                className={cn(
                  "relative flex-1",
                  "touch-pan-y",
                  isToday && "bg-accent/5"
                )}
                style={NO_TOUCH_CALLOUT_STYLE}
                // Long-press empty space and drag to make a new block.
                onTouchStart={createDrag.handleTouchStart}
                onTouchMove={createDrag.handleTouchMove}
                onTouchEnd={createDrag.handleTouchEnd}
                onTouchCancel={createDrag.handleTouchEnd}
              >
                {/* Hour grid lines */}
                {hours.map((hour) => (
                  <div
                    key={hour}
                    {...{ [EMPTY_SLOT_ATTR]: "" }}
                    className="border-b border-border/30"
                    style={{ height: hourHeight }}
                  />
                ))}

                {/* Half-hour grid lines */}
                {hours.map((hour) => (
                  <div
                    key={`${hour}-half`}
                    {...{ [EMPTY_SLOT_ATTR]: "" }}
                    className="absolute left-0 right-0 border-b border-border/15"
                    style={{
                      top:
                        (hour - TIMELINE_START_HOUR) * hourHeight +
                        hourHeight / 2,
                    }}
                  />
                ))}

                {/* Current time indicator */}
                {currentTimePosition !== null && (
                  <div
                    className="absolute left-0 right-0 z-30 flex items-center pointer-events-none"
                    style={{ top: currentTimePosition }}
                  >
                    <div className="h-3 w-3 rounded-full bg-red-500 -ml-1.5 shadow-xs" />
                    <div className="h-0.5 flex-1 bg-red-500 shadow-xs" />
                  </div>
                )}

                {/* The block a long-press create-drag is making. */}
                {createDrag.draft?.day === dateString && (
                  <CreateDraftPreview draft={createDrag.draft} />
                )}

                {/* Loading skeleton */}
                {isLoading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-background/50">
                    <div className="animate-pulse text-sm text-muted-foreground">
                      Loading...
                    </div>
                  </div>
                )}

                {/* External calendar events (drawn behind time blocks).
                Touch handlers go directly on the chip's root via
                ExternalEvent's `onTouchStart`/etc props — earlier
                we used a `display: contents` wrapper but Safari ≤
                iOS 15 has known bugs with pointer/touch events on
                `display: contents` elements. Wiring through the
                chip's root avoids the wrapper entirely. */}
                {/* Not hidden while a new day loads: an event carried
                    there by a two-finger page must keep its element. */}
                {renderedEvents.map((event) => {
                    // Carried here from another day: mounted, not drawn.
                    const carriedAway = !timedEvents.some((e) => e.id === event.id);
                    const canEdit = eventTools(event).edit;
                    const isSelected =
                      selection.selectedId === eventSelectionId(event.id);
                    const isThisDragging =
                      touchDrag.dragState?.eventId === event.id;
                    // Long press selects any event; only an editable one
                    // drags (at first touch once selected).
                    return (
                      <div
                        key={event.id}
                        className="contents"
                        {...(isSelected ? { [KEEP_SELECTION_ATTR]: "" } : {})}
                      >
                        <ExternalEvent
                          event={event}
                          displayDate={selectedDate}
                          layout={
                            itemLayouts.get(`event:${event.id}`) ?? DEFAULT_LAYOUT
                          }
                          className={cn(
                            isSelected && SELECTED_BLOCK_CLASS,
                            carriedAway && "invisible pointer-events-none"
                          )}
                          onClick={() => {
                            if (touchDrag.shouldSuppressClick()) return;
                            if (selection.tapSwallowed()) return;
                            const open = selection.dispatch({
                              type: "tap-block",
                              blockId: eventSelectionId(event.id),
                            });
                            if (open) handleExternalEventClick(event);
                          }}
                          justEndedDrag={touchDrag.justEndedDrag}
                          isTouchDragging={isThisDragging}
                          onTouchStart={(e) =>
                            touchDrag.handleTouchStart(
                              event.id,
                              selectedDate,
                              new Date(event.startTime),
                              new Date(event.endTime),
                              e,
                              canEdit
                                ? { immediate: isSelected }
                                : { pressOnly: true }
                            )
                          }
                          onTouchMove={touchDrag.handleTouchMove}
                          onTouchEnd={touchDrag.handleTouchEnd}
                        />
                      </div>
                    );
                  })}

                {/* Live drop preview during touch drag — dashed outline at
                the new position with the new time range label. */}
                {touchDrag.dragState &&
                  (() => {
                    const previewTop = calculateYFromTime(
                      touchDrag.dragState.previewStart,
                      hourHeight
                    );
                    const previewMins =
                      (touchDrag.dragState.previewEnd.getTime() -
                        touchDrag.dragState.previewStart.getTime()) /
                      60000;
                    const previewHeight = (previewMins / 60) * hourHeight;
                    const label = `${format(touchDrag.dragState.previewStart, timePattern())} – ${format(touchDrag.dragState.previewEnd, timePattern())}`;
                    return (
                      <>
                      <DragTimeLabel
                        label={label}
                        className="right-2"
                        top={
                          touchDrag.dragState.mode === "resize-end"
                            ? previewTop + Math.max(previewHeight, 16) + 6
                            : previewTop - DRAG_LABEL_OFFSET
                        }
                      />
                      <div
                        className="absolute inset-x-1 z-30 rounded border-2 border-dashed border-primary bg-primary/10 pointer-events-none"
                        style={{
                          top: `${previewTop}px`,
                          height: `${Math.max(previewHeight, 16)}px`,
                        }}
                      />
                      </>
                    );
                  })()}

                {/* Time blocks. Long-press drags them like events; the
                wrapper adds no box (`contents`), it only carries the touch
                handlers so TimeBlock stays the desktop component. The ✓ on
                a draft stops its own touches, so pressing it never drags. */}
                {/* Not hidden while a new day loads: a block carried there
                    by a two-finger page must keep its element. */}
                {renderedBlocks.map((block) => {
                    const dragId = `${BLOCK_DRAG_PREFIX}${block.id}`;
                    const isSelected = selection.selectedId === block.id;
                    // Carried here from another day by a two-finger page:
                    // kept mounted for its touch, but not drawn.
                    const carriedAway = !isSameDay(new Date(block.startTime), selectedDate);
                    return (
                      <div
                        key={block.id}
                        className="contents"
                        {...(isSelected ? { [KEEP_SELECTION_ATTR]: "" } : {})}
                        {...suppressTouchContextMenu}
                        // A selected block moves at first touch, no long press.
                        onTouchStart={(e) =>
                          touchDrag.handleTouchStart(
                            dragId,
                            selectedDate,
                            new Date(block.startTime),
                            new Date(block.endTime),
                            e,
                            { immediate: isSelected }
                          )
                        }
                        onTouchMove={touchDrag.handleTouchMove}
                        onTouchEnd={touchDrag.handleTouchEnd}
                        onTouchCancel={touchDrag.handleTouchEnd}
                      >
                        <TimeBlock
                          block={block}
                          dayBlocks={dayBlocks}
                          layout={
                            itemLayouts.get(`block:${block.id}`) ??
                            DEFAULT_LAYOUT
                          }
                          isDragging={touchDrag.dragState?.eventId === dragId}
                          className={cn(
                            isSelected && SELECTED_BLOCK_CLASS,
                            carriedAway && "invisible pointer-events-none"
                          )}
                          hideDraftConfirm={isSelected}
                          onClick={() => {
                            if (touchDrag.shouldSuppressClick()) return;
                            if (selection.tapSwallowed()) return;
                            const open = selection.dispatch({
                              type: "tap-block",
                              blockId: block.id,
                            });
                            if (open) onBlockClick?.(block);
                          }}
                          onViewTask={onViewTask}
                        />
                      </div>
                    );
                  })}

                {/* The selected item's handles follow it while it drags. */}
                {handleTarget && (() => {
                  const { dragId } = handleTarget;
                  const ds =
                    touchDrag.dragState?.eventId === dragId
                      ? touchDrag.dragState
                      : null;
                  const start = ds?.previewStart ?? handleTarget.startTime;
                  const end = ds?.previewEnd ?? handleTarget.endTime;
                  const layout =
                    itemLayouts.get(handleTarget.layoutKey) ?? DEFAULT_LAYOUT;
                  const gutter = layout.lane === 0 ? "4px" : "1px";
                  const height = ((end.getTime() - start.getTime()) / 3_600_000) * hourHeight;
                  const onHandle = (edge: "start" | "end", e: React.TouchEvent) =>
                    touchDrag.handleTouchStart(
                      dragId,
                      selectedDate,
                      handleTarget.startTime,
                      handleTarget.endTime,
                      e,
                      {
                        immediate: true,
                        mode: edge === "start" ? "resize-start" : "resize-end",
                      }
                    );
                  return (
                    <BlockHandles
                      // Same box as TimeBlock and ExternalEvent: 2px
                      // margin, 20px minimum.
                      top={calculateYFromTime(start, hourHeight) + 2}
                      height={Math.max(height - 4, 20)}
                      left={`calc(${(100 / layout.columnCount) * layout.lane}% + ${gutter})`}
                      width={`calc(${100 / layout.columnCount - 1}% - ${gutter})`}
                      onHandleTouchStart={onHandle}
                    />
                  );
                })()}

                {/* The selected block's action bar, hidden while it drags. */}
                {selectedBlock && !touchDrag.isDragging && (() => {
                  const top = calculateYFromTime(
                    new Date(selectedBlock.startTime),
                    hourHeight
                  );
                  const height =
                    ((new Date(selectedBlock.endTime).getTime() -
                      new Date(selectedBlock.startTime).getTime()) /
                      3_600_000) *
                    hourHeight;
                  const viewport = scrollAreaRef.current?.querySelector<HTMLElement>(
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
                        blockActions.duplicate(selectedBlock, dayBlocks);
                        done();
                      }}
                      onDelete={() => {
                        blockActions.remove(selectedBlock);
                        done();
                      }}
                      onDetail={() => {
                        done();
                        onBlockClick?.(selectedBlock);
                      }}
                    />
                  );
                })()}

                {/* The selected event's action bar, hidden while it drags. */}
                {selectedEvent && selectedEventTools && !touchDrag.isDragging && (() => {
                  const start = new Date(selectedEvent.startTime);
                  const end = new Date(selectedEvent.endTime);
                  const top = calculateYFromTime(start, hourHeight);
                  const height =
                    ((end.getTime() - start.getTime()) / 3_600_000) * hourHeight;
                  const viewport = scrollAreaRef.current?.querySelector<HTMLElement>(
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
                      key={selectedEvent.id}
                      block={{ title: selectedEvent.title }}
                      top={bar.top}
                      onDuplicate={
                        selectedEventTools.duplicate
                          ? () => {
                              eventActions.duplicate(selectedEvent, [
                                ...timedEvents.filter((e) => e.id !== selectedEvent.id),
                                ...dayBlocks,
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
                        handleExternalEventClick(selectedEvent);
                      }}
                    />
                  );
                })()}

                {/* Actual time worked, next to the planned blocks */}
                {!isLoading &&
                  daySessions.map((session) => (
                    <WorkSessionBlock
                      key={session.id}
                      session={session}
                      displayDate={selectedDate}
                      blocks={timeBlocks}
                      layout={
                        itemLayouts.get(`session:${session.id}`) ??
                        DEFAULT_LAYOUT
                      }
                      onClick={() => onViewTask?.(session.taskId)}
                    />
                  ))}
              </div>
            </div>
          </ScrollArea>
        </>
      )}
      </div>

      {/* + opens the same create sheet as a long-press drag. */}
      <button
          onClick={() => {
            // Default-time logic: when viewing today, anchor at the
            // next hour from now (clamped to ≤22:00 so the +1h end
            // doesn't roll past midnight). When viewing any other
            // day, anchor at 09:00 — using "current time of day" on
            // a navigated day produces a confusing slot mismatched
            // with the displayed date in the dialog header.
            const baseHour = isToday ? Math.min(now.getHours() + 1, 22) : 9;
            const defaultStart = setHours(
              setMinutes(selectedDate, 0),
              baseHour
            );
            const defaultEnd = addMinutes(defaultStart, 60);
            setCreateSheet({ open: true, start: defaultStart, end: defaultEnd });
          }}
          className={cn(
            "fab-above-nav fixed right-4 z-40",
            "flex h-14 w-14 items-center justify-center",
            "rounded-full bg-primary text-primary-foreground shadow-lg",
            "hover:bg-primary/90 active:scale-95 transition-all",
            "lg:hidden"
          )}
          aria-label="일정 추가"
        >
          <Plus className="h-6 w-6" />
        </button>

      <MobileCreateSheet
        open={createSheet.open}
        start={createSheet.start}
        end={createSheet.end}
        onOpenChange={(open) => {
          setCreateSheet((s) => ({ ...s, open }));
          // Closed (saved or not): the drawn draft goes away.
          if (!open) createDrag.clear();
        }}
      />

      {/* External event detail sheet — read + edit + delete on tap. */}
      <TaskDragLayer drag={taskDrag.drag} />
      <CalendarEventDetailSheet
        event={selectedExternalEvent}
        open={externalEventSheetOpen}
        onOpenChange={handleExternalEventSheetOpenChange}
        rangeFrom={eventFrom}
        rangeTo={eventTo}
        calendarReadOnly={
          selectedExternalEvent
            ? (calendarReadOnlyById.get(selectedExternalEvent.calendarId) ??
              true)
            : true
        }
        calendarProvider={
          selectedExternalEvent
            ? calendarProviderById.get(selectedExternalEvent.calendarId)
            : undefined
        }
      />
    </div>
    </CalendarZoomKindContext.Provider>
  );
}

/** Hex → rgba string. Used by the all-day chips. */
function hexToRgba(hex: string, alpha: number): string {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  if (Number.isNaN(r)) return `rgba(107, 114, 128, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
