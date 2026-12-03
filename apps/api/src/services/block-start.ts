/**
 * When did a planned block actually start? A confirmed block counts as
 * started the first time its task's timer runs near it. The start-rate
 * metric, the start nudge and the slipped-block list all read this.
 */
import { fromZonedTime, formatInTimeZone } from 'date-fns-tz';
import { and, eq, inArray, isNull, timeBlocks, users } from '@open-sunsama/database';
import type { TimerDb } from '../lib/timer-service.js';
import { addDaysToDate, isValidTimezone } from '../lib/calendar-day-window.js';

/** A timer started this long before a block still counts as starting it. */
export const START_LEAD_MINS = 30;
/** A block started within this many minutes of its start time is "on time". */
export const ON_TIME_MINS = 10;
/** The start nudge fires this long after the block should have started. */
export const NUDGE_AFTER_MINS = 5;
/** The transition alert fires this long before the block ends. */
export const TRANSITION_BEFORE_MINS = 5;
/** The overrun warning fires this long after the block ended. */
export const OVERRUN_AFTER_MINS = 2;
/** A plan starting within this long after a block ends counts as "next". */
export const NEXT_PLAN_WITHIN_MINS = 60;

export interface BlockTimes {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

const safeTz = (tz: string | null | undefined) => (tz && isValidTimezone(tz) ? tz : 'UTC');

/** The UTC instant of a local wall-clock time on a date. */
export function localInstant(date: string, time: string, timezone: string): Date {
  return fromZonedTime(`${date}T${time}:00`, safeTz(timezone));
}

export function blockStartInstant(block: BlockTimes, timezone: string): Date {
  return localInstant(block.date, block.startTime, timezone);
}

export function blockEndInstant(block: BlockTimes, timezone: string): Date {
  return localInstant(block.date, block.endTime, timezone);
}

/**
 * The block a timer started at `now` belongs to: the earliest one whose
 * window [start - lead, end) holds `now`.
 */
export function pickStartedBlock<T extends BlockTimes>(
  blocks: T[],
  now: Date,
  timezone: string
): T | null {
  const leadMs = START_LEAD_MINS * 60_000;
  const hits = blocks
    .map((b) => ({ b, start: blockStartInstant(b, timezone), end: blockEndInstant(b, timezone) }))
    .filter(({ start, end }) => now.getTime() >= start.getTime() - leadMs && now < end)
    .sort((x, y) => x.start.getTime() - y.start.getTime());
  return hits[0]?.b ?? null;
}

/** Started within ±ON_TIME_MINS of the planned start. */
export function startedOnTime(
  block: BlockTimes & { startedAt: Date | null },
  timezone: string
): boolean {
  if (!block.startedAt) return false;
  const diff = Math.abs(block.startedAt.getTime() - blockStartInstant(block, timezone).getTime());
  return diff <= ON_TIME_MINS * 60_000;
}

/**
 * Fields to clear when a block moves: a new start time needs a new start
 * (and nudge); a new end time needs new transition and overrun alerts.
 */
export function retimeResetFields(before: BlockTimes, after: BlockTimes): Record<string, null> {
  const reset: Record<string, null> = {};
  if (before.date !== after.date || before.startTime !== after.startTime) {
    reset.startedAt = null;
    reset.startNudgedAt = null;
  }
  if (before.date !== after.date || before.endTime !== after.endTime) {
    reset.transitionNotifiedAt = null;
    reset.overrunNotifiedAt = null;
  }
  return reset;
}

/** Local today and tomorrow: a timer before midnight may start a 00:10 block. */
export function candidateDates(now: Date, timezone: string): string[] {
  const today = formatInTimeZone(now, safeTz(timezone), 'yyyy-MM-dd');
  return [today, addDaysToDate(today, 1)];
}

/**
 * Called when a task's timer starts: marks the confirmed block it belongs to
 * as started, once. Returns the block id, or null when no block matched.
 */
export async function recordBlockStart(
  db: TimerDb,
  userId: string,
  taskId: string,
  now: Date = new Date()
): Promise<string | null> {
  const [user] = await db
    .select({ timezone: users.timezone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  const timezone = safeTz(user?.timezone);
  const blocks = await db
    .select({
      id: timeBlocks.id,
      date: timeBlocks.date,
      startTime: timeBlocks.startTime,
      endTime: timeBlocks.endTime,
    })
    .from(timeBlocks)
    .where(and(
      eq(timeBlocks.userId, userId),
      eq(timeBlocks.taskId, taskId),
      eq(timeBlocks.isDraft, false),
      isNull(timeBlocks.startedAt),
      inArray(timeBlocks.date, candidateDates(now, timezone)),
    ));
  const block = pickStartedBlock(blocks, now, timezone);
  if (!block) return null;
  await db
    .update(timeBlocks)
    .set({ startedAt: now })
    .where(and(eq(timeBlocks.id, block.id), isNull(timeBlocks.startedAt)));
  return block.id;
}
