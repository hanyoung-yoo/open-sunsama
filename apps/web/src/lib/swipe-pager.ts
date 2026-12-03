import { startOfDay } from "date-fns";
import { SWIPE_MIN_DISTANCE, type SwipeDirection } from "./swipe-nav";

/**
 * Pure rules for the mobile calendar's sliding pager: the timeline follows
 * a sideways finger, then either slides off to the next / previous period
 * or springs back. The DOM side lives in `use-swipe-pager.ts`.
 */

/** px of travel before a touch commits to an axis. */
export const AXIS_LOCK_SLOP = 10;
/** Slide-out and slide-in time, ms. */
export const SLIDE_DURATION_MS = 220;
/** Share of the page width a slow drag must pass to change the period. */
export const COMMIT_WIDTH_RATIO = 0.3;
/** A drag never needs more than this many px to change the period. */
export const COMMIT_MAX_DISTANCE = 120;
/** px/ms: a flick this fast changes the period even when short. */
export const FLICK_VELOCITY = 0.4;
/** A flick still has to travel this far, so a twitch isn't a swipe. */
export const FLICK_MIN_DISTANCE = 20;

export type SwipeAxis = "x" | "y";

/**
 * Locks a touch to the axis it starts moving along, once it has moved
 * far enough to tell. Vertical wins ties: scrolling the timeline is the
 * common case, and a diagonal start should keep scrolling.
 */
export function lockAxis(dx: number, dy: number): SwipeAxis | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < AXIS_LOCK_SLOP && ay < AXIS_LOCK_SLOP) return null;
  return ax > ay ? "x" : "y";
}

/** px a slow drag must travel to change the period, for a page `width` wide. */
export function commitDistance(width: number): number {
  return Math.max(
    SWIPE_MIN_DISTANCE,
    Math.min(width * COMMIT_WIDTH_RATIO, COMMIT_MAX_DISTANCE)
  );
}

/**
 * Where a released sideways drag goes: 1 = next period (finger went left),
 * -1 = previous, 0 = spring back. Far enough, or a quick flick the same way.
 *
 * @param dx  finger travel since the touch began, px
 * @param width  page width, px
 * @param velocity  finger speed at release, px/ms (signed like dx)
 */
export function releaseDirection(
  dx: number,
  width: number,
  velocity: number
): SwipeDirection {
  const far = Math.abs(dx) >= commitDistance(width);
  const flick =
    Math.abs(velocity) >= FLICK_VELOCITY &&
    Math.abs(dx) >= FLICK_MIN_DISTANCE &&
    Math.sign(velocity) === Math.sign(dx);
  if (!far && !flick) return 0;
  return dx < 0 ? 1 : -1;
}

/** Where the leaving page ends up: off the side the finger pushed it to. */
export function exitOffset(direction: SwipeDirection, width: number): number {
  return -direction * width;
}

/** Where the arriving page starts: off the opposite side. */
export function enterOffset(direction: SwipeDirection, width: number): number {
  return direction * width;
}

/**
 * How the pager moves. Reduced motion: no following the finger and no
 * slide, the period just changes.
 */
export function pagerMotion(reducedMotion: boolean): {
  followFinger: boolean;
  durationMs: number;
} {
  return reducedMotion
    ? { followFinger: false, durationMs: 0 }
    : { followFinger: true, durationMs: SLIDE_DURATION_MS };
}

export interface TouchLike {
  identifier: number;
}

/** The touch with `id` in a TouchList (or array), if it's there. */
export function touchById<T extends TouchLike>(
  list: ArrayLike<T>,
  id: number
): T | undefined {
  for (let i = 0; i < list.length; i++) {
    if (list[i]!.identifier === id) return list[i];
  }
  return undefined;
}

/**
 * The new touch that may swipe the pager. Normally the only finger down;
 * while finger `carryId` holds a dragged block, any other finger, so a
 * second finger can page with the block in hand. Undefined when no touch
 * qualifies (two new fingers at once with nothing carried, or only the
 * carrying finger).
 */
export function pagerTouch<T extends TouchLike>(
  changed: ArrayLike<T>,
  allDown: number,
  carryId: number | null
): T | undefined {
  if (carryId === null) {
    return allDown === 1 && changed.length === 1 ? changed[0] : undefined;
  }
  for (let i = 0; i < changed.length; i++) {
    if (changed[i]!.identifier !== carryId) return changed[i];
  }
  return undefined;
}

/** Slide direction for jumping from one date to another (‹ ›, 오늘). */
export function navDirection(from: Date, to: Date): SwipeDirection {
  const a = startOfDay(from).getTime();
  const b = startOfDay(to).getTime();
  return a === b ? 0 : b > a ? 1 : -1;
}
