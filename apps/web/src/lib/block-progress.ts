/**
 * Time sense for the block in progress: how much is left, and how long
 * until the next thing on the calendar. Pure, so it is easy to test.
 */

export interface BlockProgress {
  /** 0..1 of the block already gone. */
  elapsed: number;
  /** Whole minutes left, rounded up (a block with 10s left shows 1분). */
  remainingMins: number;
}

const toMs = (d: Date | string) => (d instanceof Date ? d.getTime() : new Date(d).getTime());

/** Progress of a block at `now`, or null when `now` is outside it. */
export function blockProgress(
  start: Date | string,
  end: Date | string,
  now: Date | number = Date.now()
): BlockProgress | null {
  const s = toMs(start);
  const e = toMs(end);
  const n = typeof now === "number" ? now : now.getTime();
  if (!(e > s) || n < s || n >= e) return null;
  return { elapsed: (n - s) / (e - s), remainingMins: Math.ceil((e - n) / 60_000) };
}

/**
 * Minutes from `now` until the next item starts at or after `after`
 * (usually the current block's end), skipping `excludeId`. Null when nothing
 * else is planned later that day.
 */
export function minutesUntilNext(
  items: Array<{ id: string; startTime: Date | string }>,
  after: Date | string,
  now: Date | number = Date.now(),
  excludeId?: string
): number | null {
  const a = toMs(after);
  const n = typeof now === "number" ? now : now.getTime();
  const sameDay = new Date(a).toDateString();
  const starts = items
    .filter((i) => i.id !== excludeId)
    .map((i) => toMs(i.startTime))
    .filter((t) => t >= a && new Date(t).toDateString() === sameDay)
    .sort((x, y) => x - y);
  return starts.length ? Math.max(0, Math.round((starts[0]! - n) / 60_000)) : null;
}

/** 23 → "23분", 75 → "1시간 15분". */
export function formatMinutesKo(mins: number): string {
  if (mins < 60) return `${mins}분`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
