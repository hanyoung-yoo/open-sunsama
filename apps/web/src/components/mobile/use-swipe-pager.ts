import * as React from "react";
import { flushSync } from "react-dom";
import type { SwipeDirection } from "@/lib/swipe-nav";
import {
  enterOffset,
  exitOffset,
  lockAxis,
  pagerMotion,
  pagerTouch,
  releaseDirection,
  touchById,
  type SwipeAxis,
} from "@/lib/swipe-pager";

const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function setOffset(page: HTMLElement, x: number, durationMs: number) {
  page.style.transition =
    durationMs > 0 ? `transform ${durationMs}ms ${EASE_OUT}` : "none";
  // At rest the page carries no transform, so it creates no containing
  // block or stacking context for what's inside it.
  page.style.transform = x === 0 && durationMs === 0 ? "" : `translate3d(${x}px,0,0)`;
}

/** Resolves after `ms`, or as soon as the page's transform transition ends. */
function afterTransition(page: HTMLElement, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      page.removeEventListener("transitionend", onEnd);
      resolve();
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target === page && e.propertyName === "transform") done();
    };
    const timer = setTimeout(done, ms + 60);
    page.addEventListener("transitionend", onEnd);
  });
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

interface Gesture {
  /** The finger this swipe follows (Touch.identifier). */
  id: number;
  /** A second finger, paging while another one holds a dragged block. */
  carrying: boolean;
  startX: number;
  startY: number;
  axis: SwipeAxis | null;
  dx: number;
  /** Last two samples, for the release velocity. */
  lastX: number;
  lastT: number;
  velocity: number;
}

export interface SwipePagerOptions {
  /** Change the period one step: 1 = next, -1 = previous. */
  onSwipe: (direction: SwipeDirection) => void;
  /** True while something else owns the touch (a block being dragged). */
  isBlocked: () => boolean;
  /**
   * The finger holding a dragged block that may be carried to another
   * period, or null. While it is set, a second finger swipes the pager
   * even though `isBlocked()` is true; the held block follows its own
   * finger into the new period.
   */
  carryTouchId?: () => number | null;
}

/**
 * Sliding pages for the mobile calendar. A sideways touch on `surfaceRef`
 * locks to the horizontal axis and drags `pageRef` along with the finger;
 * on release the page slides out and the next or previous period slides
 * in from the other side, or it springs back. `slide` runs the same
 * animation for the header buttons. Reduced motion switches at once.
 *
 * Styles are written straight to the page element, so a move doesn't
 * re-render the calendar.
 */
