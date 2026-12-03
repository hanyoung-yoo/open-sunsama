import { addDays } from "date-fns";

/** Minimum horizontal travel (px) before a touch counts as a swipe. */
export const SWIPE_MIN_DISTANCE = 50;
/** The horizontal travel must beat the vertical travel by this factor. */
export const SWIPE_DOMINANCE = 1.5;

/** -1 = back in time (swipe right), 1 = forward (swipe left), 0 = no swipe. */
export type SwipeDirection = -1 | 0 | 1;

/** Classifies a touch's travel: only a clearly horizontal, long-enough move counts. */
export function getSwipeDirection(dx: number, dy: number): SwipeDirection {
  const ax = Math.abs(dx);
  if (ax <= SWIPE_MIN_DISTANCE || ax <= SWIPE_DOMINANCE * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/**
 * Days a swipe moves: a whole page. Day view moves one day, the 3-day view
 * three (3~5 becomes 6~8), the week view a week.
 */
export function swipeStepDays(dayCount: number): number {
  return dayCount === 7 ? 7 : dayCount === 3 ? 3 : 1;
}

export function shiftDateBySwipe(
  date: Date,
  dayCount: number,
  direction: SwipeDirection
): Date {
  return addDays(date, direction * swipeStepDays(dayCount));
}
