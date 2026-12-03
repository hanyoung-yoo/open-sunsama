import * as React from "react";
import { TIMELINE_START_HOUR } from "@/hooks/useCalendarDnd";
import { useHourHeight } from "@/hooks/calendar-zoom";
import {
  createDragRange,
  leftAnchorSlot,
  minuteAtY,
  type CreateRange,
} from "@/lib/create-drag";
import { edgeScrollDelta, parseDayKey } from "@/lib/mobile-drag";
import { haptic } from "@/lib/haptics";
import { swallowNextClick } from "@/lib/swallow-click";
import { touchById } from "@/lib/swipe-pager";

/** Same hold and wander limits as dragging a block. */
const LONG_PRESS_MS = 400;
const SCROLL_ABORT_PX = 10;

/** Elements that count as empty timeline: the column and its grid lines. */
export const EMPTY_SLOT_ATTR = "data-empty-slot";

export interface CreateDraft extends CreateRange {
  /** `yyyy-MM-dd` of the column it's drawn in. */
  day: string;
  /** Still following the finger; false once let go (the sheet is open). */
  dragging: boolean;
}

interface Pending {
  day: string;
  column: HTMLElement;
  x: number;
  y: number;
  touchId: number;
  timer: ReturnType<typeof setTimeout>;
}

export interface MobileCreateDragOptions {
  /** The finger let go: open the create sheet for this range. */
  onCreate: (start: Date, end: Date) => void;
}

/** True when a touch began on empty timeline, not on a block or event. */
function isEmptyTarget(target: EventTarget | null, column: HTMLElement): boolean {
  if (!(target instanceof Element)) return false;
  return target === column || target.hasAttribute(EMPTY_SLOT_ATTR);
}

/**
 * Long-press on empty timeline, then drag, to make a new block: it appears
 * at the press (an hour long, like Apple Calendar), stretches up or down
 * with the finger in 15-minute steps, and on lift `onCreate` opens the
 * create sheet. The draft stays drawn until `clear()` (the sheet closed or
 * saved). A tap creates nothing; a finger that moves before the hold is a
 * scroll or a swipe and is left alone.
 */
