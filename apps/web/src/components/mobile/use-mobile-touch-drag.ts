import * as React from "react";
import { addMinutes, differenceInMinutes } from "date-fns";
import { TIMELINE_START_HOUR } from "@/hooks/useCalendarDnd";
import { useHourHeight } from "@/hooks/calendar-zoom";
import {
  atDayMinutes,
  movedBlockStartMinutes,
  movedBlockTopPx,
} from "@/lib/calendar-drag";
import { columnIndexAtX, edgeScrollDelta, parseDayKey } from "@/lib/mobile-drag";
import { resizedRange } from "@/lib/block-edit";
import { haptic } from "@/lib/haptics";
import { touchById } from "@/lib/swipe-pager";

/** ms to wait before a hold becomes a drag instead of a tap. */
const LONG_PRESS_MS = 400;
/** px the finger can wander pre-long-press before we abort (treat as scroll). */
const SCROLL_ABORT_PX = 10;
/** ms after a drag during which the trailing tap must not open anything. */
const CLICK_SUPPRESS_MS = 400;

function minutesFromMidnight(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * iOS: no callout menu, magnifier or text selection under a long press.
 * Spread onto every surface a block or event can be long-pressed on.
 */
export const NO_TOUCH_CALLOUT_STYLE: React.CSSProperties = {
  WebkitTouchCallout: "none",
  WebkitUserSelect: "none",
  userSelect: "none",
};

/**
 * The mobile timeline's ScrollArea. A swipe that reaches the end of the
 * hours stays in the timeline instead of chaining to the page, which iOS
 * would rubber-band as a whole.
 */
export const TIMELINE_SCROLL_CLASS =
  "flex-1 [&>[data-radix-scroll-area-viewport]]:overscroll-y-contain";

/** What a drag changes: the whole item, or one edge of a selected block. */
export type MobileDragMode = "move" | "resize-start" | "resize-end";

export interface MobileEventDragState {
  /** Whatever the caller passed in: an event id or a prefixed block id. */
  eventId: string;
  mode: MobileDragMode;
  /**
   * Began on touch, with no long press: a selected block's body or handle.
   * Lifting without moving is then a tap, not the end of a drag.
   */
  immediate: boolean;
  /** Day the item started on. */
  originDay: Date;
  /** Day column the item would land in now. */
  dayDate: Date;
  /** The origin column; its live top maps Y to time. */
  timelineEl: HTMLElement;
  /** Its bounding top at drag start (already scroll-adjusted). */
  timelineTopAtStart: number;
  /** Touch at drag-start, used to compute pixel deltas. */
  startX: number;
  startY: number;
  /** The finger doing the drag (Touch.identifier); others are ignored. */
  touchId: number;
  initialStart: Date;
  initialEnd: Date;
  /** Live preview times, updated on each touchmove. */
  previewStart: Date;
  previewEnd: Date;
}

export interface MobileTouchDragOptions {
  /** Fired when the user lifts their finger after a real drag. */
  onCommit: (
    eventId: string,
    startTime: Date,
    endTime: Date,
    mode: MobileDragMode
  ) => void;
  /** Fired when a long press takes hold, before any movement. */
  onLongPress?: (eventId: string) => void;
}

export interface MobileTouchStartOptions {
  /** Sideways travel moves the item to the day column under the finger. */
  crossDay?: boolean;
  /** Start dragging at once instead of after a long press. */
  immediate?: boolean;
  mode?: MobileDragMode;
  /**
   * A long press only selects (`onLongPress`), nothing drags: an event of
   * a read-only calendar, whose action bar offers only its detail.
   */
  pressOnly?: boolean;
}

interface PendingPress {
  eventId: string;
  dayDate: Date;
  initialStart: Date;
  initialEnd: Date;
  timelineEl: HTMLElement;
  crossDay: boolean;
  mode: MobileDragMode;
  pressOnly: boolean;
  startX: number;
  startY: number;
  touchId: number;
  timer: ReturnType<typeof setTimeout>;
}

/** The day column (`[data-mobile-timeline][data-day]`) under a finger. */
function columnAt(
  origin: HTMLElement,
  clientX: number,
  clientY: number
): HTMLElement {
  const hit = document
    .elementFromPoint(clientX, clientY)
    ?.closest<HTMLElement>("[data-mobile-timeline][data-day]");
  if (hit) return hit;
  // Off the columns (hour gutter, header, screen edge): the nearest one.
  const root = origin.closest<HTMLElement>("[data-mobile-columns]");
  if (!root) return origin;
  const columns = Array.from(
    root.querySelectorAll<HTMLElement>("[data-mobile-timeline][data-day]")
  );
  const index = columnIndexAtX(
    columns.map((c) => {
      const r = c.getBoundingClientRect();
      return { left: r.left, right: r.right };
    }),
    clientX
  );
  return columns[index] ?? origin;
}

/**
 * Long-press-to-drag for the mobile calendar: external events, time
 * blocks and drafts, in the 1-day timeline and the 3-day / week columns.
 *
 * - Tap = open the detail sheet (the item's own onClick still fires).
 * - Long-press (~400ms still finger) = enter drag mode, with a haptic and
 *   `onLongPress` (which selects a block). Subsequent
 *   touchmoves update the live preview and preventDefault so the
 *   timeline doesn't scroll under the finger. Near the viewport's top
 *   or bottom edge the timeline scrolls by itself.
 * - Moving more than ~10px before the long-press fires aborts it: that
 *   was a scroll, so the browser keeps it.
 * - With `crossDay`, sideways travel moves the item to the day column
 *   under the finger (3-day and week views).
 * - With `immediate` (a selected block's body or handle) the drag starts
 *   at first touch; `mode` makes it move the block or one of its edges.
 *   Lifting without moving is then an ordinary tap.
 * - Each new 15-minute slot ticks a haptic; lifting plays one more.
 * - Lift after a real drag → commit, and the trailing tap is swallowed.
 */
export function useMobileTouchDrag(options: MobileTouchDragOptions) {
  const hourHeight = useHourHeight("mobile");
  const hourHeightRef = React.useRef(hourHeight);
  hourHeightRef.current = hourHeight;
  const [dragState, setDragState] =
    React.useState<MobileEventDragState | null>(null);
  const dragStateRef = React.useRef<MobileEventDragState | null>(null);
  dragStateRef.current = dragState;
  const crossDayRef = React.useRef(false);
  // Set when a drag ends; taps until then are the drag's own trailing
  // click. A ref, not state, so the click handler reads it in time.
  const suppressClickUntilRef = React.useRef(0);
  const [justEndedDrag, setJustEndedDrag] = React.useState(false);

  // Latest options via ref so global listeners don't need to re-bind.
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const pendingRef = React.useRef<PendingPress | null>(null);
  /** A press-only long press fired and its finger is still down. */
  const pressHeldRef = React.useRef(false);

  const cancelPending = React.useCallback(() => {
    if (pendingRef.current) {
      clearTimeout(pendingRef.current.timer);
      pendingRef.current = null;
    }
  }, []);

  React.useEffect(() => cancelPending, [cancelPending]);

  const beginDrag = React.useCallback(
    (
      p: Omit<PendingPress, "timer">,
      immediate: boolean
    ) => {
      crossDayRef.current = p.crossDay && p.mode === "move";
      const next: MobileEventDragState = {
        eventId: p.eventId,
        mode: p.mode,
        immediate,
        originDay: p.dayDate,
        dayDate: p.dayDate,
        timelineEl: p.timelineEl,
        timelineTopAtStart: p.timelineEl.getBoundingClientRect().top,
        startX: p.startX,
        startY: p.startY,
        touchId: p.touchId,
        initialStart: p.initialStart,
        initialEnd: p.initialEnd,
        previewStart: p.initialStart,
        previewEnd: p.initialEnd,
      };
      dragStateRef.current = next;
      setDragState(next);
    },
    []
  );

  /**
   * Wire onto the item's onTouchStart with its id, day and current
   * times. Stages the long-press timer (or, with
   * `immediate`, starts at once); then the rest of the
   * gesture is handled by the document listeners below.
   */
  const handleTouchStart = React.useCallback(
    (
      eventId: string,
      dayDate: Date,
      eventStart: Date,
      eventEnd: Date,
      e: React.TouchEvent,
      opts?: MobileTouchStartOptions
    ) => {
      const touch = e.touches[0];
      if (!touch || e.touches.length > 1) {
        cancelPending();
        return;
      }
      const timelineEl = (e.currentTarget as HTMLElement).closest<HTMLElement>(
        "[data-mobile-timeline]"
      );
      if (!timelineEl) return;
      cancelPending();
      const press = {
        eventId,
        dayDate,
        initialStart: eventStart,
        initialEnd: eventEnd,
        timelineEl,
        crossDay: opts?.crossDay ?? false,
        mode: opts?.mode ?? "move",
        pressOnly: opts?.pressOnly ?? false,
        startX: touch.clientX,
        startY: touch.clientY,
        touchId: touch.identifier,
      };
      if (opts?.immediate) {
        beginDrag(press, true);
        return;
      }
      pendingRef.current = {
        ...press,
        timer: setTimeout(() => {
          const pending = pendingRef.current;
          if (!pending) return;
          pendingRef.current = null;
          haptic("select");
          if (pending.pressOnly) {
            // The finger is still down: its click comes at touchend.
            pressHeldRef.current = true;
            optionsRef.current.onLongPress?.(pending.eventId);
            return;
          }
          beginDrag(pending, false);
          optionsRef.current.onLongPress?.(pending.eventId);
        }, LONG_PRESS_MS),
      };
    },
    [beginDrag, cancelPending]
  );

  // Pre-long-press: a finger that wanders is scrolling, not dragging.
  const handleTouchMove = React.useCallback(
    (e: React.TouchEvent) => {
      const pending = pendingRef.current;
      if (!pending) return;
      const touch = e.touches[0];
      if (!touch || e.touches.length > 1 || touch.identifier !== pending.touchId) {
        cancelPending();
        return;
      }
      const dx = touch.clientX - pending.startX;
      const dy = touch.clientY - pending.startY;
      if (dx * dx + dy * dy > SCROLL_ABORT_PX * SCROLL_ABORT_PX) {
        cancelPending();
      }
    },
    [cancelPending]
  );

  const handleTouchEnd = React.useCallback(() => {
    cancelPending();
    // A long press that only selected must not also open the detail.
    if (pressHeldRef.current) {
      pressHeldRef.current = false;
      suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_MS;
    }
  }, [cancelPending]);

  /** True while a tap should be ignored: during a drag and just after one. */
  const shouldSuppressClick = React.useCallback(
    () =>
      dragStateRef.current !== null ||
      Date.now() < suppressClickUntilRef.current,
    []
  );

  /** Re-places the preview under the finger (after the page changed under it). */
  const repositionRef = React.useRef<() => void>(() => {});

  // Document listeners while dragging. touchmove needs passive:false to
  // preventDefault the timeline's scroll.
  const isDragging = dragState !== null;
  React.useEffect(() => {
    if (!isDragging) return;
    let lastTouch: { x: number; y: number } | null = null;
    let frame = 0;

    const updatePreview = (clientX: number, clientY: number) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const column = crossDayRef.current
        ? columnAt(ds.timelineEl, clientX, clientY)
        : ds.timelineEl;
      const day = parseDayKey(column.dataset.day) ?? ds.dayDate;
      const duration = differenceInMinutes(ds.initialEnd, ds.initialStart);
      if (ds.mode !== "move") {
        // The column's own top moves with auto-scroll; count that travel too.
        const columnTop = ds.timelineEl.getBoundingClientRect().top;
        const deltaPx = clientY - ds.startY - (columnTop - ds.timelineTopAtStart);
        const range = resizedRange({
          startMin: minutesFromMidnight(ds.initialStart),
          endMin: minutesFromMidnight(ds.initialStart) + duration,
          edge: ds.mode === "resize-start" ? "start" : "end",
          deltaMinutes: (deltaPx / hourHeightRef.current) * 60,
        });
        const previewStart = atDayMinutes(ds.dayDate, range.startMin);
        const previewEnd = atDayMinutes(ds.dayDate, range.endMin);
        if (
          previewStart.getTime() === ds.previewStart.getTime() &&
          previewEnd.getTime() === ds.previewEnd.getTime()
        ) {
          return;
        }
        const next = { ...ds, previewStart, previewEnd };
        dragStateRef.current = next;
        setDragState(next);
        haptic("tick");
        return;
      }
      // Column tops already move with the scroll viewport: no scrollTop.
      const initialTopPx =
        ((minutesFromMidnight(ds.initialStart) - TIMELINE_START_HOUR * 60) /
          60) *
        hourHeightRef.current;
      const newTopPx = movedBlockTopPx({
        startClientY: ds.startY,
        startColumnTop: ds.timelineTopAtStart,
        clientY,
        columnTop: column.getBoundingClientRect().top,
        initialTopPx,
      });
      const previewStart = atDayMinutes(
        day,
        movedBlockStartMinutes(newTopPx, hourHeightRef.current, duration)
      );
      if (
        previewStart.getTime() === ds.previewStart.getTime() &&
        day.getTime() === ds.dayDate.getTime()
      ) {
        return;
      }
      const next = {
        ...ds,
        dayDate: day,
        previewStart,
        previewEnd: addMinutes(previewStart, duration),
      };
      dragStateRef.current = next;
      setDragState(next);
      haptic("tick");
    };

    // Edge auto-scroll: while the finger rests near the viewport's top or
    // bottom, scroll a little each frame and re-place the preview.
    const viewport = dragStateRef.current?.timelineEl.closest<HTMLElement>(
      "[data-radix-scroll-area-viewport]"
    );
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!viewport || !lastTouch) return;
      const rect = viewport.getBoundingClientRect();
      const delta = edgeScrollDelta(lastTouch.y, rect.top, rect.bottom);
      if (delta === 0) return;
      const before = viewport.scrollTop;
      viewport.scrollTop = before + delta;
      if (viewport.scrollTop !== before) {
        updatePreview(lastTouch.x, lastTouch.y);
      }
    };
    frame = requestAnimationFrame(tick);
    repositionRef.current = () => {
      if (lastTouch) updatePreview(lastTouch.x, lastTouch.y);
    };

    // A touch that starts the drag at once (a selected block) holds still
    // until the finger really travels, so a shaky tap moves nothing.
    let engaged = dragStateRef.current?.immediate !== true;
    const handleMove = (e: TouchEvent) => {
      // Only our finger drags; a second one may be swiping the pager.
      const id = dragStateRef.current?.touchId;
      const touch = id === undefined ? undefined : touchById(e.touches, id);
      if (!touch) return;
      e.preventDefault();
      if (!engaged) {
        const ds = dragStateRef.current;
        if (!ds) return;
        const dx = touch.clientX - ds.startX;
        const dy = touch.clientY - ds.startY;
        if (dx * dx + dy * dy <= SCROLL_ABORT_PX * SCROLL_ABORT_PX) return;
        engaged = true;
      }
      lastTouch = { x: touch.clientX, y: touch.clientY };
      updatePreview(touch.clientX, touch.clientY);
    };

    const finish = (commit: boolean) => {
      const ds = dragStateRef.current;
      if (!ds) return;
      const changed =
        ds.previewStart.getTime() !== ds.initialStart.getTime() ||
        ds.previewEnd.getTime() !== ds.initialEnd.getTime();
      // A hold without movement is not a drag.
      if (commit && changed) {
        optionsRef.current.onCommit(
          ds.eventId,
          ds.previewStart,
          ds.previewEnd,
          ds.mode
        );
      }
      // A touch on a selected block that never moved is a tap: let its
      // click through. Everything else swallows the trailing click.
      if (changed || !ds.immediate) {
        if (commit) haptic("release");
        suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_MS;
        setJustEndedDrag(true);
        setTimeout(() => setJustEndedDrag(false), CLICK_SUPPRESS_MS);
      }
      dragStateRef.current = null;
      setDragState(null);
    };
    // Another finger lifting (one that swiped the pager) ends nothing.
    const ours = (e: TouchEvent) => {
      const id = dragStateRef.current?.touchId;
      return id === undefined
        ? true
        : touchById(e.changedTouches, id) !== undefined || !touchById(e.touches, id);
    };
    const handleEnd = (e: TouchEvent) => {
      if (ours(e)) finish(true);
    };
    const handleCancel = (e: TouchEvent) => {
      if (ours(e)) finish(false);
    };

    document.addEventListener("touchmove", handleMove, { passive: false });
    document.addEventListener("touchend", handleEnd);
    document.addEventListener("touchcancel", handleCancel);
    return () => {
      cancelAnimationFrame(frame);
      repositionRef.current = () => {};
      document.removeEventListener("touchmove", handleMove);
      document.removeEventListener("touchend", handleEnd);
      document.removeEventListener("touchcancel", handleCancel);
    };
  }, [isDragging]);

  /**
   * The finger holding a block that a second finger may carry to another
   * period: a moving (not resizing) time block, once the drag is on.
   * `blockPrefix` tells blocks from calendar events.
   */
  const carryTouchId = React.useCallback((blockPrefix: string): number | null => {
    const ds = dragStateRef.current;
    if (!ds || ds.mode !== "move" || !ds.eventId.startsWith(blockPrefix)) return null;
    return ds.touchId;
  }, []);
  const reposition = React.useCallback(() => repositionRef.current(), []);

  return {
    dragState,
    carryTouchId,
    reposition,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    /** True for the duration of any active drag — used for visual feedback. */
    isDragging,
    /** True briefly after a drag ends — gates the chip's onClick. */
    justEndedDrag,
    shouldSuppressClick,
  };
}

/**
 * Handlers that keep a mobile block's long press for our drag: the
 * block's Radix context menu opens on a touch long-press of its own
 * (and Android fires `contextmenu`), which would pop up mid-drag.
 * Capture-phase so they run before the block's own handlers.
 */
let lastPointerWasTouch = false;
export const suppressTouchContextMenu = {
  onPointerDownCapture: (e: React.PointerEvent) => {
    lastPointerWasTouch = e.pointerType !== "mouse";
    if (lastPointerWasTouch) e.stopPropagation();
  },
  onContextMenuCapture: (e: React.MouseEvent) => {
    // A mouse right-click keeps its menu.
    if (!lastPointerWasTouch) return;
    e.preventDefault();
    e.stopPropagation();
  },
};
