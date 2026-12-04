import { addDays, addMonths, addWeeks } from "date-fns";
import { SWIPE_DOMINANCE, type SwipeDirection } from "./swipe-nav";

/**
 * Trackpad two-finger horizontal swipe on desktop. The trackpad sends a run
 * of `wheel` events with `deltaX`; one gesture (plus its inertia tail) moves
 * the calendar exactly once.
 */

/** Accumulated horizontal travel (px) that triggers a move. */
export const WHEEL_SWIPE_THRESHOLD = 80;
/** A pause this long (ms) between wheel events ends the gesture and unlocks. */
export const WHEEL_SWIPE_IDLE_MS = 250;

export interface WheelSwipeState {
  /** Horizontal travel since the gesture started (signed). */
  accum: number;
  /** Already moved during this gesture; ignore the rest until it pauses. */
  locked: boolean;
  /** Timestamp of the previous wheel event, -Infinity before any. */
  lastTime: number;
}

export const initialWheelSwipeState: WheelSwipeState = {
  accum: 0,
  locked: false,
  lastTime: Number.NEGATIVE_INFINITY,
};

export interface WheelSwipeStep {
  state: WheelSwipeState;
  /** 1 = forward (swipe left, deltaX > 0), -1 = back, 0 = no move. */
  direction: SwipeDirection;
  /** The event is a horizontal swipe we own: call preventDefault. */
  handled: boolean;
}

/** Feeds one wheel event (deltas in px) into the gesture state. */
export function stepWheelSwipe(
  prev: WheelSwipeState,
  deltaX: number,
  deltaY: number,
  time: number
): WheelSwipeStep {
  const gap = time - prev.lastTime;
  const base: WheelSwipeState =
    gap > WHEEL_SWIPE_IDLE_MS
      ? { accum: 0, locked: false, lastTime: time }
      : { ...prev, lastTime: time };

  const ax = Math.abs(deltaX);
  if (ax === 0 || ax <= SWIPE_DOMINANCE * Math.abs(deltaY)) {
    return { state: base, direction: 0, handled: false };
  }
  if (base.locked) return { state: base, direction: 0, handled: true };

  // A reversal mid-gesture starts the count over in the new direction.
  const accum =
    Math.sign(base.accum) === -Math.sign(deltaX) ? deltaX : base.accum + deltaX;
  if (Math.abs(accum) < WHEEL_SWIPE_THRESHOLD) {
    return { state: { ...base, accum }, direction: 0, handled: true };
  }
  return {
    state: { accum: 0, locked: true, lastTime: time },
    direction: accum > 0 ? 1 : -1,
    handled: true,
  };
}

export type SwipeCalendarView = "day" | "3-day" | "week" | "month";

/**
 * Where a swipe lands: day and 3-day views move one day (the 3-day window
 * slides, as on mobile), week a week, month a month.
 */
export function shiftDateByWheelSwipe(
  date: Date,
  view: SwipeCalendarView,
  direction: SwipeDirection
): Date {
  if (direction === 0) return date;
  if (view === "week") return addWeeks(date, direction);
  if (view === "month") return addMonths(date, direction);
  return addDays(date, direction);
}

/** Wheel deltas in px (Firefox mice report lines or pages). */
export function wheelDeltaPx(delta: number, deltaMode: number, pageSize: number): number {
  if (deltaMode === 1) return delta * 16;
  if (deltaMode === 2) return delta * pageSize;
  return delta;
}