export function useMobileCreateDrag(options: MobileCreateDragOptions) {
  const hourHeight = useHourHeight("mobile");
  const hourHeightRef = React.useRef(hourHeight);
  hourHeightRef.current = hourHeight;
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const [draft, setDraft] = React.useState<CreateDraft | null>(null);
  const draftRef = React.useRef<CreateDraft | null>(null);
  const pendingRef = React.useRef<Pending | null>(null);
  const stopRef = React.useRef<(() => void) | null>(null);

  const set = React.useCallback((next: CreateDraft | null) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const cancelPending = React.useCallback(() => {
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    pendingRef.current = null;
  }, []);

  React.useEffect(
    () => () => {
      cancelPending();
      stopRef.current?.();
    },
    [cancelPending]
  );

  /** Follows the finger from the long press until it lets go. */
  const follow = React.useCallback(
    (p: Pending) => {
      const anchorMin = minuteAtY({
        clientY: p.y,
        columnTop: p.column.getBoundingClientRect().top,
        hourHeight: hourHeightRef.current,
        startHour: TIMELINE_START_HOUR,
      });
      let stretched = false;
      let last = { x: p.x, y: p.y };
      let frame = 0;

      const place = (y: number) => {
        const current = draftRef.current;
        if (!current) return;
        // The column's top moves with scrolling; read it now.
        const fingerMin = minuteAtY({
          clientY: y,
          columnTop: p.column.getBoundingClientRect().top,
          hourHeight: hourHeightRef.current,
          startHour: TIMELINE_START_HOUR,
        });
        if (!stretched && leftAnchorSlot(anchorMin, fingerMin)) stretched = true;
        const range = createDragRange({ anchorMin, fingerMin, stretched });
        if (range.startMin === current.startMin && range.endMin === current.endMin) return;
        haptic("tick");
        set({ ...current, ...range });
      };

      const viewport = p.column.closest<HTMLElement>("[data-radix-scroll-area-viewport]");
      const tick = () => {
        frame = requestAnimationFrame(tick);
        if (!viewport) return;
        const r = viewport.getBoundingClientRect();
        const delta = edgeScrollDelta(last.y, r.top, r.bottom);
        if (delta === 0) return;
        const before = viewport.scrollTop;
        viewport.scrollTop = before + delta;
        if (viewport.scrollTop !== before) place(last.y);
      };
      frame = requestAnimationFrame(tick);

      const onMove = (e: TouchEvent) => {
        const touch = touchById(e.touches, p.touchId);
        if (!touch) return;
        if (e.cancelable) e.preventDefault();
        last = { x: touch.clientX, y: touch.clientY };
        place(touch.clientY);
      };
      const ours = (e: TouchEvent) =>
        touchById(e.changedTouches, p.touchId) !== undefined ||
        !touchById(e.touches, p.touchId);
      const onEnd = (e: TouchEvent) => {
        if (ours(e)) finish(true);
      };
      const onCancel = (e: TouchEvent) => {
        if (ours(e)) finish(false);
      };
      const onHide = () => finish(false);

      function stop() {
        cancelAnimationFrame(frame);
        document.removeEventListener("touchmove", onMove);
        document.removeEventListener("touchend", onEnd);
        document.removeEventListener("touchcancel", onCancel);
        document.removeEventListener("visibilitychange", onHide);
        window.removeEventListener("pagehide", onHide);
        stopRef.current = null;
      }

      function finish(commit: boolean) {
        stop();
        const current = draftRef.current;
        if (!commit || !current) {
          set(null);
          return;
        }
        haptic("release");
        // The release's trailing click must not open anything under it.
        swallowNextClick();
        set({ ...current, dragging: false });
        const day = parseDayKey(current.day);
        if (!day) return;
        const at = (min: number) =>
          new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, min);
        optionsRef.current.onCreate(at(current.startMin), at(current.endMin));
      }

      document.addEventListener("touchmove", onMove, { passive: false });
      document.addEventListener("touchend", onEnd);
      document.addEventListener("touchcancel", onCancel);
      document.addEventListener("visibilitychange", onHide);
      window.addEventListener("pagehide", onHide);
      stopRef.current = stop;

      set({
        day: p.day,
        dragging: true,
        ...createDragRange({ anchorMin, fingerMin: anchorMin, stretched: false }),
      });
    },
    [set]
  );

  /** Wire onto a day column's onTouchStart (`data-day` = its date). */
  const handleTouchStart = React.useCallback(
    (e: React.TouchEvent<HTMLElement>) => {
      cancelPending();
      const column = e.currentTarget;
      const touch = e.touches[0];
      if (
        !touch ||
        e.touches.length > 1 ||
        draftRef.current?.dragging ||
        !isEmptyTarget(e.target, column)
      ) {
        return;
      }
      const day = column.dataset.day;
      if (!day) return;
      const pending: Pending = {
        day,
        column,
        x: touch.clientX,
        y: touch.clientY,
        touchId: touch.identifier,
        timer: setTimeout(() => {
          if (pendingRef.current !== pending) return;
          pendingRef.current = null;
          haptic("select");
          follow(pending);
        }, LONG_PRESS_MS),
      };
      pendingRef.current = pending;
    },
    [cancelPending, follow]
  );

  /** Before the hold: a finger that wanders is scrolling or swiping. */
  const handleTouchMove = React.useCallback(
    (e: React.TouchEvent) => {
      const pending = pendingRef.current;
      if (!pending) return;
      const touch = touchById(e.touches, pending.touchId);
      if (!touch || e.touches.length > 1) {
        cancelPending();
        return;
      }
      const dx = touch.clientX - pending.x;
      const dy = touch.clientY - pending.y;
      if (dx * dx + dy * dy > SCROLL_ABORT_PX * SCROLL_ABORT_PX) cancelPending();
    },
    [cancelPending]
  );

  const handleTouchEnd = cancelPending;

  /** Drop the drawn draft (the sheet closed or saved). */
  const clear = React.useCallback(() => {
    if (!draftRef.current?.dragging) set(null);
  }, [set]);

  /** True while a finger is stretching a new block. */
  const isDragging = React.useCallback(() => draftRef.current?.dragging === true, []);

  return {
    draft,
    isDragging,
    clear,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  };
}

export type MobileCreateDrag = ReturnType<typeof useMobileCreateDrag>;