export function useSwipePager({ onSwipe, isBlocked, carryTouchId }: SwipePagerOptions) {
  const surfaceRef = React.useRef<HTMLDivElement>(null);
  const pageRef = React.useRef<HTMLDivElement>(null);
  const animatingRef = React.useRef(false);
  const optionsRef = React.useRef({ onSwipe, isBlocked, carryTouchId });
  optionsRef.current = { onSwipe, isBlocked, carryTouchId };

  /**
   * Slides the page out toward `direction`, runs `change` (the date
   * update, rendered synchronously), then slides the new page in from
   * the other side. `fromOffset` is where a finger left the page.
   */
  const slide = React.useCallback(
    async (direction: SwipeDirection, change: () => void, fromOffset = 0) => {
      const page = pageRef.current;
      const { durationMs } = pagerMotion(prefersReducedMotion());
      // A tap mid-slide just changes the period; the running slide ends it.
      if (animatingRef.current) {
        change();
        return;
      }
      if (!page || direction === 0 || durationMs === 0) {
        change();
        if (page) setOffset(page, 0, 0);
        return;
      }
      animatingRef.current = true;
      try {
        const width = page.clientWidth;
        const out = exitOffset(direction, width);
        // Time left to travel, so a page let go halfway doesn't crawl.
        const outMs = Math.max(
          80,
          Math.round(durationMs * (1 - Math.abs(fromOffset) / Math.max(width, 1)))
        );
        setOffset(page, out, outMs);
        await afterTransition(page, outMs);
        flushSync(change);
        setOffset(page, enterOffset(direction, width), 0);
        await nextFrame();
        await nextFrame();
        setOffset(page, 0, durationMs);
        await afterTransition(page, durationMs);
      } finally {
        if (pageRef.current) setOffset(pageRef.current, 0, 0);
        animatingRef.current = false;
      }
    },
    []
  );

  React.useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    let gesture: Gesture | null = null;

    const springBack = () => {
      const page = pageRef.current;
      if (!page) return;
      const { durationMs } = pagerMotion(prefersReducedMotion());
      if (durationMs === 0) {
        setOffset(page, 0, 0);
        return;
      }
      setOffset(page, 0, durationMs);
      void afterTransition(page, durationMs).then(() => {
        if (!animatingRef.current && pageRef.current) {
          setOffset(pageRef.current, 0, 0);
        }
      });
    };

    const onStart = (e: TouchEvent) => {
      const carry = optionsRef.current.carryTouchId?.() ?? null;
      // Already following a second finger: a third one changes nothing.
      if (carry !== null && gesture?.carrying) return;
      const t = pagerTouch(e.changedTouches, e.touches.length, carry);
      if (
        !t ||
        animatingRef.current ||
        (carry === null && optionsRef.current.isBlocked())
      ) {
        if (gesture?.axis === "x") springBack();
        gesture = null;
        return;
      }
      gesture = {
        id: t.identifier,
        carrying: carry !== null,
        startX: t.clientX,
        startY: t.clientY,
        axis: null,
        dx: 0,
        lastX: t.clientX,
        lastT: e.timeStamp,
        velocity: 0,
      };
    };

    const onMove = (e: TouchEvent) => {
      const g = gesture;
      if (!g) return;
      const t = touchById(e.touches, g.id);
      if (!t) return;
      const blocked = g.carrying
        ? optionsRef.current.carryTouchId?.() == null
        : e.touches.length !== 1 || optionsRef.current.isBlocked();
      if (blocked) {
        if (g.axis === "x") springBack();
        gesture = null;
        return;
      }
      const dx = t.clientX - g.startX;
      if (g.axis === null) {
        g.axis = lockAxis(dx, t.clientY - g.startY);
        if (g.axis === null) return;
      }
      if (g.axis === "y") return;
      // Sideways from here on: the timeline must not scroll under it.
      if (e.cancelable) e.preventDefault();
      const dt = e.timeStamp - g.lastT;
      if (dt > 0) g.velocity = (t.clientX - g.lastX) / dt;
      g.lastX = t.clientX;
      g.lastT = e.timeStamp;
      g.dx = dx;
      const page = pageRef.current;
      if (page && pagerMotion(prefersReducedMotion()).followFinger) {
        setOffset(page, dx, 0);
      }
    };

    const onEnd = (e: TouchEvent) => {
      const g = gesture;
      // Another finger let go (the one holding a block): keep following ours.
      if (g && !touchById(e.changedTouches, g.id)) return;
      gesture = null;
      if (!g || g.axis !== "x") return;
      // A finger resting before lifting is not a flick.
      const velocity = e.timeStamp - g.lastT > 80 ? 0 : g.velocity;
      const page = pageRef.current;
      const direction = releaseDirection(g.dx, page?.clientWidth ?? 0, velocity);
      const stillAllowed = g.carrying
        ? optionsRef.current.carryTouchId?.() != null
        : !optionsRef.current.isBlocked();
      if (direction === 0 || !stillAllowed) {
        springBack();
        return;
      }
      void slide(direction, () => optionsRef.current.onSwipe(direction), g.dx);
    };

    const onCancel = () => {
      if (gesture?.axis === "x") springBack();
      gesture = null;
    };

    surface.addEventListener("touchstart", onStart, { passive: true });
    surface.addEventListener("touchmove", onMove, { passive: false });
    surface.addEventListener("touchend", onEnd, { passive: true });
    surface.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      surface.removeEventListener("touchstart", onStart);
      surface.removeEventListener("touchmove", onMove);
      surface.removeEventListener("touchend", onEnd);
      surface.removeEventListener("touchcancel", onCancel);
    };
  }, [slide]);

  return { surfaceRef, pageRef, slide };
}
