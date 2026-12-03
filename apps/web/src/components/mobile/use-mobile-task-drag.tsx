import * as React from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import type { Task } from "@open-sunsama/types";
import { useHourHeight } from "@/hooks/calendar-zoom";
import { edgeScrollDelta } from "@/lib/mobile-drag";
import { haptic } from "@/lib/haptics";
import { timePattern } from "@/lib/time-format";
import { formatMinutesKo } from "@/lib/block-progress";
import {
  DEFAULT_TASK_BLOCK_MINS,
  dropSlotTimes,
  taskDropSlot,
  type DropArea,
  type DropColumn,
  type DropSlot,
} from "@/lib/task-drop";

/** Same hold and wander limits as dragging a block. */
const LONG_PRESS_MS = 400;
const SCROLL_ABORT_PX = 10;
/** The click that ends a drag must not open the task. */
const CLICK_SUPPRESS_MS = 400;

interface TaskDragState {
  task: Task;
  x: number;
  y: number;
  slot: DropSlot | null;
}

interface Pending {
  task: Task;
  x: number;
  y: number;
  timer: ReturnType<typeof setTimeout>;
}

/** The day columns on screen and the timeline viewport around them. */
function readTimeline(): { columns: DropColumn[]; area: DropArea | null; viewport: HTMLElement | null } {
  const els = Array.from(
    document.querySelectorAll<HTMLElement>("[data-mobile-timeline][data-day]")
  );
  const viewport =
    els[0]?.closest<HTMLElement>("[data-radix-scroll-area-viewport]") ?? null;
  const area = viewport ? viewport.getBoundingClientRect() : null;
  const columns = els
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    // Only columns in view (a sliding page may sit off screen).
    .filter(({ r }) => !area || (r.right > area.left && r.left < area.right))
    .map(({ el, r }) => ({ day: el.dataset.day ?? "", left: r.left, right: r.right, top: r.top }));
  return {
    columns,
    area: area && { left: area.left, right: area.right, top: area.top, bottom: area.bottom },
    viewport,
  };
}

export interface MobileTaskDragOptions {
  /** A long press took hold: get the drawer out of the way (keep it mounted). */
  onLift: () => void;
  /** Let go over the timeline. */
  onDrop: (task: Task, start: Date, end: Date) => void;
  /** Let go anywhere else: bring the drawer back. */
  onCancel: () => void;
}

/**
 * Drag a task from the mobile drawer onto the calendar. A long press lifts
 * it (haptic), the drawer slides aside, and a ghost card follows the
 * finger. Over the timeline a 15-minute-snapped preview with its times
 * shows where it lands; near the timeline's top or bottom edge it scrolls.
 *
 * The drawer is only slid off screen, never unmounted, during the drag:
 * iOS keeps sending a touch's events to the element it started on, and a
 * detached element's events never reach the document listeners here.
 */
