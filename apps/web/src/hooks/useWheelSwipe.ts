import { useEffect, useRef } from "react";
import type { SwipeDirection } from "@/lib/swipe-nav";
import {
  initialWheelSwipeState,
  stepWheelSwipe,
  wheelDeltaPx,
} from "@/lib/wheel-swipe";

/** True if some element from `target` up to `root` really scrolls sideways. */
function insideHorizontalScroller(target: EventTarget | null, root: HTMLElement): boolean {
  let node = target instanceof Element ? target : null;
  while (node) {
    if (node instanceof HTMLElement && node.scrollWidth > node.clientWidth + 1) {
      const { overflowX } = getComputedStyle(node);
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
    if (node === root) break;
    node = node.parentElement;
  }
  return false;
}

/**
 * Trackpad two-finger horizontal swipe over `el` calls `onSwipe` once per
 * gesture (see lib/wheel-swipe). Pinch zoom (ctrl+wheel), drags, and
 * elements that scroll sideways themselves are left alone. Handled events
 * are prevented so the browser doesn't swipe back/forward in history.
 */
export function useWheelSwipe(
  el: HTMLElement | null,
  onSwipe: (direction: Exclude<SwipeDirection, 0>) => void,
  enabled = true
) {
  const onSwipeRef = useRef(onSwipe);
  onSwipeRef.current = onSwipe;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  useEffect(() => {
    if (!el) return;
    let state = initialWheelSwipeState;

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.defaultPrevented) return;
      if (!enabledRef.current || e.buttons !== 0) return;
      if (insideHorizontalScroller(e.target, el)) return;
      const dx = wheelDeltaPx(e.deltaX, e.deltaMode, el.clientWidth);
      const dy = wheelDeltaPx(e.deltaY, e.deltaMode, el.clientHeight);
      const step = stepWheelSwipe(state, dx, dy, e.timeStamp);
      state = step.state;
      if (step.handled) e.preventDefault();
      if (step.direction !== 0) onSwipeRef.current(step.direction);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [el]);
}