export function useMobileTaskDrag(options: MobileTaskDragOptions) {
  const hourHeight = useHourHeight("mobile");
  const hourHeightRef = React.useRef(hourHeight);
  hourHeightRef.current = hourHeight;
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const [drag, setDrag] = React.useState<TaskDragState | null>(null);
  const dragRef = React.useRef<TaskDragState | null>(null);
  const pendingRef = React.useRef<Pending | null>(null);
  const suppressClickUntilRef = React.useRef(0);

  const cancelPending = React.useCallback(() => {
    if (pendingRef.current) clearTimeout(pendingRef.current.timer);
    pendingRef.current = null;
  }, []);
  React.useEffect(() => cancelPending, [cancelPending]);

  // Document listeners of the drag in progress; removed when it ends.
  const stopListeningRef = React.useRef<(() => void) | null>(null);

  /**
   * Follows the lifted task until the finger lets go. Attached in the same
   * task as the lift, not in an effect after the render: a finger lifted
   * in between would otherwise never end the drag, and its ghost card
   * stayed on screen over the header (the blurred title in the PWA).
   */
  const listen = React.useCallback((touchId: number) => {
    let frame = 0;
    let last: { x: number; y: number } | null = null;

    const place = (x: number, y: number) => {
      const current = dragRef.current;
      if (!current) return;
      const { columns, area } = readTimeline();
      const slot = taskDropSlot({
        x,
        y,
        columns,
        area,
        hourHeight: hourHeightRef.current,
        durationMins: current.task.estimatedMins ?? DEFAULT_TASK_BLOCK_MINS,
      });
      const moved =
        slot?.day !== current.slot?.day || slot?.startMin !== current.slot?.startMin;
      if (moved && slot) haptic("tick");
      const next = { ...current, x, y, slot };
      dragRef.current = next;
      setDrag(next);
    };

    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (!last) return;
      const { viewport } = readTimeline();
      if (!viewport) return;
      const r = viewport.getBoundingClientRect();
      if (last.x < r.left || last.x > r.right) return;
      const delta = edgeScrollDelta(last.y, r.top, r.bottom);
      if (delta === 0) return;
      const before = viewport.scrollTop;
      viewport.scrollTop = before + delta;
      if (viewport.scrollTop !== before) place(last.x, last.y);
    };
    frame = requestAnimationFrame(tick);

    const ours = (list: TouchList) =>
      Array.from(list).find((t) => t.identifier === touchId);
    const onMove = (e: TouchEvent) => {
      const touch = ours(e.touches);
      if (!touch) {
        // Our finger is gone and its touchend never reached us.
        finish(false);
        return;
      }
      if (e.cancelable) e.preventDefault();
      last = { x: touch.clientX, y: touch.clientY };
      place(touch.clientX, touch.clientY);
    };
    const onEnd = (e: TouchEvent) => {
      if (ours(e.changedTouches) || !ours(e.touches)) finish(true);
    };
    const onCancel = () => finish(false);
    // A new touch without ours down means its release was lost: iOS sends
    // a touch's events to the element it began on, and if that element
    // left the page they reach nobody.
    const onStart = (e: TouchEvent) => {
      if (!ours(e.touches)) finish(false);
    };
    const onHide = () => finish(false);

    function stop() {
      cancelAnimationFrame(frame);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", onCancel);
      document.removeEventListener("touchstart", onStart, true);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("blur", onHide);
      stopListeningRef.current = null;
    }

    function finish(commit: boolean) {
      stop();
      const current = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_MS;
      const times = commit && current?.slot ? dropSlotTimes(current.slot) : null;
      if (current && times) {
        haptic("release");
        optionsRef.current.onDrop(current.task, times.start, times.end);
      } else {
        optionsRef.current.onCancel();
      }
    }

    document.addEventListener("touchmove", onMove, { passive: false });
    document.addEventListener("touchend", onEnd);
    document.addEventListener("touchcancel", onCancel);
    document.addEventListener("touchstart", onStart, true);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("blur", onHide);
    stopListeningRef.current = stop;
  }, []);

  // Leaving the calendar mid-drag drops nothing and leaves no ghost.
  React.useEffect(
    () => () => {
      stopListeningRef.current?.();
      dragRef.current = null;
    },
    []
  );

  const handleTouchStart = React.useCallback(
    (task: Task, e: React.TouchEvent) => {
      const touch = e.touches[0];
      cancelPending();
      if (!touch || e.touches.length > 1 || dragRef.current) return;
      const touchId = touch.identifier;
      const pending: Pending = {
        task,
        x: touch.clientX,
        y: touch.clientY,
        timer: setTimeout(() => {
          if (pendingRef.current !== pending) return;
          pendingRef.current = null;
          haptic("select");
          const next = { task, x: pending.x, y: pending.y, slot: null };
          dragRef.current = next;
          setDrag(next);
          listen(touchId);
          optionsRef.current.onLift();
        }, LONG_PRESS_MS),
      };
      pendingRef.current = pending;
    },
    [cancelPending, listen]
  );

  // Before the long press: a finger that wanders is scrolling the list.
  const handleTouchMove = React.useCallback(
    (e: React.TouchEvent) => {
      const pending = pendingRef.current;
      const touch = e.touches[0];
      if (!pending || !touch) return;
      const dx = touch.clientX - pending.x;
      const dy = touch.clientY - pending.y;
      if (dx * dx + dy * dy > SCROLL_ABORT_PX * SCROLL_ABORT_PX) cancelPending();
    },
    [cancelPending]
  );

  const handleTouchEnd = cancelPending;

  /** True for the click that ends a drag (and during one). */
  const shouldSuppressClick = React.useCallback(
    () => dragRef.current !== null || Date.now() < suppressClickUntilRef.current,
    []
  );

  return {
    drag,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    shouldSuppressClick,
  };
}

export type MobileTaskDrag = ReturnType<typeof useMobileTaskDrag>;

/**
 * The lifted task under the finger, and over the timeline the block it
 * would become with its times. Fixed to the screen, above the drawer.
 */
export function TaskDragLayer({ drag }: { drag: TaskDragState | null }) {
  const hourHeight = useHourHeight("mobile");
  if (!drag) return null;
  const { task, slot } = drag;
  const { columns, area } = readTimeline();
  const column = slot ? columns.find((c) => c.day === slot.day) : undefined;
  const times = slot ? dropSlotTimes(slot) : null;
  const preview =
    slot && column && area && times
      ? {
          area,
          left: column.left - area.left,
          width: column.right - column.left,
          top: column.top - area.top + (slot.startMin / 60) * hourHeight,
          height: ((slot.endMin - slot.startMin) / 60) * hourHeight,
          label: `${format(times.start, timePattern())} – ${format(times.end, timePattern())}`,
        }
      : null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[60]" aria-hidden>
      {preview && (
        <div
          className="absolute overflow-hidden"
          style={{
            left: preview.area.left,
            top: preview.area.top,
            width: preview.area.right - preview.area.left,
            height: preview.area.bottom - preview.area.top,
          }}
        >
          <div
            className="absolute rounded border-2 border-dashed border-primary bg-primary/15 px-1 text-[11px] font-medium leading-tight text-foreground"
            style={{
              left: preview.left + 2,
              width: preview.width - 4,
              top: preview.top,
              height: Math.max(preview.height, 16),
            }}
          >
            <span className="line-clamp-2">{task.title}</span>
          </div>
          <div
            className="absolute rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground shadow"
            style={{ left: Math.max(4, preview.left), top: Math.max(4, preview.top - 24) }}
          >
            {preview.label}
          </div>
        </div>
      )}
      <div
        className="absolute w-48 -translate-x-1/2 rounded-md border bg-popover px-3 py-2 shadow-lg"
        // Well above the finger, clear of the preview's time label.
        style={{ left: drag.x, top: drag.y - 110 }}
      >
        <p className="truncate text-sm font-medium">{task.title}</p>
        <p className="text-xs text-muted-foreground">
          {formatMinutesKo(task.estimatedMins ?? DEFAULT_TASK_BLOCK_MINS)}
        </p>
      </div>
    </div>,
    document.body
  );
}
